import { checkOutRequestSchema, evaluateCheckOut } from "@chamcong/shared";
import { NextResponse } from "next/server";
import {
  getCompanySettings,
  resolveBranchWorkdayRules,
  resolveShiftByIdWithBranch,
} from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { isOwnedEmployeePhotoPath, requireAuth, requireEmployee } from "@/lib/auth/context";
import { reverseGeocodeNominatim } from "@/lib/geocoding/nominatim";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const employee = requireEmployee(ctx);
    const body = await parseJsonBody(request, checkOutRequestSchema);
    const admin = createAdminClient();
    const settings = await getCompanySettings();

    if (body.photoPath && !isOwnedEmployeePhotoPath(body.photoPath, employee.id)) {
      throw new ApiError(403, "INVALID_PHOTO_OWNER", "Đường dẫn ảnh không hợp lệ.");
    }

    const { data: openRecord } = await admin
      .from("attendance_records")
      .select("*")
      .eq("employee_id", employee.id)
      .is("check_out_at", null)
      .order("check_in_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!openRecord) {
      throw new ApiError(
        404,
        "NO_OPEN_SESSION",
        "Không có phiên làm việc nào đang mở để Check-out.",
      );
    }

    if (openRecord.check_in_mode === "field" && (body.latitude === undefined || body.longitude === undefined)) {
      throw new ApiError(
        400,
        "FIELD_CHECKOUT_GPS_REQUIRED",
        "Check-out hiện trường bắt buộc thu thập tọa độ GPS.",
      );
    }

    const checkOutAt = new Date();
    let checkOutAddress = body.resolvedAddress ?? null;
    if (!checkOutAddress && body.latitude !== undefined && body.longitude !== undefined) {
      const geo = await reverseGeocodeNominatim(body.latitude, body.longitude);
      checkOutAddress = geo.address;
    }

    const shift = await resolveShiftByIdWithBranch({
      shiftId: openRecord.shift_id,
      employeeId: employee.id,
      defaultShiftId: employee.default_shift_id,
      workDate: openRecord.work_date,
      primaryBranchId: employee.primary_branch_id,
    });

    const workdayRules = await resolveBranchWorkdayRules({
      branchId: openRecord.branch_id ?? employee.primary_branch_id,
      workDate: openRecord.work_date,
      weeklyOffDays: settings.weekly_off_days,
      shiftWeeklyOffDays: shift.weekly_off_days,
    });

    const evalOut = evaluateCheckOut({
      checkInAt: new Date(openRecord.check_in_at),
      checkOutAt,
      shift,
      existingLateMinutes: openRecord.late_minutes ?? 0,
      allowSameDayOtOffset: settings.allow_same_day_ot_offset,
      autoFullDayOnWorkingDay: workdayRules.autoFullDayOnWorkingDay,
      isWorkingDay: workdayRules.isWorkingDay,
      timeZone: settings.timezone,
    });

    const { data: updated, error: updateErr } = await admin
      .from("attendance_records")
      .update({
        check_out_at: checkOutAt.toISOString(),
        check_out_channel: body.channel,
        check_out_lat: body.latitude ?? null,
        check_out_lng: body.longitude ?? null,
        check_out_accuracy_meters: body.accuracyMeters ?? null,
        check_out_address: checkOutAddress,
        check_out_photo_path: body.photoPath ?? null,
        work_summary: body.workSummary ?? null,
        actual_work_minutes: evalOut.actualWorkMinutes,
        late_minutes: evalOut.lateMinutes,
        early_leave_minutes: evalOut.earlyLeaveMinutes,
        overtime_minutes: evalOut.overtimeMinutes,
        day_credit: evalOut.dayCredit,
        day_status: evalOut.dayStatus,
      })
      .eq("id", openRecord.id)
      .select("*")
      .single();

    if (updateErr || !updated) {
      throw new ApiError(500, "CHECKOUT_FAILED", "Không thể cập nhật Check-out.");
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "ATTENDANCE_CHECK_OUT",
      entityType: "attendance_records",
      entityId: updated.id,
      afterData: {
        actualWorkMinutes: evalOut.actualWorkMinutes,
        dayCredit: evalOut.dayCredit,
        dayStatus: evalOut.dayStatus,
      },
    });

    return NextResponse.json({ ok: true, record: updated });
  } catch (err) {
    return jsonError(err);
  }
}
