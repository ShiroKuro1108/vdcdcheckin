import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireBranchAccess, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError } from "@/lib/http/responses";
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
    if (period.status !== "approved") {
      throw new ApiError(
        409,
        "INVALID_STATUS",
        "Kỳ lương phải ở trạng thái Đã duyệt (Approved) trước khi khóa sổ.",
      );
    }

    const { data: updated, error } = await admin
      .from("payroll_periods")
      .update({
        status: "paid_locked",
        locked_by: ctx.userId,
        locked_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !updated) throw new ApiError(500, "LOCK_FAILED", error?.message || "Lỗi khóa sổ.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: period.branch_id,
      action: "PAYROLL_PERIOD_LOCK",
      entityType: "payroll_periods",
      entityId: id,
      beforeData: { status: "approved" },
      afterData: { status: "paid_locked" },
    });

    return NextResponse.json({ ok: true, period: updated });
  } catch (err) {
    return jsonError(err);
  }
}
