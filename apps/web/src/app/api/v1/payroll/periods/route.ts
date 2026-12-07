import { computeEmployeePayroll, payrollPeriodCreateSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { getCompanySettings } from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole, resolveBranchScopeForWrite } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();
    const isSelfScope = new URL(request.url).searchParams.get("scope") === "self";

    let query = admin
      .from("payroll_periods")
      .select("*, branches(id, code, name)")
      .order("start_date", { ascending: false })
      .limit(36);

    if (isSelfScope) {
      if (!ctx.employee) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.in("status", ["approved", "paid_locked"]);
      query = query.or(`branch_id.is.null,branch_id.eq.${ctx.employee.primary_branch_id}`);
    } else if (ctx.profile.role === "admin") {
      if (ctx.adminBranchIds.length === 0) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.in("branch_id", ctx.adminBranchIds);
    } else if (ctx.profile.role !== "superadmin") {
      if (!ctx.employee) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.in("status", ["approved", "paid_locked"]);
      query = query.or(`branch_id.is.null,branch_id.eq.${ctx.employee.primary_branch_id}`);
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
    requireRole(ctx, ["superadmin", "admin"]);
    const body = await parseJsonBody(request, payrollPeriodCreateSchema);
    const scopedBranchId = resolveBranchScopeForWrite(ctx, body.branchId);
    const admin = createAdminClient();
    const settings = await getCompanySettings();

    if (body.endDate < body.startDate) {
      throw new ApiError(400, "INVALID_DATE_RANGE", "Ngày kết thúc phải >= ngày bắt đầu.");
    }

    const periodCode = body.periodCode.trim();
    let existingQuery = admin
      .from("payroll_periods")
      .select("*")
      .eq("period_code", periodCode);

    existingQuery = scopedBranchId
      ? existingQuery.eq("branch_id", scopedBranchId)
      : existingQuery.is("branch_id", null);

    const { data: existingPeriod } = await existingQuery.maybeSingle();

    if (existingPeriod) {
      if (existingPeriod.status !== "draft") {
        throw new ApiError(
          409,
          "PAYROLL_PERIOD_EXISTS",
          `Mã kỳ lương "${periodCode}" đã tồn tại (${existingPeriod.status}). Vui lòng chọn mã kỳ khác.`,
        );
      }
      if (!body.recalculate) {
        throw new ApiError(
          409,
          "PAYROLL_DRAFT_EXISTS",
          `Kỳ lương "${periodCode}" đang ở Bản nháp. Hãy bấm "Tính lại công" ở kỳ bên dưới hoặc xóa nháp trước khi tạo lại.`,
        );
      }
    }

    let period = existingPeriod;
    const existingAdjustments = new Map<
      string,
      { manualBonus: number; manualDeduction: number; adjustmentNote: string | null }
    >();

    if (existingPeriod && body.recalculate) {
      const { data: prevItems } = await admin
        .from("payroll_items")
        .select("employee_id, manual_bonus, manual_deduction, adjustment_note")
        .eq("payroll_period_id", existingPeriod.id);

      for (const row of prevItems ?? []) {
        existingAdjustments.set(row.employee_id as string, {
          manualBonus: Number(row.manual_bonus ?? 0),
          manualDeduction: Number(row.manual_deduction ?? 0),
          adjustmentNote: (row.adjustment_note as string | null) ?? null,
        });
      }

      const { data: updatedPeriod, error: updErr } = await admin
        .from("payroll_periods")
        .update({
          title: body.title,
          start_date: body.startDate,
          end_date: body.endDate,
        })
        .eq("id", existingPeriod.id)
        .select("*")
        .single();

      if (updErr || !updatedPeriod) {
        throw new ApiError(500, "PAYROLL_RECALC_FAILED", updErr?.message || "Lỗi cập nhật kỳ.");
      }
      period = updatedPeriod;
      await admin
        .from("payroll_items")
        .delete()
        .eq("payroll_period_id", existingPeriod.id);
    } else {
      const { data: insertedPeriod, error: periodErr } = await admin
        .from("payroll_periods")
        .insert({
          branch_id: scopedBranchId,
          period_code: periodCode,
          title: body.title,
          start_date: body.startDate,
          end_date: body.endDate,
          status: "draft",
          created_by: ctx.userId,
        })
        .select("*")
        .single();

      if (periodErr || !insertedPeriod) {
        throw new ApiError(
          409,
          "PAYROLL_CREATE_FAILED",
          `Mã kỳ lương "${periodCode}" đã tồn tại.`,
        );
      }
      period = insertedPeriod;
    }

    let empQuery = admin
      .from("employees")
      .select("id, primary_branch_id")
      .eq("employment_status", "active");
    if (scopedBranchId) {
      empQuery = empQuery.eq("primary_branch_id", scopedBranchId);
    }

    let holidayQuery = admin
      .from("holidays")
      .select("holiday_date")
      .gte("holiday_date", body.startDate)
      .lte("holiday_date", body.endDate);
    holidayQuery = scopedBranchId
      ? holidayQuery.or(`branch_id.is.null,branch_id.eq.${scopedBranchId}`)
      : holidayQuery.is("branch_id", null);

    const [{ data: employees }, { data: compensations }, { data: branches }, { data: attendanceRows }, { data: leaveRows }, { data: overtimeRows }, { data: holidayRows }] =
      await Promise.all([
        empQuery,
        admin.from("employee_compensation").select("*"),
        admin
          .from("branches")
          .select(
            "id, default_field_allowance_per_day, default_overtime_hourly_rate, full_day_hours_threshold, payroll_calculation_mode, enable_daily_allowance, enable_hourly_allowance, default_hourly_rate, auto_full_day_on_working_day",
          ),
        admin
          .from("attendance_records")
          .select(
            "employee_id, work_date, check_in_mode, check_in_at, check_out_at, approval_status, day_credit, late_minutes, overtime_minutes, actual_work_minutes",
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
          .from("overtime_requests")
          .select("employee_id, work_date, requested_hours, approved_hours, status")
          .eq("status", "approved")
          .gte("work_date", body.startDate)
          .lte("work_date", body.endDate),
        holidayQuery,
      ]);

    const compByEmp = new Map(
      (compensations ?? []).map((c) => [c.employee_id as string, c]),
    );
    const branchById = new Map(
      (branches ?? []).map((b) => [b.id as string, b]),
    );
    const holidayDates = (holidayRows ?? []).map((h) => h.holiday_date as string);

    const itemsToInsert = (employees ?? []).map((emp) => {
      const empId = emp.id as string;
      const comp = compByEmp.get(empId);
      const empBranch = branchById.get(emp.primary_branch_id as string);
      const prevAdj = existingAdjustments.get(empId);
      const empAttendance = (attendanceRows ?? []).filter(
        (a) => a.employee_id === empId,
      );
      const empLeaves = (leaveRows ?? []).filter((l) => l.employee_id === empId);
      const empOvertimes = (overtimeRows ?? []).filter(
        (o) => o.employee_id === empId,
      );

      const compFieldRate = Number(comp?.field_allowance_per_day ?? 0);
      const compOtRate = Number(comp?.overtime_hourly_rate ?? 0);
      const branchFieldRate = Number(empBranch?.default_field_allowance_per_day ?? 0);
      const branchOtRate = Number(empBranch?.default_overtime_hourly_rate ?? 0);
      const calcMode =
        (empBranch?.payroll_calculation_mode as "daily" | "hourly" | undefined) ??
        "daily";

      const computed = computeEmployeePayroll({
        employeeId: empId,
        periodStart: body.startDate,
        periodEnd: body.endDate,
        attendanceRecords: empAttendance,
        leaveRequests: empLeaves,
        overtimeRequests: empOvertimes,
        holidayDates,
        weeklyOffDays: settings.weekly_off_days,
        compensation: {
          baseSalary: Number(comp?.base_salary ?? 0),
          fixedAllowance: Number(comp?.fixed_allowance ?? 0),
          fieldAllowancePerDay: compFieldRate > 0 ? compFieldRate : branchFieldRate,
          overtimeHourlyRate: compOtRate > 0 ? compOtRate : branchOtRate,
        },
        payrollCalculationMode: calcMode,
        enableDailyAllowance: empBranch?.enable_daily_allowance ?? false,
        enableHourlyAllowance: empBranch?.enable_hourly_allowance ?? true,
        hourlyRate: Number(empBranch?.default_hourly_rate ?? 0),
        standardHoursPerDay: Number(settings.default_work_hours_per_day ?? 8),
        otHoursPerDay: Number(
          empBranch?.full_day_hours_threshold ?? settings.default_work_hours_per_day ?? 8,
        ),
        autoFullDayOnWorkingDay: empBranch?.auto_full_day_on_working_day ?? true,
        standardWorkdaysMode: settings.standard_workdays_mode,
        fixedStandardWorkdays: Number(settings.fixed_standard_workdays),
        manualBonus: prevAdj?.manualBonus ?? 0,
        manualDeduction: prevAdj?.manualDeduction ?? 0,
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
        actual_work_minutes: computed.actualWorkMinutes,
        overtime_minutes: computed.overtimeMinutes,
        base_salary: computed.baseSalary,
        fixed_allowance: computed.fixedAllowance,
        field_allowance: computed.fieldAllowance,
        hourly_allowance: computed.hourlyAllowance,
        overtime_pay: computed.overtimePay,
        manual_bonus: computed.manualBonus,
        manual_deduction: computed.manualDeduction,
        adjustment_note: prevAdj?.adjustmentNote ?? null,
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
      branchId: scopedBranchId,
      action: body.recalculate
        ? "PAYROLL_PERIOD_RECALCULATE"
        : "PAYROLL_PERIOD_GENERATE",
      entityType: "payroll_periods",
      entityId: period.id,
      afterData: {
        periodCode,
        totalEmployees: itemsToInsert.length,
        totalNetPay,
      },
    });

    return NextResponse.json(
      { ok: true, period: finalPeriod ?? period, itemCount: itemsToInsert.length },
      { status: body.recalculate ? 200 : 201 },
    );
  } catch (err) {
    return jsonError(err);
  }
}
