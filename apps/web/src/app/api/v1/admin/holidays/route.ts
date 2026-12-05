import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireBranchAccess, requireRole, resolveBranchScopeForWrite } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const createHolidaySchema = z.object({
  branchId: z.string().uuid().nullable().optional(),
  holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().trim().min(2).max(150),
  isNational: z.boolean().default(true),
  isPaid: z.boolean().default(true),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();
    let query = admin
      .from("holidays")
      .select("*")
      .order("holiday_date", { ascending: true });

    if (ctx.profile.role === "admin") {
      if (ctx.adminBranchIds.length > 0) {
        query = query.or(`branch_id.is.null,branch_id.in.(${ctx.adminBranchIds.join(",")})`);
      } else {
        query = query.is("branch_id", null);
      }
    }

    const { data, error } = await query;
    if (error) throw new ApiError(500, "QUERY_FAILED", error.message);
    return NextResponse.json({ ok: true, items: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const body = await parseJsonBody(request, createHolidaySchema);
    const scopedBranchId = resolveBranchScopeForWrite(ctx, body.branchId);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("holidays")
      .insert({
        branch_id: scopedBranchId,
        holiday_date: body.holidayDate,
        name: body.name,
        is_national: ctx.profile.role === "superadmin" ? body.isNational : false,
        is_paid: body.isPaid,
      })
      .select("*")
      .single();

    if (error || !created) throw new ApiError(409, "HOLIDAY_CREATE_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: created.branch_id,
      action: "HOLIDAY_CREATE",
      entityType: "holidays",
      entityId: created.id,
      afterData: created,
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) throw new ApiError(400, "MISSING_ID", "Thiếu id ngày lễ.");

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("holidays")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) throw new ApiError(404, "HOLIDAY_NOT_FOUND", "Không tìm thấy ngày lễ.");
    if (ctx.profile.role === "admin") {
      requireBranchAccess(ctx, existing.branch_id);
    }

    const { error } = await admin.from("holidays").delete().eq("id", id);
    if (error) throw new ApiError(500, "HOLIDAY_DELETE_FAILED", error.message);

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: existing.branch_id,
      action: "HOLIDAY_DELETE",
      entityType: "holidays",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
