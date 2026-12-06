import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireBranchAccess, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError } from "@/lib/http/responses";
import { notifyUsers } from "@/lib/notifications/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(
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

    if (!period) throw new ApiError(404, "PAYROLL_NOT_FOUND", "Không tìm thấy kỳ lương.");
    if (ctx.profile.role === "admin") {
      requireBranchAccess(ctx, period.branch_id);
    }
    if (period.status !== "draft") {
      throw new ApiError(409, "INVALID_STATUS", "Chỉ kỳ lương Bản nháp mới có thể duyệt.");
    }

    const { data: updated, error } = await admin
      .from("payroll_periods")
      .update({
        status: "approved",
        approved_by: ctx.userId,
        approved_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !updated) throw new ApiError(500, "APPROVE_FAILED", error?.message || "Lỗi.");

    const { data: items } = await admin
      .from("payroll_items")
      .select("employees!inner(user_id)")
      .eq("payroll_period_id", id);

    const userIds = (items ?? [])
      .map((row) => {
        const emp = Array.isArray(row.employees)
          ? row.employees[0]
          : (row.employees as { user_id?: string | null } | null);
        return emp?.user_id ?? null;
      })
      .filter((uid): uid is string => Boolean(uid));

    await notifyUsers({
      recipientUserIds: userIds,
      eventType: "PAYROLL_PUBLISHED",
      title: `Đã phát hành bảng lương: ${period.title}`,
      body: "Bạn có thể xem chi tiết công – lương và xuất phiếu lương PDF/XLSX/CSV ngay trên Mobile Web.",
      targetUrl: "/employee/payroll",
      metadata: { payrollPeriodId: id },
    });

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: period.branch_id,
      action: "PAYROLL_PERIOD_APPROVE",
      entityType: "payroll_periods",
      entityId: id,
      beforeData: { status: "draft" },
      afterData: { status: "approved", notifiedUsers: userIds.length },
    });

    return NextResponse.json({ ok: true, period: updated });
  } catch (err) {
    return jsonError(err);
  }
}
