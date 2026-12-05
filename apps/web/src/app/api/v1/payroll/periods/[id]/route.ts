import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { canViewEmployeePayroll, requireAuth, requireRole } from "@/lib/auth/context";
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
    const admin = createAdminClient();

    const { data: period } = await admin
      .from("payroll_periods")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!period) {
      throw new ApiError(404, "PAYROLL_NOT_FOUND", "Không tìm thấy kỳ lương.");
    }

    if (ctx.profile.role !== "admin" && period.status === "draft") {
      throw new ApiError(403, "PAYROLL_NOT_PUBLISHED", "Kỳ lương này chưa được phát hành.");
    }

    const { data: rawItems, error } = await admin
      .from("payroll_items")
      .select(
        "*, employees!inner(id, employee_code, full_name, primary_branch_id, department_id, branches!employees_primary_branch_id_fkey(name), departments!employees_department_id_fkey(name))",
      )
      .eq("payroll_period_id", id);

    if (error) throw new ApiError(500, "PAYROLL_ITEMS_FAILED", error.message);

    const visibleItems: unknown[] = [];
    for (const item of rawItems ?? []) {
      const allowed = await canViewEmployeePayroll(ctx, item.employee_id as string);
      if (allowed) {
        visibleItems.push(item);
      }
    }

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
    requireRole(ctx, ["admin"]);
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
