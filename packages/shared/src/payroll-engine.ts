import type { PayrollCalculationMode } from "./constants";
import { enumerateDateRange, isNonWorkingDate } from "./leave-engine";
import type {
  AttendanceRecord,
  LeaveRequestRecord,
  OvertimeRequestRecord,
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
    > & { actual_work_minutes?: number | null }
  >;
  leaveRequests: ReadonlyArray<
    Pick<
      LeaveRequestRecord,
      "leave_type" | "duration_type" | "start_date" | "end_date" | "status"
    >
  >;
  overtimeRequests?: ReadonlyArray<
    Pick<
      OvertimeRequestRecord,
      "work_date" | "requested_hours" | "approved_hours" | "status"
    >
  >;
  holidayDates: readonly string[];
  weeklyOffDays: readonly number[];
  compensation: EmployeeCompensationInput;
  payrollCalculationMode?: PayrollCalculationMode;
  enableDailyAllowance?: boolean;
  enableHourlyAllowance?: boolean;
  hourlyRate?: number;
  standardHoursPerDay?: number;
  otHoursPerDay?: number;
  autoFullDayOnWorkingDay?: boolean;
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
  actualWorkMinutes: number;
  overtimeMinutes: number;
  baseSalary: number;
  fixedAllowance: number;
  fieldAllowance: number;
  hourlyAllowance: number;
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

  // Chỉ tính OT từ các phiếu đăng ký tăng ca ĐÃ ĐƯỢC HR/Admin DUYỆT
  const approvedOtMinutesByDate = new Map<string, number>();
  for (const ot of input.overtimeRequests ?? []) {
    if (ot.status !== "approved") continue;
    if (ot.work_date < input.periodStart || ot.work_date > input.periodEnd) continue;
    const mins = Math.round(Number(ot.approved_hours ?? ot.requested_hours) * 60);
    if (mins > 0) {
      approvedOtMinutesByDate.set(
        ot.work_date,
        (approvedOtMinutesByDate.get(ot.work_date) ?? 0) + mins,
      );
    }
  }

  let fullDays = 0;
  let halfDays = 0;
  let fieldDays = 0;
  let wfhDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let holidayDays = 0;
  let absentDays = 0;
  let lateMinutes = 0;
  let actualWorkMinutes = 0;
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
    const dayApprovedOtMinutes = approvedOtMinutesByDate.get(day) ?? 0;

    const effectiveCredit =
      att && att.approval_status !== "rejected"
        ? Number(att.day_credit) > 0
          ? Number(att.day_credit)
          : input.autoFullDayOnWorkingDay &&
              (input.payrollCalculationMode ?? "daily") === "daily" &&
              !isHoliday &&
              !isWeeklyOff
            ? 1
            : 0
        : 0;

    if (att && att.approval_status !== "rejected" && effectiveCredit > 0) {
      const credit = effectiveCredit;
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

      const dayWorkMinutes =
        att.actual_work_minutes !== null && att.actual_work_minutes !== undefined
          ? Math.max(0, Number(att.actual_work_minutes))
          : att.check_out_at
            ? Math.max(
                0,
                Math.floor(
                  (Date.parse(att.check_out_at) - Date.parse(att.check_in_at)) / 60_000,
                ),
              )
            : 0;
      actualWorkMinutes += dayWorkMinutes;
      lateMinutes += att.late_minutes;
      overtimeMinutes += dayApprovedOtMinutes;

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
        overtimeMinutes: dayApprovedOtMinutes,
        credit: Math.min(1, credit + extraLeaveCredit),
      });
      continue;
    }

    // Trường hợp nhân viên có phiếu OT được duyệt vào ngày nghỉ/ngày lễ dù không chấm ca thường
    if (dayApprovedOtMinutes > 0) {
      overtimeMinutes += dayApprovedOtMinutes;
    }

    if (isHoliday && !isWeeklyOff) {
      holidayDays += 1;
      dailyBreakdown.push({
        date: day,
        classification: "holiday",
        lateMinutes: 0,
        overtimeMinutes: dayApprovedOtMinutes,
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
          overtimeMinutes: dayApprovedOtMinutes,
          credit: 0,
        });
      } else {
        paidLeaveDays += unit;
        dailyBreakdown.push({
          date: day,
          classification: "paid_leave",
          lateMinutes: 0,
          overtimeMinutes: dayApprovedOtMinutes,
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
        overtimeMinutes: dayApprovedOtMinutes,
        credit: 0,
      });
      continue;
    }

    absentDays += 1;
    dailyBreakdown.push({
      date: day,
      classification: "absent",
      lateMinutes: 0,
      overtimeMinutes: dayApprovedOtMinutes,
      credit: 0,
    });
  }

  const calcMode = input.payrollCalculationMode ?? "daily";
  // Bật OT theo giờ mặc định nếu caller chưa truyền cờ (giữ tương thích ngược cho unit test)
  const hasExplicitOtFlags =
    input.enableHourlyAllowance !== undefined || input.enableDailyAllowance !== undefined;
  const enableHourlyOt = hasExplicitOtFlags
    ? (input.enableHourlyAllowance ?? false)
    : true;
  const enableDailyOt = hasExplicitOtFlags
    ? (input.enableDailyAllowance ?? false)
    : false;
  const standardHoursPerDay = Math.max(0.5, input.standardHoursPerDay ?? 8);
  const otHoursPerDay = Math.max(0.5, input.otHoursPerDay ?? standardHoursPerDay);
  const branchHourlyRate = Math.max(0, input.hourlyRate ?? 0);

  const paidCredits = fullDays + halfDays * 0.5 + paidLeaveDays + holidayDays;
  const actualHours = actualWorkMinutes / 60;

  // Khối 1: Lương chính (Tính theo ngày công hoặc Hoàn toàn theo giờ)
  let proratedBasePay = 0;
  if (calcMode === "hourly") {
    const totalPaidHours =
      actualHours + (paidLeaveDays + holidayDays) * standardHoursPerDay;
    const effectiveHourlyRate =
      branchHourlyRate > 0
        ? branchHourlyRate
        : standardWorkdays > 0
          ? input.compensation.baseSalary / (standardWorkdays * standardHoursPerDay)
          : 0;
    proratedBasePay = Math.round(totalPaidHours * effectiveHourlyRate);
  } else {
    proratedBasePay =
      standardWorkdays > 0
        ? Math.round((input.compensation.baseSalary * paidCredits) / standardWorkdays)
        : 0;
  }

  // Khối 3: Phụ cấp hiện trường (tính theo số tiền/ngày khi được cấu hình > 0)
  const fieldAllowance = Math.round(
    fieldDays * Math.max(0, input.compensation.fieldAllowancePerDay),
  );
  const hourlyAllowance = 0;

  // Khối 2: Phụ cấp Tăng ca (OT) - chỉ tính từ phiếu OT đã được HR/Admin duyệt
  const approvedOtHours = overtimeMinutes / 60;
  let overtimePay = 0;
  if (approvedOtHours > 0) {
    if (enableHourlyOt) {
      overtimePay = Math.round(approvedOtHours * input.compensation.overtimeHourlyRate);
    } else if (enableDailyOt) {
      const otDayUnitRate =
        standardWorkdays > 0 && input.compensation.baseSalary > 0
          ? input.compensation.baseSalary / standardWorkdays
          : branchHourlyRate > 0
            ? otHoursPerDay * branchHourlyRate
            : 0;
      overtimePay = Math.round((approvedOtHours / otHoursPerDay) * otDayUnitRate);
    }
  }
  const manualBonus = Math.round(input.manualBonus ?? 0);
  const manualDeduction = Math.round(input.manualDeduction ?? 0);

  const grossPay =
    proratedBasePay +
    Math.round(input.compensation.fixedAllowance) +
    fieldAllowance +
    hourlyAllowance +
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
    actualWorkMinutes,
    overtimeMinutes,
    baseSalary: Math.round(input.compensation.baseSalary),
    fixedAllowance: Math.round(input.compensation.fixedAllowance),
    fieldAllowance,
    hourlyAllowance,
    overtimePay,
    manualBonus,
    manualDeduction,
    grossPay,
    netPay,
    dailyBreakdown,
  };
}
