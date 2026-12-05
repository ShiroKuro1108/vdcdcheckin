import { enumerateDateRange, isNonWorkingDate } from "./leave-engine";
import type {
  AttendanceRecord,
  LeaveRequestRecord,
  StandardWorkdaysMode,
} from "./types";

export interface EmployeeCompensationInput {
  baseSalary: number;
  fixedAllowance: number;
  fieldAllowancePerDay: number;
  overtimeHourlyRate: number;
}

export interface PayrollDailyBreakdown {
  date: string;
  classification:
    | "full_day"
    | "half_day"
    | "paid_leave"
    | "unpaid_leave"
    | "holiday"
    | "weekly_off"
    | "absent";
  mode?: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  lateMinutes: number;
  overtimeMinutes: number;
  credit: number;
}

export interface ComputePayrollInput {
  employeeId: string;
  periodStart: string;
  periodEnd: string;
  attendanceRecords: ReadonlyArray<
    Pick<
      AttendanceRecord,
      | "work_date"
      | "check_in_mode"
      | "check_in_at"
      | "check_out_at"
      | "approval_status"
      | "day_credit"
      | "late_minutes"
      | "overtime_minutes"
    >
  >;
  leaveRequests: ReadonlyArray<
    Pick<
      LeaveRequestRecord,
      "leave_type" | "duration_type" | "start_date" | "end_date" | "status"
    >
  >;
  holidayDates: readonly string[];
  weeklyOffDays: readonly number[];
  compensation: EmployeeCompensationInput;
  standardWorkdaysMode: StandardWorkdaysMode;
  fixedStandardWorkdays: number;
  manualBonus?: number;
  manualDeduction?: number;
}

export interface ComputedPayrollItem {
  employeeId: string;
  standardWorkdays: number;
  fullDays: number;
  halfDays: number;
  fieldDays: number;
  wfhDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  holidayDays: number;
  absentDays: number;
  lateMinutes: number;
  overtimeMinutes: number;
  baseSalary: number;
  fixedAllowance: number;
  fieldAllowance: number;
  overtimePay: number;
  manualBonus: number;
  manualDeduction: number;
  grossPay: number;
  netPay: number;
  dailyBreakdown: PayrollDailyBreakdown[];
}

export function countStandardWorkdays(params: {
  startDate: string;
  endDate: string;
  weeklyOffDays: readonly number[];
  mode: StandardWorkdaysMode;
  fixedStandardWorkdays: number;
}): number {
  if (params.mode === "fixed_days") {
    return params.fixedStandardWorkdays;
  }
  const days = enumerateDateRange(params.startDate, params.endDate);
  let count = 0;
  for (const day of days) {
    if (!isNonWorkingDate(day, params.weeklyOffDays, new Set())) {
      count += 1;
    }
  }
  return count;
}

export function computeEmployeePayroll(
  input: ComputePayrollInput,
): ComputedPayrollItem {
  const holidaySet = new Set(input.holidayDates);
  const standardWorkdays = countStandardWorkdays({
    startDate: input.periodStart,
    endDate: input.periodEnd,
    weeklyOffDays: input.weeklyOffDays,
    mode: input.standardWorkdaysMode,
    fixedStandardWorkdays: input.fixedStandardWorkdays,
  });

  const attendanceByDate = new Map(
    input.attendanceRecords.map((r) => [r.work_date, r]),
  );

  const approvedLeaves = input.leaveRequests.filter(
    (l) => l.status === "approved" || l.status === "cancel_requested",
  );

  let fullDays = 0;
  let halfDays = 0;
  let fieldDays = 0;
  let wfhDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let holidayDays = 0;
  let absentDays = 0;
  let lateMinutes = 0;
  let overtimeMinutes = 0;

  const dailyBreakdown: PayrollDailyBreakdown[] = [];

  for (const day of enumerateDateRange(input.periodStart, input.periodEnd)) {
    const att = attendanceByDate.get(day);
    const matchingLeave = approvedLeaves.find(
      (l) => day >= l.start_date && day <= l.end_date,
    );
    const isHoliday = holidaySet.has(day);
    const isWeeklyOff = input.weeklyOffDays.includes(
      new Date(`${day}T00:00:00Z`).getUTCDay(),
    );

    if (att && att.approval_status !== "rejected" && att.day_credit > 0) {
      const credit = Number(att.day_credit);
      if (credit >= 1) {
        fullDays += 1;
      } else if (credit >= 0.5) {
        halfDays += 1;
      }

      if (att.check_in_mode === "field") {
        fieldDays += credit;
      } else if (att.check_in_mode === "wfh") {
        wfhDays += credit;
      }

      lateMinutes += att.late_minutes;
      overtimeMinutes += att.overtime_minutes;

      // Nếu nghỉ nửa ngày + đi làm nửa ngày
      let extraLeaveCredit = 0;
      if (matchingLeave && matchingLeave.duration_type !== "full_day") {
        if (matchingLeave.leave_type === "unpaid") {
          unpaidLeaveDays += 0.5;
        } else {
          paidLeaveDays += 0.5;
          extraLeaveCredit = 0.5;
        }
      }

      dailyBreakdown.push({
        date: day,
        classification: credit >= 1 ? "full_day" : "half_day",
        mode: att.check_in_mode,
        checkInAt: att.check_in_at,
        checkOutAt: att.check_out_at,
        lateMinutes: att.late_minutes,
        overtimeMinutes: att.overtime_minutes,
        credit: Math.min(1, credit + extraLeaveCredit),
      });
      continue;
    }

    if (isHoliday && !isWeeklyOff) {
      holidayDays += 1;
      dailyBreakdown.push({
        date: day,
        classification: "holiday",
        lateMinutes: 0,
        overtimeMinutes: 0,
        credit: 1,
      });
      continue;
    }

    if (matchingLeave) {
      const unit = matchingLeave.duration_type === "full_day" ? 1 : 0.5;
      if (matchingLeave.leave_type === "unpaid") {
        unpaidLeaveDays += unit;
        dailyBreakdown.push({
          date: day,
          classification: "unpaid_leave",
          lateMinutes: 0,
          overtimeMinutes: 0,
          credit: 0,
        });
      } else {
        paidLeaveDays += unit;
        dailyBreakdown.push({
          date: day,
          classification: "paid_leave",
          lateMinutes: 0,
          overtimeMinutes: 0,
          credit: unit,
        });
      }
      continue;
    }

    if (isWeeklyOff) {
      dailyBreakdown.push({
        date: day,
        classification: "weekly_off",
        lateMinutes: 0,
        overtimeMinutes: 0,
        credit: 0,
      });
      continue;
    }

    absentDays += 1;
    dailyBreakdown.push({
      date: day,
      classification: "absent",
      lateMinutes: 0,
      overtimeMinutes: 0,
      credit: 0,
    });
  }

  const paidCredits = fullDays + halfDays * 0.5 + paidLeaveDays + holidayDays;
  const proratedBasePay =
    standardWorkdays > 0
      ? Math.round((input.compensation.baseSalary * paidCredits) / standardWorkdays)
      : 0;

  const fieldAllowance = Math.round(
    fieldDays * input.compensation.fieldAllowancePerDay,
  );
  const overtimePay = Math.round(
    (overtimeMinutes / 60) * input.compensation.overtimeHourlyRate,
  );
  const manualBonus = Math.round(input.manualBonus ?? 0);
  const manualDeduction = Math.round(input.manualDeduction ?? 0);

  const grossPay =
    proratedBasePay +
    Math.round(input.compensation.fixedAllowance) +
    fieldAllowance +
    overtimePay +
    manualBonus;
  const netPay = Math.max(0, grossPay - manualDeduction);

  return {
    employeeId: input.employeeId,
    standardWorkdays,
    fullDays,
    halfDays,
    fieldDays,
    wfhDays,
    paidLeaveDays,
    unpaidLeaveDays,
    holidayDays,
    absentDays,
    lateMinutes,
    overtimeMinutes,
    baseSalary: Math.round(input.compensation.baseSalary),
    fixedAllowance: Math.round(input.compensation.fixedAllowance),
    fieldAllowance,
    overtimePay,
    manualBonus,
    manualDeduction,
    grossPay,
    netPay,
    dailyBreakdown,
  };
}
