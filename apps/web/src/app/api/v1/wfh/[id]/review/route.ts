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

    const { data: wfh } = await admin
      .from("wfh_requests")
      .select("*, employees!inner(id, user_id)")
      .eq("id", id)
      .maybeSingle();

    if (!wfh) throw new ApiError(404, "WFH_NOT_FOUND", "Không tìm thấy đơn WFH.");
    if (wfh.status !== "pending") {
      throw new ApiError(409, "ALREADY_DECIDED", "Đơn WFH đã được xử lý.");
    }

    const allowed = await canManageEmployee(ctx, wfh.employee_id);
    if (!allowed) throw new ApiError(403, "FORBIDDEN", "Không có quyền duyệt đơn WFH này.");

    const { data: updated, error } = await admin
      .from("wfh_requests")
      .update({
        status: body.decision,
        reviewed_by: ctx.userId,
        reviewed_at: new Date().toISOString(),
        review_note: body.reviewNote,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !updated) throw new ApiError(500, "WFH_REVIEW_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "WFH_REVIEW",
      entityType: "wfh_requests",
      entityId: id,
      afterData: { status: body.decision, reviewNote: body.reviewNote },
    });

    const empUserId = (wfh.employees as { user_id: string | null } | null)?.user_id;
    if (empUserId) {
      await notifyUsers({
        recipientUserIds: [empUserId],
        eventType: "WFH_DECIDED",
        title: body.decision === "approved" ? "Đơn WFH đã được duyệt" : "Đơn WFH bị từ chối",
        body: `Ngày ${wfh.work_date}: ${body.reviewNote}`,
        targetUrl: "/employee/online-requests",
      });
    }

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return jsonError(err);
  }
}
