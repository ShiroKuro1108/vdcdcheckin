import { attendanceReviewSchema } from "@chamcong/shared";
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
    const body = await parseJsonBody(request, attendanceReviewSchema);
    const admin = createAdminClient();

    const { data: record } = await admin
      .from("attendance_records")
      .select("*, employees!inner(id, user_id, full_name)")
      .eq("id", id)
      .maybeSingle();

    if (!record) {
      throw new ApiError(404, "RECORD_NOT_FOUND", "Không tìm thấy bản ghi chấm công.");
    }

    const allowed = await canManageEmployee(ctx, record.employee_id);
    if (!allowed) {
      throw new ApiError(403, "FORBIDDEN", "Bạn không phụ trách nhân viên này.");
    }

    const updates: Record<string, unknown> = {
      approval_status: body.decision,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
      review_note: body.reviewNote,
    };

    if (body.decision === "rejected") {
      updates.day_credit = 0;
    }

    const { data: updated, error } = await admin
      .from("attendance_records")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !updated) {
      throw new ApiError(500, "REVIEW_FAILED", error?.message || "Không thể cập nhật rà soát.");
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "ATTENDANCE_REVIEW",
      entityType: "attendance_records",
      entityId: id,
      beforeData: { approval_status: record.approval_status },
      afterData: { approval_status: body.decision, review_note: body.reviewNote },
    });

    const targetUserId = (record.employees as { user_id: string | null } | null)?.user_id;
    if (targetUserId) {
      await notifyUsers({
        recipientUserIds: [targetUserId],
        eventType: "ATTENDANCE_REVIEWED",
        title:
          body.decision === "approved"
            ? "Bản ghi chấm công hiện trường đã được duyệt"
            : "Bản ghi chấm công hiện trường bị từ chối",
        body: `Ngày ${record.work_date}: ${body.reviewNote}`,
        targetUrl: "/employee",
      });
    }

    return NextResponse.json({ ok: true, record: updated });
  } catch (err) {
    return jsonError(err);
  }
}
