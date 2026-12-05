import { adminShiftSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const shiftPatchSchema = adminShiftSchema.partial().extend({
  id: z.string().uuid(),
});

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("shifts")
      .select("*")
      .order("code", { ascending: true });
    if (error) throw new ApiError(500, "QUERY_FAILED", error.message);
    return NextResponse.json({ ok: true, items: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const body = await parseJsonBody(request, adminShiftSchema);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("shifts")
      .insert({
        code: body.code,
        name: body.name,
        start_time: body.startTime,
        end_time: body.endTime,
        is_overnight: body.isOvernight,
        late_grace_minutes: body.lateGraceMinutes,
        early_leave_grace_minutes: body.earlyLeaveGraceMinutes,
        half_day_hours_threshold: body.halfDayHoursThreshold,
        full_day_hours_threshold: body.fullDayHoursThreshold,
        weekly_off_days: body.weeklyOffDays,
        is_active: body.isActive,
      })
      .select("*")
      .single();

    if (error || !created) throw new ApiError(409, "SHIFT_CREATE_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "SHIFT_CREATE",
      entityType: "shifts",
      entityId: created.id,
      afterData: created,
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const body = await parseJsonBody(request, shiftPatchSchema);
    const admin = createAdminClient();

    const patch: Record<string, unknown> = {};
    if (body.code !== undefined) patch.code = body.code;
    if (body.name !== undefined) patch.name = body.name;
    if (body.startTime !== undefined) patch.start_time = body.startTime;
    if (body.endTime !== undefined) patch.end_time = body.endTime;
    if (body.isOvernight !== undefined) patch.is_overnight = body.isOvernight;
    if (body.lateGraceMinutes !== undefined) {
      patch.late_grace_minutes = body.lateGraceMinutes;
    }
    if (body.earlyLeaveGraceMinutes !== undefined) {
      patch.early_leave_grace_minutes = body.earlyLeaveGraceMinutes;
    }
    if (body.halfDayHoursThreshold !== undefined) {
      patch.half_day_hours_threshold = body.halfDayHoursThreshold;
    }
    if (body.fullDayHoursThreshold !== undefined) {
      patch.full_day_hours_threshold = body.fullDayHoursThreshold;
    }
    if (body.weeklyOffDays !== undefined) patch.weekly_off_days = body.weeklyOffDays;
    if (body.isActive !== undefined) patch.is_active = body.isActive;

    const { data: updated, error } = await admin
      .from("shifts")
      .update(patch)
      .eq("id", body.id)
      .select("*")
      .single();

    if (error || !updated) throw new ApiError(404, "SHIFT_UPDATE_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "SHIFT_UPDATE",
      entityType: "shifts",
      entityId: body.id,
      afterData: updated,
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const { searchParams } = new URL(request.url);
    const id = assertUuid(searchParams.get("id") || "", "Shift ID");
    const admin = createAdminClient();

    const [{ count: empCount }, { count: assignCount }, { count: attCount }] =
      await Promise.all([
        admin
          .from("employees")
          .select("id", { count: "exact", head: true })
          .eq("default_shift_id", id),
        admin
          .from("employee_shift_assignments")
          .select("id", { count: "exact", head: true })
          .eq("shift_id", id),
        admin
          .from("attendance_records")
          .select("id", { count: "exact", head: true })
          .eq("shift_id", id),
      ]);

    if ((empCount ?? 0) > 0 || (assignCount ?? 0) > 0 || (attCount ?? 0) > 0) {
      throw new ApiError(
        409,
        "SHIFT_IN_USE",
        "Ca làm đang được gán cho nhân sự hoặc đã phát sinh chấm công; hãy Tắt ca làm thay vì xóa.",
      );
    }

    const { data: existing } = await admin
      .from("shifts")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) throw new ApiError(404, "SHIFT_NOT_FOUND", "Không tìm thấy ca làm.");

    const { error } = await admin.from("shifts").delete().eq("id", id);
    if (error) throw new ApiError(409, "SHIFT_DELETE_FAILED", error.message);

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "SHIFT_DELETE",
      entityType: "shifts",
      entityId: id,
      beforeData: existing,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
