import { computeEmployeePayroll, payrollPeriodCreateSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { getCompanySettings } from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();

    let query = admin
      .from("payroll_periods")
      .select("*")
      .order("start_date", { ascending: false })
      .limit(36);

    if (ctx.profile.role !== "admin") {
      query = query.in("status", ["approved", "paid_locked"]);
    }

    const { data, error } = await query;
    if (error) throw new ApiError(500, "PAYROLL_QUERY_FAILED", error.message);

    return NextResponse.json({ ok: true, items: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const body = await parseJsonBody(request, payrollPeriodCreateSchema);
    const admin = createAdminClient();
    const settings = await getCompanySettings();

    if (body.endDate < body.startDate) {
      throw new ApiError(400, "INVALID_DATE_RANGE", "Ngày kết thúc phải >= ngày bắt đầu.");
    }

    const { data: period, error: periodErr } = await admin
      .from("payroll_periods")
      .insert({
        period_code: body.periodCode,
        title: body.title,
        start_date: body.startDate,
        end_date: body.endDate,
        status: "draft",
        created_by: ctx.userId,
      })
      .select("*")
      .single();

    if (periodErr || !period) {
      throw new ApiError(409, "PAYROLL_CREATE_FAILED", periodErr?.message || "Mã kỳ lương đã tồn tại.");
    }

    const [{ data: employees }, { data: compensations }, { data: attendanceRows }, { data: leaveRows }, { data: holidayRows }] =
      await Promise.all([
        admin
          .from("employees")
          .select("id")
          .eq("employment_status", "active"),
        admin.from("employee_compensation").select("*"),
        admin
          .from("attendance_records")
          .select(
            "employee_id, work_date, check_in_mode, check_in_at, check_out_at, approval_status, day_credit, late_minutes, overtime_minutes",
          )
          .gte("work_date", body.startDate)
          .lte("work_date", body.endDate),
        admin
          .from("leave_requests")
          .select("employee_id, leave_type, duration_type, start_date, end_date, status")
          .in("status", ["approved", "cancel_requested"])
          .lte("start_date", body.endDate)
          .gte("end_date", body.startDate),
        admin
          .from("holidays")
          .select("holiday_date")
          .gte("holiday_date", body.startDate)
          .lte("holiday_date", body.endDate),
      ]);

    const compByEmp = new Map(
      (compensations ?? []).map((c) => [c.employee_id as string, c]),
    );
    const holidayDates = (holidayRows ?? []).map((h) => h.holiday_date as string);

    const itemsToInsert = (employees ?? []).map((emp) => {
      const comp = compByEmp.get(emp.id as string);
      const empAttendance = (attendanceRows ?? []).filter(
        (a) => a.employee_id === emp.id,
      );
      const empLeaves = (leaveRows ?? []).filter((l) => l.employee_id === emp.id);

      const computed = computeEmployeePayroll({
        employeeId: emp.id as string,
        periodStart: body.startDate,
        periodEnd: body.endDate,
        attendanceRecords: empAttendance,
        leaveRequests: empLeaves,
        holidayDates,
        weeklyOffDays: settings.weekly_off_days,
        compensation: {
          baseSalary: Number(comp?.base_salary ?? 0),
          fixedAllowance: Number(comp?.fixed_allowance ?? 0),
          fieldAllowancePerDay: Number(comp?.field_allowance_per_day ?? 0),
          overtimeHourlyRate: Number(comp?.overtime_hourly_rate ?? 0),
        },
        standardWorkdaysMode: settings.standard_workdays_mode,
        fixedStandardWorkdays: Number(settings.fixed_standard_workdays),
      });

      return {
        payroll_period_id: period.id,
        employee_id: computed.employeeId,
        standard_workdays: computed.standardWorkdays,
        full_days: computed.fullDays,
        half_days: computed.halfDays,
        field_days: computed.fieldDays,
        wfh_days: computed.wfhDays,
        paid_leave_days: computed.paidLeaveDays,
        unpaid_leave_days: computed.unpaidLeaveDays,
        holiday_days: computed.holidayDays,
        absent_days: computed.absentDays,
        late_minutes: computed.lateMinutes,
        overtime_minutes: computed.overtimeMinutes,
        base_salary: computed.baseSalary,
        fixed_allowance: computed.fixedAllowance,
        field_allowance: computed.fieldAllowance,
        overtime_pay: computed.overtimePay,
        manual_bonus: computed.manualBonus,
        manual_deduction: computed.manualDeduction,
        gross_pay: computed.grossPay,
        net_pay: computed.netPay,
        daily_breakdown: computed.dailyBreakdown,
      };
    });

    if (itemsToInsert.length > 0) {
      await admin.from("payroll_items").insert(itemsToInsert);
    }

    const totalNetPay = itemsToInsert.reduce((acc, item) => acc + item.net_pay, 0);
    const { data: finalPeriod } = await admin
      .from("payroll_periods")
      .update({
        total_employees: itemsToInsert.length,
        total_net_pay: totalNetPay,
      })
      .eq("id", period.id)
      .select("*")
      .single();

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "PAYROLL_PERIOD_GENERATE",
      entityType: "payroll_periods",
      entityId: period.id,
      afterData: {
        periodCode: body.periodCode,
        totalEmployees: itemsToInsert.length,
        totalNetPay,
      },
    });

    return NextResponse.json(
      { ok: true, period: finalPeriod ?? period, itemCount: itemsToInsert.length },
      { status: 201 },
    );
  } catch (err) {
    return jsonError(err);
  }
}
