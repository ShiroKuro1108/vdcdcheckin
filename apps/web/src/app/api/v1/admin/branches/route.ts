import { adminBranchSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const branchCreateSchema = adminBranchSchema.extend({
  allowAllEmployees: z.boolean().optional().default(false),
});

const branchPatchSchema = adminBranchSchema.partial().extend({
  id: z.string().uuid(),
});

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("branches")
      .select("*")
      .order("code", { ascending: true });
    if (error) throw new ApiError(500, "QUERY_FAILED", error.message);
    return NextResponse.json({ ok: true, items: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const body = await parseJsonBody(request, branchCreateSchema);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("branches")
      .insert({
        code: body.code,
        name: body.name,
        address: body.address,
        latitude: body.latitude,
        longitude: body.longitude,
        geofence_radius_meters: body.geofenceRadiusMeters,
        timezone: body.timezone ?? null,
        is_active: body.isActive,
      })
      .select("*")
      .single();

    if (error || !created) {
      throw new ApiError(409, "BRANCH_CREATE_FAILED", error?.message || "Lỗi tạo chi nhánh.");
    }

    if (body.allowAllEmployees) {
      const { data: activeEmps } = await admin
        .from("employees")
        .select("id")
        .eq("employment_status", "active");
      if (activeEmps && activeEmps.length > 0) {
        await admin.from("employee_allowed_branches").upsert(
          activeEmps.map((e) => ({
            employee_id: e.id as string,
            branch_id: created.id as string,
          })),
          { onConflict: "employee_id,branch_id" },
        );
      }
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "BRANCH_CREATE",
      entityType: "branches",
      entityId: created.id,
      afterData: { ...created, allowAllEmployees: body.allowAllEmployees },
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const body = await parseJsonBody(request, branchPatchSchema);
    const admin = createAdminClient();

    const patch: Record<string, unknown> = {};
    if (body.code !== undefined) patch.code = body.code;
    if (body.name !== undefined) patch.name = body.name;
    if (body.address !== undefined) patch.address = body.address;
    if (body.latitude !== undefined) patch.latitude = body.latitude;
    if (body.longitude !== undefined) patch.longitude = body.longitude;
    if (body.geofenceRadiusMeters !== undefined) {
      patch.geofence_radius_meters = body.geofenceRadiusMeters;
    }
    if (body.timezone !== undefined) patch.timezone = body.timezone;
    if (body.isActive !== undefined) patch.is_active = body.isActive;

    const { data: updated, error } = await admin
      .from("branches")
      .update(patch)
      .eq("id", body.id)
      .select("*")
      .single();

    if (error || !updated) {
      throw new ApiError(404, "BRANCH_UPDATE_FAILED", error?.message || "Lỗi cập nhật.");
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "BRANCH_UPDATE",
      entityType: "branches",
      entityId: body.id,
      afterData: updated,
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const { searchParams } = new URL(request.url);
    const id = assertUuid(searchParams.get("id") || "", "Branch ID");
    const admin = createAdminClient();

    const [{ count: empCount }, { count: attCount }] = await Promise.all([
      admin
        .from("employees")
        .select("id", { count: "exact", head: true })
        .eq("primary_branch_id", id),
      admin
        .from("attendance_records")
        .select("id", { count: "exact", head: true })
        .eq("branch_id", id),
    ]);

    if ((empCount ?? 0) > 0 || (attCount ?? 0) > 0) {
      throw new ApiError(
        409,
        "BRANCH_IN_USE",
        "Chi nhánh đang là chi nhánh chính của nhân sự hoặc đã có dữ liệu chấm công; hãy dùng nút Tắt thay vì xóa.",
      );
    }

    const { data: existing } = await admin
      .from("branches")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "BRANCH_NOT_FOUND", "Không tìm thấy chi nhánh.");
    }

    const { error } = await admin.from("branches").delete().eq("id", id);
    if (error) {
      throw new ApiError(409, "BRANCH_DELETE_FAILED", error.message);
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "BRANCH_DELETE",
      entityType: "branches",
      entityId: id,
      beforeData: existing,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
