import { overtimeRequestReviewSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { canManageEmployee, requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError, parseJsonBody } from "@/lib/http/responses";
import { notifyUsers } from "@/lib/notifications/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin", "manager"]);
    const { id } = await context.params;
    assertUuid(id);
    const body = await parseJsonBody(request, overtimeRequestReviewSchema);
    const admin = createAdminClient();

    const { data: ot } = await admin
      .from("overtime_requests")
      .select("*, employees!inner(id, user_id, full_name, primary_branch_id)")
      .eq("id", id)
      .maybeSingle();

    if (!ot) {
      throw new ApiError(404, "OVERTIME_NOT_FOUND", "Không tìm thấy phiếu tăng ca.");
    }

    if (ot.status !== "pending") {
      throw new ApiError(409, "ALREADY_DECIDED", "Phiếu tăng ca này đã được xử lý.");
    }

    const allowed = await canManageEmployee(ctx, ot.employee_id);
    if (!allowed) {
      throw new ApiError(403, "FORBIDDEN", "Bạn không có quyền duyệt phiếu tăng ca này.");
    }

    const approvedHours =
      body.decision === "approved"
        ? body.approvedHours ?? Number(ot.requested_hours)
        : 0;

    const { data: updated, error } = await admin
      .from("overtime_requests")
      .update({
        status: body.decision,
        approved_hours: body.decision === "approved" ? approvedHours : null,
        reviewed_by: ctx.userId,
        reviewed_at: new Date().toISOString(),
        review_note: body.reviewNote?.trim() || null,
      })
      .eq("id", id)
      .eq("status", "pending")
      .select("*")
      .single();

    if (error || !updated) {
      throw new ApiError(
        500,
        "OVERTIME_REVIEW_FAILED",
        error?.message || "Không thể duyệt phiếu tăng ca.",
      );
    }

    const emp = ot.employees as {
      user_id: string | null;
      full_name: string;
      primary_branch_id: string;
    };

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: emp.primary_branch_id,
      action:
        body.decision === "approved"
          ? "OVERTIME_REQUEST_APPROVE"
          : "OVERTIME_REQUEST_REJECT",
      entityType: "overtime_requests",
      entityId: updated.id,
      beforeData: ot,
      afterData: updated,
    });

    if (emp.user_id) {
      await notifyUsers({
        recipientUserIds: [emp.user_id],
        eventType:
          body.decision === "approved"
            ? "OVERTIME_REQUEST_APPROVED"
            : "OVERTIME_REQUEST_REJECTED",
        title:
          body.decision === "approved"
            ? "Phiếu tăng ca (OT) đã được duyệt"
            : "Phiếu tăng ca (OT) bị từ chối",
        body:
          body.decision === "approved"
            ? `Phiếu OT ngày ${ot.work_date} đã được duyệt ${approvedHours} giờ và sẽ tính vào bảng lương.`
            : `Phiếu OT ngày ${ot.work_date} bị từ chối: ${body.reviewNote || "Không đạt yêu cầu"}.`,
        targetUrl: "/employee/overtimes",
      });
    }

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return jsonError(err);
  }
}
