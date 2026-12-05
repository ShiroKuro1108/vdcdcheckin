import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { canManageEmployee, requireAuth } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth(request);
    const { id } = await context.params;
    assertUuid(id);
    const admin = createAdminClient();

    const { data: leave } = await admin
      .from("leave_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!leave) {
      throw new ApiError(404, "LEAVE_NOT_FOUND", "Không tìm thấy đơn nghỉ phép.");
    }

    const isOwner = ctx.employee?.id === leave.employee_id;
    const isManagerOrAdmin = await canManageEmployee(ctx, leave.employee_id);
    if (!isOwner && !isManagerOrAdmin) {
      throw new ApiError(403, "FORBIDDEN", "Bạn không có quyền thao tác trên đơn này.");
    }

    const year = Number(String(leave.start_date).slice(0, 4));

    if (leave.status === "pending") {
      const { data: updated, error } = await admin
        .from("leave_requests")
        .update({ status: "withdrawn" })
        .eq("id", id)
        .select("*")
        .single();

      if (error || !updated) {
        throw new ApiError(500, "WITHDRAW_FAILED", error?.message || "Lỗi rút đơn.");
      }

      if (leave.leave_type !== "unpaid") {
        const { data: bal } = await admin
          .from("leave_balances")
          .select("*")
          .eq("employee_id", leave.employee_id)
          .eq("year", year)
          .eq("leave_type", leave.leave_type)
          .maybeSingle();

        if (bal) {
          await admin
            .from("leave_balances")
            .update({
              pending_days: Math.max(
                0,
                Number(bal.pending_days) - Number(leave.deducted_days),
              ),
            })
            .eq("id", bal.id);
        }
      }

      await writeAuditLog({
        actorUserId: ctx.userId,
        actorRole: ctx.profile.role,
        action: "LEAVE_REQUEST_WITHDRAW",
        entityType: "leave_requests",
        entityId: id,
      });

      return NextResponse.json({ ok: true, item: updated });
    }

    if (leave.status === "approved" && isOwner && !isManagerOrAdmin) {
      const { data: updated, error } = await admin
        .from("leave_requests")
        .update({ status: "cancel_requested" })
        .eq("id", id)
        .select("*")
        .single();

      if (error || !updated) {
        throw new ApiError(500, "CANCEL_REQUEST_FAILED", error?.message || "Lỗi yêu cầu hủy.");
      }

      await writeAuditLog({
        actorUserId: ctx.userId,
        actorRole: ctx.profile.role,
        action: "LEAVE_REQUEST_CANCEL_REQUESTED",
        entityType: "leave_requests",
        entityId: id,
      });

      return NextResponse.json({ ok: true, item: updated });
    }

    if (
      (leave.status === "approved" || leave.status === "cancel_requested") &&
      isManagerOrAdmin
    ) {
      const { data: updated, error } = await admin
        .from("leave_requests")
        .update({ status: "cancelled" })
        .eq("id", id)
        .select("*")
        .single();

      if (error || !updated) {
        throw new ApiError(500, "CANCEL_FAILED", error?.message || "Không thể hủy đơn.");
      }

      // Thu hồi các bản ghi Sandwich Rule sinh tự động gắn với đơn này
      await admin
        .from("leave_requests")
        .update({ status: "cancelled" })
        .eq("parent_leave_request_id", id)
        .eq("is_system_generated", true);

      if (leave.leave_type !== "unpaid") {
        const { data: bal } = await admin
          .from("leave_balances")
          .select("*")
          .eq("employee_id", leave.employee_id)
          .eq("year", year)
          .eq("leave_type", leave.leave_type)
          .maybeSingle();

        if (bal) {
          await admin
            .from("leave_balances")
            .update({
              used_days: Math.max(
                0,
                Number(bal.used_days) - Number(leave.deducted_days),
              ),
            })
            .eq("id", bal.id);
        }
      }

      await writeAuditLog({
        actorUserId: ctx.userId,
        actorRole: ctx.profile.role,
        action: "LEAVE_REQUEST_CANCELLED",
        entityType: "leave_requests",
        entityId: id,
      });

      return NextResponse.json({ ok: true, item: updated });
    }

    throw new ApiError(409, "INVALID_LEAVE_STATE", "Không thể rút/hủy ở trạng thái hiện tại.");
  } catch (err) {
    return jsonError(err);
  }
}
