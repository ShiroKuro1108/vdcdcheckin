import { createHash, timingSafeEqual } from "node:crypto";
import { evaluateCheckOut, formatWorkDate } from "@chamcong/shared";
import { NextResponse } from "next/server";
import {
  getCompanySettings,
  resolveBranchWorkdayRules,
  resolveShiftForEmployee,
} from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { getServerEnv } from "@/lib/env";
import { ApiError, jsonError } from "@/lib/http/responses";
import { notifyUsers } from "@/lib/notifications/service";
import { createAdminClient } from "@/lib/supabase/admin";

function verifyCronSecret(provided: string | null, expected: string): boolean {
  if (!provided || !expected) return false;
  // Băm SHA-256 trước khi so sánh timingSafeEqual để cố định độ dài 32 byte, tránh lộ độ dài khóa.
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  try {
    const env = getServerEnv();
    const providedSecret = request.headers.get("x-cron-secret");

    if (!verifyCronSecret(providedSecret, env.cronSecret)) {
      throw new ApiError(401, "INVALID_CRON_SECRET", "Cron secret không hợp lệ.");
    }

    if (!env.supabaseAdminConfigured) {
      throw new ApiError(503, "SUPABASE_NOT_CONFIGURED", "Supabase chưa cấu hình.");
    }

    const admin = createAdminClient();
    const settings = await getCompanySettings();
    const now = new Date();
    const todayWorkDate = formatWorkDate(now, settings.timezone);

    const { data: openRecords, error } = await admin
      .from("attendance_records")
      .select("*, employees!inner(id, user_id, full_name, default_shift_id, primary_branch_id)")
      .is("check_out_at", null)
      .lte("work_date", todayWorkDate)
      .limit(500);

    if (error) {
      throw new ApiError(500, "AUTO_CHECKOUT_QUERY_FAILED", error.message);
    }

    let closedCount = 0;
    const closedIds: string[] = [];

    for (const rec of openRecords ?? []) {
      const emp = rec.employees as {
        id: string;
        user_id: string | null;
        full_name: string;
        default_shift_id: string | null;
        primary_branch_id: string;
      };

      const shift = await resolveShiftForEmployee(
        emp.id,
        emp.default_shift_id,
        rec.work_date,
        emp.primary_branch_id,
      );

      const workdayRules = await resolveBranchWorkdayRules({
        branchId: rec.branch_id ?? emp.primary_branch_id,
        workDate: rec.work_date,
        weeklyOffDays: settings.weekly_off_days,
        shiftWeeklyOffDays: shift.weekly_off_days,
      });

      const evalOut = evaluateCheckOut({
        checkInAt: new Date(rec.check_in_at),
        checkOutAt: now,
        shift,
        existingLateMinutes: rec.late_minutes ?? 0,
        allowSameDayOtOffset: settings.allow_same_day_ot_offset,
        isAutoCheckout: true,
        autoFullDayOnWorkingDay: workdayRules.autoFullDayOnWorkingDay,
        isWorkingDay: workdayRules.isWorkingDay,
        timeZone: settings.timezone,
      });

      const { error: updateErr } = await admin
        .from("attendance_records")
        .update({
          check_out_at: now.toISOString(),
          is_auto_checkout: true,
          actual_work_minutes: evalOut.actualWorkMinutes,
          late_minutes: evalOut.lateMinutes,
          early_leave_minutes: evalOut.earlyLeaveMinutes,
          overtime_minutes: evalOut.overtimeMinutes,
          day_credit: evalOut.dayCredit,
          day_status: evalOut.dayStatus,
        })
        .eq("id", rec.id)
        .is("check_out_at", null);

      if (!updateErr) {
        closedCount += 1;
        closedIds.push(rec.id);

        if (emp.user_id) {
          await notifyUsers({
            recipientUserIds: [emp.user_id],
            eventType: "AUTO_CHECKOUT",
            title: "Hệ thống đã tự động đóng ca cuối ngày",
            body: `Phiên ngày ${rec.work_date} đã được tự động đóng ca. Vui lòng gửi giải trình nếu bạn quên Check-out.`,
            targetUrl: "/employee/explanations",
          });
        }
      }
    }

    await writeAuditLog({
      actorRole: "system_cron",
      action: "CRON_AUTO_CHECKOUT",
      entityType: "attendance_records",
      metadata: { closedCount, closedIds },
    });

    return NextResponse.json({ ok: true, closedCount });
  } catch (err) {
    return jsonError(err);
  }
}
