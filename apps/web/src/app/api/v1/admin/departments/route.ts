import { adminDepartmentSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireBranchAccess, requireRole, resolveBranchScopeForWrite } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const deptPatchSchema = adminDepartmentSchema.partial().extend({
  id: z.string().uuid(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();
    let query = admin
      .from("departments")
      .select("*")
      .order("code", { ascending: true });

    if (ctx.profile.role === "admin") {
      if (ctx.adminBranchIds.length === 0) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.in("branch_id", ctx.adminBranchIds);
    } else if (ctx.profile.role === "employee" || ctx.profile.role === "manager") {
      if (!ctx.employee) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.or(`branch_id.is.null,branch_id.eq.${ctx.employee.primary_branch_id}`);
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
    const body = await parseJsonBody(request, adminDepartmentSchema);
    const scopedBranchId = resolveBranchScopeForWrite(ctx, body.branchId);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("departments")
      .insert({
        code: body.code,
        name: body.name,
        parent_id: body.parentId ?? null,
        branch_id: scopedBranchId,
        manager_employee_id: body.managerEmployeeId ?? null,
        is_active: body.isActive,
      })
      .select("*")
      .single();

    if (error || !created) throw new ApiError(409, "DEPT_CREATE_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: created.branch_id,
      action: "DEPARTMENT_CREATE",
      entityType: "departments",
      entityId: created.id,
      afterData: created,
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const body = await parseJsonBody(request, deptPatchSchema);
    const admin = createAdminClient();

    const { data: currentDept } = await admin
      .from("departments")
      .select("id, branch_id")
      .eq("id", body.id)
      .maybeSingle();

    if (!currentDept) {
      throw new ApiError(404, "DEPT_NOT_FOUND", "Không tìm thấy phòng ban.");
    }
    if (ctx.profile.role === "admin") {
      requireBranchAccess(ctx, currentDept.branch_id);
      if (body.branchId !== undefined) {
        requireBranchAccess(ctx, body.branchId);
      }
    }

    const patch: Record<string, unknown> = {};
    if (body.code !== undefined) patch.code = body.code;
    if (body.name !== undefined) patch.name = body.name;
    if (body.parentId !== undefined) patch.parent_id = body.parentId;
    if (body.branchId !== undefined) patch.branch_id = body.branchId;
    if (body.managerEmployeeId !== undefined) {
      patch.manager_employee_id = body.managerEmployeeId;
    }
    if (body.isActive !== undefined) patch.is_active = body.isActive;

    const { data: updated, error } = await admin
      .from("departments")
      .update(patch)
      .eq("id", body.id)
      .select("*")
      .single();

    if (error || !updated) throw new ApiError(404, "DEPT_UPDATE_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: updated.branch_id,
      action: "DEPARTMENT_UPDATE",
      entityType: "departments",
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
    requireRole(ctx, ["superadmin", "admin"]);
    const { searchParams } = new URL(request.url);
    const id = assertUuid(searchParams.get("id") || "", "Department ID");
    const admin = createAdminClient();

    const { data: existing } = await admin
      .from("departments")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "DEPT_NOT_FOUND", "Không tìm thấy phòng ban.");
    }
    if (ctx.profile.role === "admin") {
      requireBranchAccess(ctx, existing.branch_id);
    }

    const { count: empCount } = await admin
      .from("employees")
      .select("id", { count: "exact", head: true })
      .eq("department_id", id);

    if ((empCount ?? 0) > 0) {
      throw new ApiError(
        409,
        "DEPT_IN_USE",
        "Phòng ban đang có nhân sự trực thuộc, không thể xóa.",
      );
    }

    const { error } = await admin.from("departments").delete().eq("id", id);
    if (error) throw new ApiError(409, "DEPT_DELETE_FAILED", error.message);

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: existing.branch_id,
      action: "DEPARTMENT_DELETE",
      entityType: "departments",
      entityId: id,
      beforeData: existing,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
