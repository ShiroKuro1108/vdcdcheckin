import {
  attendanceAdjustmentReviewSchema,
  evaluateCheckIn,
  evaluateCheckOut,
} from "@chamcong/shared";
import { NextResponse } from "next/server";
import {
  getCompanySettings,
  resolveShiftForEmployee,
} from "@/lib/attendance/helpers";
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
    const body = await parseJsonBody(request, attendanceAdjustmentReviewSchema);
    const admin = createAdminClient();

    const { data: adj } = await admin
      .from("attendance_adjustments")
      .select("*, employees!inner(id, user_id, default_shift_id, primary_branch_id)")
      .eq("id", id)
      .maybeSingle();

    if (!adj) {
      throw new ApiError(404, "NOT_FOUND", "Không tìm thấy yêu cầu giải trình.");
    }

    if (adj.status !== "pending") {
      throw new ApiError(409, "ALREADY_DECIDED", "Yêu cầu giải trình đã được xử lý.");
    }

    const allowed = await canManageEmployee(ctx, adj.employee_id);
    if (!allowed) {
      throw new ApiError(403, "FORBIDDEN", "Bạn không có quyền duyệt giải trình này.");
    }

    const { data: updatedAdj, error: adjErr } = await admin
      .from("attendance_adjustments")
      .update({
        status: body.decision,
        reviewed_by: ctx.userId,
        reviewed_at: new Date().toISOString(),
        review_note: body.reviewNote,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (adjErr || !updatedAdj) {
      throw new ApiError(500, "UPDATE_FAILED", adjErr?.message || "Lỗi cập nhật.");
    }

    // Nếu duyệt và có mốc giờ điều chỉnh -> cập nhật vào bản ghi chấm công tương ứng
    if (body.decision === "approved" && adj.attendance_record_id) {
      const { data: rec } = await admin
        .from("attendance_records")
        .select("*")
        .eq("id", adj.attendance_record_id)
        .maybeSingle();

      if (rec) {
        const settings = await getCompanySettings();
        const emp = adj.employees as {
          id: string;
          default_shift_id: string | null;
          primary_branch_id: string;
        };
        const shift = await resolveShiftForEmployee(
          emp.id,
          emp.default_shift_id,
          rec.work_date,
          emp.primary_branch_id,
        );

        const nextIn = adj.requested_check_in_at
          ? new Date(adj.requested_check_in_at)
          : new Date(rec.check_in_at);
        const nextOut = adj.requested_check_out_at
          ? new Date(adj.requested_check_out_at)
          : rec.check_out_at
            ? new Date(rec.check_out_at)
            : null;

        const evalIn = evaluateCheckIn({
          checkInAt: nextIn,
          shift,
          timeZone: settings.timezone,
        });

        const patch: Record<string, unknown> = {
          check_in_at: nextIn.toISOString(),
          late_minutes: evalIn.lateMinutes,
          manual_adjusted: true,
          manual_adjust_reason: body.reviewNote,
          manual_adjusted_by: ctx.userId,
          is_auto_checkout: false,
        };

        if (nextOut) {
          const evalOut = evaluateCheckOut({
            checkInAt: nextIn,
            checkOutAt: nextOut,
            shift,
            existingLateMinutes: evalIn.lateMinutes,
            allowSameDayOtOffset: settings.allow_same_day_ot_offset,
            timeZone: settings.timezone,
          });
          patch.check_out_at = nextOut.toISOString();
          patch.actual_work_minutes = evalOut.actualWorkMinutes;
          patch.late_minutes = evalOut.lateMinutes;
          patch.early_leave_minutes = evalOut.earlyLeaveMinutes;
          patch.overtime_minutes = evalOut.overtimeMinutes;
          patch.day_credit = evalOut.dayCredit;
          patch.day_status = evalOut.dayStatus;
        }

        await admin.from("attendance_records").update(patch).eq("id", rec.id);
      }
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "ATTENDANCE_ADJUSTMENT_REVIEW",
      entityType: "attendance_adjustments",
      entityId: id,
      beforeData: { status: adj.status },
      afterData: { status: body.decision, reviewNote: body.reviewNote },
    });

    const empUserId = (adj.employees as { user_id: string | null } | null)?.user_id;
    if (empUserId) {
      await notifyUsers({
        recipientUserIds: [empUserId],
        eventType: "ATTENDANCE_ADJUSTMENT_REVIEWED",
        title:
          body.decision === "approved"
            ? "Giải trình công đã được duyệt"
            : "Giải trình công bị từ chối",
        body: `Ngày ${adj.work_date}: ${body.reviewNote}`,
        targetUrl: "/employee/explanations",
      });
    }

    return NextResponse.json({ ok: true, item: updatedAdj });
  } catch (err) {
    return jsonError(err);
  }
}
