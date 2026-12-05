import { payrollItemAdjustSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireBranchAccess, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const { id } = await context.params;
    assertUuid(id);
    const body = await parseJsonBody(request, payrollItemAdjustSchema);
    const admin = createAdminClient();

    const { data: item } = await admin
      .from("payroll_items")
      .select("*, payroll_periods!inner(id, status, branch_id)")
      .eq("id", id)
      .maybeSingle();

    if (!item) {
      throw new ApiError(404, "PAYROLL_ITEM_NOT_FOUND", "Không tìm thấy dòng lương.");
    }

    const periodInfo = item.payroll_periods as { status: string; branch_id: string | null };
    if (ctx.profile.role === "admin") {
      requireBranchAccess(ctx, periodInfo.branch_id);
    }

    const periodStatus = periodInfo.status;
    if (periodStatus !== "draft") {
      throw new ApiError(
        409,
        "PAYROLL_LOCKED",
        "Chỉ được điều chỉnh thủ công khi kỳ lương ở trạng thái Bản nháp (Draft).",
      );
    }

    const baseGross =
      Number(item.gross_pay) - Number(item.manual_bonus);
    const nextGross = baseGross + Math.round(body.manualBonus);
    const nextNet = Math.max(0, nextGross - Math.round(body.manualDeduction));

    const { data: updated, error } = await admin
      .from("payroll_items")
      .update({
        manual_bonus: Math.round(body.manualBonus),
        manual_deduction: Math.round(body.manualDeduction),
        adjustment_note: body.adjustmentNote,
        gross_pay: nextGross,
        net_pay: nextNet,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !updated) {
      throw new ApiError(500, "UPDATE_FAILED", error?.message || "Lỗi cập nhật.");
    }

    const { data: allItems } = await admin
      .from("payroll_items")
      .select("net_pay")
      .eq("payroll_period_id", item.payroll_period_id);

    const totalNet = (allItems ?? []).reduce(
      (sum, row) => sum + Number(row.net_pay),
      0,
    );
    await admin
      .from("payroll_periods")
      .update({ total_net_pay: totalNet })
      .eq("id", item.payroll_period_id);

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: periodInfo.branch_id,
      action: "PAYROLL_ITEM_ADJUST",
      entityType: "payroll_items",
      entityId: id,
      beforeData: {
        manual_bonus: item.manual_bonus,
        manual_deduction: item.manual_deduction,
        net_pay: item.net_pay,
      },
      afterData: {
        manual_bonus: updated.manual_bonus,
        manual_deduction: updated.manual_deduction,
        net_pay: updated.net_pay,
        note: body.adjustmentNote,
      },
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return jsonError(err);
  }
}
