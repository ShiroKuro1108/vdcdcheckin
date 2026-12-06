import { describe, expect, it } from "vitest";
import {
  calculateDeductedLeaveDays,
  computeEmployeePayroll,
  computeSandwichSpans,
  detectTravelSpeedAnomaly,
  evaluateCheckIn,
  evaluateCheckOut,
} from "../index";

const OFFICE_SHIFT = {
  start_time: "08:00:00",
  end_time: "17:30:00",
  is_overnight: false,
  late_grace_minutes: 10,
  early_leave_grace_minutes: 5,
  half_day_hours_threshold: 4,
  full_day_hours_threshold: 7.5,
};

describe("Attendance, Leave & Payroll Engines", () => {
  it("evaluates check-in on-time within grace period and late after grace period", () => {
    // 08:08 +07:00 = 01:08 UTC -> within 10 min grace
    const onTime = evaluateCheckIn({
      checkInAt: new Date("2026-05-04T01:08:00.000Z"),
      shift: OFFICE_SHIFT,
    });
    expect(onTime.workDate).toBe("2026-05-04");
    expect(onTime.lateMinutes).toBe(0);
    expect(onTime.dayStatus).toBe("working");

    // 08:25 +07:00 = 01:25 UTC -> 15 min past 08:10 deadline
    const late = evaluateCheckIn({
      checkInAt: new Date("2026-05-04T01:25:00.000Z"),
      shift: OFFICE_SHIFT,
    });
    expect(late.lateMinutes).toBe(15);
    expect(late.dayStatus).toBe("late");
  });

  it("evaluates check-out with OT offset and day credits", () => {
    // In 08:25 (+15m late), Out 18:00 (+30m OT) -> offset reduces late to 0, OT to 15
    const result = evaluateCheckOut({
      checkInAt: new Date("2026-05-04T01:25:00.000Z"),
      checkOutAt: new Date("2026-05-04T11:00:00.000Z"),
      shift: OFFICE_SHIFT,
      existingLateMinutes: 15,
      allowSameDayOtOffset: true,
    });
    expect(result.lateMinutes).toBe(0);
    expect(result.overtimeMinutes).toBe(15);
    expect(result.dayCredit).toBe(1);
    expect(result.dayStatus).toBe("full_day");

    // Half-day check: 4.5 hours
    const half = evaluateCheckOut({
      checkInAt: new Date("2026-05-04T01:00:00.000Z"),
      checkOutAt: new Date("2026-05-04T05:30:00.000Z"),
      shift: OFFICE_SHIFT,
      existingLateMinutes: 0,
    });
    expect(half.dayCredit).toBe(0.5);
    expect(half.dayStatus).toBe("half_day");
  });

  it("detects impossible travel speed for GPS spoofing", () => {
    const anomaly = detectTravelSpeedAnomaly({
      previousLatitude: 10.7769,
      previousLongitude: 106.7009,
      previousAt: new Date("2026-05-04T01:00:00.000Z"),
      currentLatitude: 21.0285,
      currentLongitude: 105.8048,
      currentAt: new Date("2026-05-04T01:05:00.000Z"), // HCM -> Hanoi in 5 minutes
    });
    expect(anomaly.isAnomalous).toBe(true);
    expect(anomaly.speedMps).toBeGreaterThan(50);
  });

  it("calculates leave days excluding Sundays and holidays, and detects Sandwich spans", () => {
    // 2026-05-01 is Friday (holiday), 2026-05-02 is Sat, 2026-05-03 is Sun, 2026-05-04 is Mon
    const deducted = calculateDeductedLeaveDays({
      startDate: "2026-04-30", // Thu (holiday)
      endDate: "2026-05-04",   // Mon
      durationType: "full_day",
      weeklyOffDays: [0],
      holidayDates: ["2026-04-30", "2026-05-01"],
    });
    // Sat 2026-05-02 + Mon 2026-05-04 = 2 working days
    expect(deducted).toBe(2);

    // Employee has approved leave on Saturday 2026-05-09, submits Monday 2026-05-11 -> Sunday 2026-05-10 sandwiched
    const spans = computeSandwichSpans({
      startDate: "2026-05-11",
      endDate: "2026-05-11",
      adjacentApprovedRanges: [{ startDate: "2026-05-09", endDate: "2026-05-09" }],
      weeklyOffDays: [0],
      holidayDates: [],
      enableSandwichRule: true,
    });
    expect(spans).toEqual([
      { startDate: "2026-05-10", endDate: "2026-05-10", deductedDays: 1 },
    ]);
  });

  it("computes monthly employee payroll accurately in VND", () => {
    const payroll = computeEmployeePayroll({
      employeeId: "emp-1",
      periodStart: "2026-05-01",
      periodEnd: "2026-05-05", // Fri(Holiday), Sat, Sun(Off), Mon, Tue -> 4 standard workdays
      attendanceRecords: [
        {
          work_date: "2026-05-02",
          check_in_mode: "field",
          check_in_at: "2026-05-02T01:00:00Z",
          check_out_at: "2026-05-02T10:30:00Z",
          approval_status: "approved",
          day_credit: 1,
          late_minutes: 0,
          overtime_minutes: 60,
        },
        {
          work_date: "2026-05-04",
          check_in_mode: "branch",
          check_in_at: "2026-05-04T01:00:00Z",
          check_out_at: "2026-05-04T10:30:00Z",
          approval_status: "auto_approved",
          day_credit: 1,
          late_minutes: 0,
          overtime_minutes: 0,
        },
      ],
      leaveRequests: [
        {
          leave_type: "annual",
          duration_type: "full_day",
          start_date: "2026-05-05",
          end_date: "2026-05-05",
          status: "approved",
        },
      ],
      overtimeRequests: [
        {
          work_date: "2026-05-02",
          requested_hours: 1,
          approved_hours: 1,
          status: "approved",
        },
        {
          work_date: "2026-05-04",
          requested_hours: 2,
          approved_hours: null,
          status: "pending", // Chưa duyệt -> không được tính vào bảng lương
        },
      ],
      holidayDates: ["2026-05-01"],
      weeklyOffDays: [0],
      compensation: {
        baseSalary: 12_000_000,
        fixedAllowance: 1_000_000,
        fieldAllowancePerDay: 100_000,
        overtimeHourlyRate: 150_000,
      },
      standardWorkdaysMode: "calendar_weekdays",
      fixedStandardWorkdays: 22,
      manualBonus: 200_000,
      manualDeduction: 50_000,
    });

    expect(payroll.standardWorkdays).toBe(4);
    expect(payroll.fullDays).toBe(2);
    expect(payroll.fieldDays).toBe(1);
    expect(payroll.holidayDays).toBe(1);
    expect(payroll.paidLeaveDays).toBe(1);
    expect(payroll.overtimeMinutes).toBe(60);
    expect(payroll.fieldAllowance).toBe(100_000);
    // 4 paid credits / 4 standard = 12,000,000 + 1,000,000 + 100,000 + 150,000 + 200,000 - 50,000 = 13,400,000
    expect(payroll.netPay).toBe(13_400_000);
  });

  it("never credits OT when forgetting check-out and grants 1 credit on working days", () => {
    const autoClosed = evaluateCheckOut({
      checkInAt: new Date("2026-05-04T01:00:00.000Z"), // 08:00
      checkOutAt: new Date("2026-05-04T16:30:00.000Z"), // 23:30 cron auto-checkout
      shift: OFFICE_SHIFT,
      existingLateMinutes: 0,
      isAutoCheckout: true,
      autoFullDayOnWorkingDay: true,
      isWorkingDay: true,
    });
    expect(autoClosed.overtimeMinutes).toBe(0);
    expect(autoClosed.dayCredit).toBe(1);
    expect(autoClosed.dayStatus).toBe("full_day");

    // Even short working-day session grants 1 full day when autoFullDayOnWorkingDay is true
    const shortWorkingDay = evaluateCheckOut({
      checkInAt: new Date("2026-05-04T01:00:00.000Z"),
      checkOutAt: new Date("2026-05-04T04:00:00.000Z"),
      shift: OFFICE_SHIFT,
      autoFullDayOnWorkingDay: true,
      isWorkingDay: true,
    });
    expect(shortWorkingDay.dayCredit).toBe(1);
  });

  it("supports hourly base pay + hourly OT vs daily-converted OT modes", () => {
    const hourlyPayroll = computeEmployeePayroll({
      employeeId: "emp-hourly",
      periodStart: "2026-05-02",
      periodEnd: "2026-05-02",
      attendanceRecords: [
        {
          work_date: "2026-05-02",
          check_in_mode: "field",
          check_in_at: "2026-05-02T01:00:00Z",
          check_out_at: "2026-05-02T09:00:00Z", // 8 hours
          approval_status: "auto_approved",
          day_credit: 1,
          late_minutes: 0,
          overtime_minutes: 120, // Raw unapproved OT must be ignored
          actual_work_minutes: 480,
        },
      ],
      leaveRequests: [],
      overtimeRequests: [
        {
          work_date: "2026-05-02",
          requested_hours: 2,
          approved_hours: 1.5,
          status: "approved",
        },
      ],
      holidayDates: [],
      weeklyOffDays: [0],
      payrollCalculationMode: "hourly",
      enableDailyAllowance: false,
      enableHourlyAllowance: true, // OT tính theo giờ
      hourlyRate: 50_000,
      standardHoursPerDay: 8,
      compensation: {
        baseSalary: 0,
        fixedAllowance: 0,
        fieldAllowancePerDay: 0,
        overtimeHourlyRate: 75_000,
      },
      standardWorkdaysMode: "calendar_weekdays",
      fixedStandardWorkdays: 22,
    });

    expect(hourlyPayroll.fieldAllowance).toBe(0);
    expect(hourlyPayroll.overtimeMinutes).toBe(90);
    expect(hourlyPayroll.overtimePay).toBe(112_500);
    // 8h * 50,000 = 400,000 + OT 112,500 = 512,500
    expect(hourlyPayroll.netPay).toBe(512_500);

    // OT quy đổi sang ngày công (đủ 8h OT = +1 ngày lương 500,000 -> 4h OT = 250,000)
    const dailyConvertedOt = computeEmployeePayroll({
      employeeId: "emp-daily-ot",
      periodStart: "2026-05-02",
      periodEnd: "2026-05-02",
      attendanceRecords: [
        {
          work_date: "2026-05-02",
          check_in_mode: "branch",
          check_in_at: "2026-05-02T01:00:00Z",
          check_out_at: "2026-05-02T09:00:00Z",
          approval_status: "auto_approved",
          day_credit: 1,
          late_minutes: 0,
          overtime_minutes: 0,
        },
      ],
      leaveRequests: [],
      overtimeRequests: [
        {
          work_date: "2026-05-02",
          requested_hours: 4,
          approved_hours: 4,
          status: "approved",
        },
      ],
      holidayDates: [],
      weeklyOffDays: [0],
      payrollCalculationMode: "daily",
      enableDailyAllowance: true,
      enableHourlyAllowance: false,
      otHoursPerDay: 8,
      compensation: {
        baseSalary: 500_000, // 1 standard workday in range => 500,000/day
        fixedAllowance: 0,
        fieldAllowancePerDay: 0,
        overtimeHourlyRate: 0,
      },
      standardWorkdaysMode: "calendar_weekdays",
      fixedStandardWorkdays: 22,
    });

    expect(dailyConvertedOt.overtimeMinutes).toBe(240);
    expect(dailyConvertedOt.overtimePay).toBe(250_000);
    expect(dailyConvertedOt.netPay).toBe(750_000);
  });
});
