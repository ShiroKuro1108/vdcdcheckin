import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireBranchAccess, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth(request);
    const { id } = await context.params;
    assertUuid(id);
    const isSelfScope = new URL(request.url).searchParams.get("scope") === "self";
    const admin = createAdminClient();

    const { data: period } = await admin
      .from("payroll_periods")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!period) {
      throw new ApiError(404, "PAYROLL_NOT_FOUND", "Không tìm thấy kỳ lương.");
    }

    if ((isSelfScope || !["superadmin", "admin"].includes(ctx.profile.role)) && period.status === "draft") {
      throw new ApiError(403, "PAYROLL_NOT_PUBLISHED", "Kỳ lương này chưa được phát hành.");
    }
    if (!isSelfScope && ctx.profile.role === "admin") {
      requireBranchAccess(ctx, period.branch_id);
    }

    if (isSelfScope && !ctx.employee) {
      return NextResponse.json({
        ok: true,
        period,
        items: [],
      });
    }

    let itemsQuery = admin
      .from("payroll_items")
      .select(
        "*, employees!inner(id, employee_code, full_name, primary_branch_id, department_id, branches!employees_primary_branch_id_fkey(name), departments!employees_department_id_fkey(name))",
      )
      .eq("payroll_period_id", id);

    if (isSelfScope && ctx.employee) {
      itemsQuery = itemsQuery.eq("employee_id", ctx.employee.id);
    }

    const { data: rawItems, error } = await itemsQuery;

    if (error) throw new ApiError(500, "PAYROLL_ITEMS_FAILED", error.message);

    const visibleItems = (rawItems ?? []).filter((item) => {
      const empId = item.employee_id as string;
      if (ctx.profile.role === "superadmin" || ctx.employee?.id === empId) {
        return true;
      }
      const emp = item.employees as {
        primary_branch_id: string;
        department_id: string;
      } | null;
      if (!emp) return false;
      if (ctx.profile.role === "admin") {
        return ctx.adminBranchIds.includes(emp.primary_branch_id);
      }
      if (ctx.profile.role === "manager" && ctx.employee) {
        return ctx.managerScopes.some(
          (s) =>
            s.can_view_payroll &&
            (s.branch_id === null || s.branch_id === emp.primary_branch_id) &&
            (s.department_id === null || s.department_id === emp.department_id),
        );
      }
      return false;
    });

    return NextResponse.json({
      ok: true,
      period,
      items: visibleItems,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const { id } = await context.params;
    assertUuid(id);
    const admin = createAdminClient();

    const { data: period } = await admin
      .from("payroll_periods")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!period) {
      throw new ApiError(404, "PAYROLL_NOT_FOUND", "Không tìm thấy kỳ lương.");
    }
    if (ctx.profile.role === "admin") {
      requireBranchAccess(ctx, period.branch_id);
    }

    if (period.status !== "draft") {
      throw new ApiError(
        409,
        "PAYROLL_NOT_DRAFT",
        "Chỉ được xóa kỳ lương khi đang ở trạng thái Bản nháp (Draft).",
      );
    }

    const { error } = await admin.from("payroll_periods").delete().eq("id", id);
    if (error) throw new ApiError(500, "PAYROLL_DELETE_FAILED", error.message);

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: period.branch_id,
      action: "PAYROLL_PERIOD_DELETE",
      entityType: "payroll_periods",
      entityId: id,
      beforeData: {
        period_code: period.period_code,
        title: period.title,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
