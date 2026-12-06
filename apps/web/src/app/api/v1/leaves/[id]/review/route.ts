import { computeSandwichSpans, leaveReviewSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { getCompanySettings } from "@/lib/attendance/helpers";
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
    const body = await parseJsonBody(request, leaveReviewSchema);
    const admin = createAdminClient();

    const { data: leave } = await admin
      .from("leave_requests")
      .select("*, employees!inner(id, user_id, full_name)")
      .eq("id", id)
      .maybeSingle();

    if (!leave) {
      throw new ApiError(404, "LEAVE_NOT_FOUND", "Không tìm thấy đơn nghỉ phép.");
    }

    if (leave.status !== "pending") {
      throw new ApiError(409, "ALREADY_DECIDED", "Đơn nghỉ phép đã được xử lý.");
    }

    const allowed = await canManageEmployee(ctx, leave.employee_id);
    if (!allowed) {
      throw new ApiError(403, "FORBIDDEN", "Bạn không có quyền duyệt đơn nghỉ phép này.");
    }

    const { data: updated, error: updateErr } = await admin
      .from("leave_requests")
      .update({
        status: body.decision,
        reviewed_by: ctx.userId,
        reviewed_at: new Date().toISOString(),
        rejection_reason: body.decision === "rejected" ? body.rejectionReason : null,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (updateErr || !updated) {
      throw new ApiError(500, "LEAVE_REVIEW_FAILED", updateErr?.message || "Không thể cập nhật.");
    }

    const year = Number(String(leave.start_date).slice(0, 4));
    if (leave.leave_type !== "unpaid") {
      const { data: bal } = await admin
        .from("leave_balances")
        .select("*")
        .eq("employee_id", leave.employee_id)
        .eq("year", year)
        .eq("leave_type", leave.leave_type)
        .maybeSingle();

      if (bal) {
        const deducted = Number(leave.deducted_days);
        await admin
          .from("leave_balances")
          .update({
            pending_days: Math.max(0, Number(bal.pending_days) - deducted),
            used_days:
              body.decision === "approved"
                ? Number(bal.used_days) + deducted
                : Number(bal.used_days),
          })
          .eq("id", bal.id);
      }
    }

    // Áp dụng Sandwich Rule tự động nếu bật và đơn được duyệt
    let generatedSandwichRows: unknown[] = [];
    if (body.decision === "approved") {
      const settings = await getCompanySettings();
      if (settings.enable_sandwich_rule) {
        const { data: holidayRows } = await admin
          .from("holidays")
          .select("holiday_date");
        const holidayDates = (holidayRows ?? []).map((h) => h.holiday_date as string);

        const { data: approvedOthers } = await admin
          .from("leave_requests")
          .select("start_date, end_date")
          .eq("employee_id", leave.employee_id)
          .eq("status", "approved")
          .eq("is_system_generated", false)
          .neq("id", leave.id);

        const spans = computeSandwichSpans({
          startDate: leave.start_date,
          endDate: leave.end_date,
          adjacentApprovedRanges: (approvedOthers ?? []).map((r) => ({
            startDate: r.start_date as string,
            endDate: r.end_date as string,
          })),
          weeklyOffDays: settings.weekly_off_days,
          holidayDates,
          enableSandwichRule: true,
        });

        if (spans.length > 0) {
          const rows = spans.map((span) => ({
            employee_id: leave.employee_id,
            leave_type: leave.leave_type,
            duration_type: "full_day",
            start_date: span.startDate,
            end_date: span.endDate,
            deducted_days: span.deductedDays,
            reason: `Hệ thống áp dụng quy tắc gộp ngày nghỉ xen kẽ (Sandwich Rule) theo đơn ${leave.id}`,
            status: "approved",
            is_system_generated: true,
            parent_leave_request_id: leave.id,
            reviewed_by: ctx.userId,
            reviewed_at: new Date().toISOString(),
          }));

          const { data: insertedSandwich } = await admin
            .from("leave_requests")
            .insert(rows)
            .select("*");
          generatedSandwichRows = insertedSandwich ?? [];
        }
      }
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "LEAVE_REQUEST_REVIEW",
      entityType: "leave_requests",
      entityId: id,
      beforeData: { status: leave.status },
      afterData: {
        status: body.decision,
        rejectionReason: body.rejectionReason ?? null,
        sandwichGeneratedCount: generatedSandwichRows.length,
      },
    });

    const empUserId = (leave.employees as { user_id: string | null } | null)?.user_id;
    if (empUserId) {
      await notifyUsers({
        recipientUserIds: [empUserId],
        eventType: "LEAVE_REQUEST_DECIDED",
        title:
          body.decision === "approved"
            ? "Đơn nghỉ phép đã được phê duyệt"
            : "Đơn nghỉ phép bị từ chối",
        body:
          body.decision === "approved"
            ? `Đơn nghỉ (${leave.start_date} - ${leave.end_date}) đã được duyệt.`
            : `Lý do: ${body.rejectionReason}`,
        targetUrl: "/employee/leave-requests",
      });
    }

    return NextResponse.json({
      ok: true,
      item: updated,
      sandwichGenerated: generatedSandwichRows,
    });
  } catch (err) {
    return jsonError(err);
  }
}
