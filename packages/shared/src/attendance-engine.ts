import { DEFAULT_TIMEZONE } from "./constants";
import { calculateTravelSpeedMps, haversineDistanceMeters } from "./geo";
import type { DayStatus, Shift } from "./types";

export interface LocalDateTimeParts {
  workDate: string;
  minutesFromMidnight: number;
}

/**
 * Converts a Date into YYYY-MM-DD and minutes-from-midnight in the given IANA timezone.
 */
export function getLocalDateTimeParts(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): LocalDateTimeParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(map.hour ?? "0") % 24;
  const minute = Number(map.minute ?? "0");
  return {
    workDate: `${map.year}-${map.month}-${map.day}`,
    minutesFromMidnight: hour * 60 + minute,
  };
}

export function parseTimeToMinutes(timeStr: string): number {
  const [hh = "0", mm = "0"] = timeStr.split(":");
  return Number(hh) * 60 + Number(mm);
}

export interface CheckInEvaluationInput {
  checkInAt: Date;
  shift: Pick<
    Shift,
    | "start_time"
    | "end_time"
    | "is_overnight"
    | "late_grace_minutes"
    | "early_leave_grace_minutes"
    | "half_day_hours_threshold"
    | "full_day_hours_threshold"
  >;
  timeZone?: string;
}

export interface CheckInEvaluationResult {
  workDate: string;
  lateMinutes: number;
  dayStatus: Extract<DayStatus, "working" | "late">;
}

export function evaluateCheckIn(
  input: CheckInEvaluationInput,
): CheckInEvaluationResult {
  const { workDate, minutesFromMidnight } = getLocalDateTimeParts(
    input.checkInAt,
    input.timeZone ?? DEFAULT_TIMEZONE,
  );
  const shiftStartMinutes = parseTimeToMinutes(input.shift.start_time);
  const graceDeadline = shiftStartMinutes + input.shift.late_grace_minutes;
  const lateMinutes =
    minutesFromMidnight > graceDeadline
      ? minutesFromMidnight - graceDeadline
      : 0;

  return {
    workDate,
    lateMinutes,
    dayStatus: lateMinutes > 0 ? "late" : "working",
  };
}

export interface CheckOutEvaluationInput {
  checkInAt: Date;
  checkOutAt: Date;
  shift: Pick<
    Shift,
    | "start_time"
    | "end_time"
    | "is_overnight"
    | "late_grace_minutes"
    | "early_leave_grace_minutes"
    | "half_day_hours_threshold"
    | "full_day_hours_threshold"
  >;
  existingLateMinutes?: number;
  allowSameDayOtOffset?: boolean;
  isAutoCheckout?: boolean;
  autoFullDayOnWorkingDay?: boolean;
  isWorkingDay?: boolean;
  timeZone?: string;
}

export interface CheckOutEvaluationResult {
  actualWorkMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  dayCredit: 0 | 0.5 | 1;
  dayStatus: DayStatus;
}

export function evaluateCheckOut(
  input: CheckOutEvaluationInput,
): CheckOutEvaluationResult {
  const timeZone = input.timeZone ?? DEFAULT_TIMEZONE;
  const actualWorkMinutes = Math.max(
    0,
    Math.floor((input.checkOutAt.getTime() - input.checkInAt.getTime()) / 60_000),
  );

  const inParts = getLocalDateTimeParts(input.checkInAt, timeZone);
  const outParts = getLocalDateTimeParts(input.checkOutAt, timeZone);

  const dayDiff = Math.round(
    (Date.parse(`${outParts.workDate}T00:00:00Z`) -
      Date.parse(`${inParts.workDate}T00:00:00Z`)) /
      86_400_000,
  );
  const outRelativeMinutes = outParts.minutesFromMidnight + Math.max(0, dayDiff) * 1440;

  const shiftStartMinutes = parseTimeToMinutes(input.shift.start_time);
  let shiftEndMinutes = parseTimeToMinutes(input.shift.end_time);
  if (input.shift.is_overnight || shiftEndMinutes <= shiftStartMinutes) {
    shiftEndMinutes += 1440;
  }

  const earlyDeadline = shiftEndMinutes - input.shift.early_leave_grace_minutes;
  const rawEarlyLeaveMinutes =
    outRelativeMinutes < earlyDeadline ? earlyDeadline - outRelativeMinutes : 0;
  const rawOvertimeMinutes =
    outRelativeMinutes > shiftEndMinutes ? outRelativeMinutes - shiftEndMinutes : 0;

  let lateMinutes = input.existingLateMinutes ?? 0;
  let earlyLeaveMinutes = rawEarlyLeaveMinutes;
  // Quên check-out (auto-checkout) không bao giờ tự sinh giờ OT
  let overtimeMinutes = input.isAutoCheckout ? 0 : rawOvertimeMinutes;

  if (input.allowSameDayOtOffset && overtimeMinutes > 0) {
    const offsetForLate = Math.min(overtimeMinutes, lateMinutes);
    lateMinutes -= offsetForLate;
    overtimeMinutes -= offsetForLate;

    const offsetForEarly = Math.min(overtimeMinutes, earlyLeaveMinutes);
    earlyLeaveMinutes -= offsetForEarly;
    overtimeMinutes -= offsetForEarly;
  }

  const actualHours = actualWorkMinutes / 60;
  const isWorkingDay = input.isWorkingDay ?? true;
  let dayCredit: 0 | 0.5 | 1 = 0;
  let dayStatus: DayStatus = "incomplete";

  if (input.autoFullDayOnWorkingDay && isWorkingDay) {
    // Ngày làm việc bình thường (trừ Chủ nhật/ngày lễ): chấm công hợp lệ -> tính đủ 1 ngày công
    dayCredit = 1;
    dayStatus = lateMinutes > 0 ? "late" : "full_day";
    earlyLeaveMinutes = 0;
  } else if (input.isAutoCheckout && actualHours < input.shift.half_day_hours_threshold) {
    dayCredit = 0;
    dayStatus = "incomplete";
  } else if (actualHours >= input.shift.full_day_hours_threshold) {
    dayCredit = 1;
    dayStatus = lateMinutes > 0 ? "late" : "full_day";
  } else if (actualHours >= input.shift.half_day_hours_threshold) {
    dayCredit = 0.5;
    dayStatus = "half_day";
  }

  return {
    actualWorkMinutes,
    lateMinutes,
    earlyLeaveMinutes,
    overtimeMinutes,
    dayCredit,
    dayStatus,
  };
}

export interface TravelAnomalyInput {
  previousLatitude: number;
  previousLongitude: number;
  previousAt: Date;
  currentLatitude: number;
  currentLongitude: number;
  currentAt: Date;
  maxSpeedMps?: number;
  minDistanceMeters?: number;
}

export function detectTravelSpeedAnomaly(input: TravelAnomalyInput): {
  isAnomalous: boolean;
  distanceMeters: number;
  speedMps: number;
} {
  const maxSpeedMps = input.maxSpeedMps ?? 50; // ~180 km/h
  const minDistanceMeters = input.minDistanceMeters ?? 500;
  const elapsedSeconds = Math.max(
    0,
    (input.currentAt.getTime() - input.previousAt.getTime()) / 1000,
  );
  const from = {
    latitude: input.previousLatitude,
    longitude: input.previousLongitude,
  };
  const to = {
    latitude: input.currentLatitude,
    longitude: input.currentLongitude,
  };
  const distanceMeters = haversineDistanceMeters(from, to);
  const speedMps = calculateTravelSpeedMps(from, to, elapsedSeconds);

  return {
    isAnomalous: distanceMeters > minDistanceMeters && speedMps > maxSpeedMps,
    distanceMeters,
    speedMps: Number.isFinite(speedMps) ? Math.round(speedMps * 100) / 100 : speedMps,
  };
}
