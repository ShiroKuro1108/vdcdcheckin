import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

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

    const { data: existing } = await admin
      .from("attendance_records")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "RECORD_NOT_FOUND", "Không tìm thấy bản ghi chấm công.");
    }

    const { error } = await admin.from("attendance_records").delete().eq("id", id);
    if (error) {
      throw new ApiError(
        409,
        "RECORD_DELETE_FAILED",
        error.message.includes("paid_locked")
          ? "Bản ghi thuộc kỳ lương đã khóa sổ, không thể xóa."
          : error.message,
      );
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "ATTENDANCE_DELETE",
      entityType: "attendance_records",
      entityId: id,
      beforeData: {
        employee_id: existing.employee_id,
        work_date: existing.work_date,
        check_in_mode: existing.check_in_mode,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
