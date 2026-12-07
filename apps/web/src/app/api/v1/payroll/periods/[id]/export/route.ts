import type { PayrollDailyBreakdown } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { getCompanySettings } from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { canViewEmployeePayroll, requireAuth, requireBranchAccess } from "@/lib/auth/context";
import {
  buildPayrollCsvBuffer,
  buildPayrollXlsxBuffer,
  type PayrollExportRow,
} from "@/lib/export/payroll-excel";
import {
  buildEmployeePayslipPdfBuffer,
  buildPayrollSummaryPdfBuffer,
} from "@/lib/export/payroll-pdf";
import { ApiError, assertUuid, jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

function sanitizeFilename(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth(request);
    const { id } = await context.params;
    assertUuid(id);
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") || "pdf").toLowerCase();
    const isSelfScope = searchParams.get("scope") === "self";
    const requestedEmployeeId = searchParams.get("employeeId");

    if (!["pdf", "xlsx", "csv"].includes(format)) {
      throw new ApiError(400, "INVALID_FORMAT", "Định dạng hỗ trợ: pdf, xlsx, csv.");
    }

    const admin = createAdminClient();
    const { data: period } = await admin
      .from("payroll_periods")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!period) throw new ApiError(404, "PAYROLL_NOT_FOUND", "Không tìm thấy kỳ lương.");
    if ((isSelfScope || !["superadmin", "admin"].includes(ctx.profile.role)) && period.status === "draft") {
      throw new ApiError(403, "PAYROLL_NOT_PUBLISHED", "Bảng lương chưa được phát hành.");
    }
    if (!isSelfScope && ctx.profile.role === "admin") {
      requireBranchAccess(ctx, period.branch_id);
    }

    const targetEmployeeId =
      isSelfScope || ctx.profile.role === "employee"
        ? ctx.employee?.id ?? null
        : requestedEmployeeId;

    if ((isSelfScope || ctx.profile.role === "employee") && !targetEmployeeId) {
      throw new ApiError(403, "NO_EMPLOYEE_RECORD", "Không có hồ sơ nhân sự.");
    }

    if (
      (isSelfScope || ctx.profile.role === "employee") &&
      requestedEmployeeId &&
      requestedEmployeeId !== ctx.employee?.id
    ) {
      throw new ApiError(403, "FORBIDDEN", "Không được xuất bảng lương của đồng nghiệp.");
    }

    let query = admin
      .from("payroll_items")
      .select(
        "*, employees!inner(id, employee_code, full_name, branches!employees_primary_branch_id_fkey(name), departments!employees_department_id_fkey(name))",
      )
      .eq("payroll_period_id", id);

    if (targetEmployeeId) {
      query = query.eq("employee_id", targetEmployeeId);
    }

    const { data: rawItems, error } = await query;
    if (error) throw new ApiError(500, "EXPORT_QUERY_FAILED", error.message);

    const authorizedItems: Array<Record<string, unknown>> = [];
    for (const item of rawItems ?? []) {
      const ok = await canViewEmployeePayroll(ctx, item.employee_id as string);
      if (ok) authorizedItems.push(item as Record<string, unknown>);
    }

    if (authorizedItems.length === 0) {
      throw new ApiError(404, "NO_PAYROLL_DATA", "Không có dữ liệu bảng lương được phép xuất.");
    }

    const exportRows: PayrollExportRow[] = authorizedItems.map((item) => {
      const emp = item.employees as {
        employee_code: string;
        full_name: string;
        branches?: { name?: string } | null;
        departments?: { name?: string } | null;
      };
      return {
        employeeCode: emp.employee_code,
        fullName: emp.full_name,
        departmentName: emp.departments?.name ?? "",
        branchName: emp.branches?.name ?? "",
        standardWorkdays: Number(item.standard_workdays),
        fullDays: Number(item.full_days),
        halfDays: Number(item.half_days),
        fieldDays: Number(item.field_days),
        wfhDays: Number(item.wfh_days),
        paidLeaveDays: Number(item.paid_leave_days),
        unpaidLeaveDays: Number(item.unpaid_leave_days),
        holidayDays: Number(item.holiday_days),
        absentDays: Number(item.absent_days),
        lateMinutes: Number(item.late_minutes),
        overtimeMinutes: Number(item.overtime_minutes),
        baseSalary: Number(item.base_salary),
        fixedAllowance: Number(item.fixed_allowance),
        fieldAllowance:
          Number(item.field_allowance) + Number(item.hourly_allowance ?? 0),
        overtimePay: Number(item.overtime_pay),
        manualBonus: Number(item.manual_bonus),
        manualDeduction: Number(item.manual_deduction),
        grossPay: Number(item.gross_pay),
        netPay: Number(item.net_pay),
        adjustmentNote: (item.adjustment_note as string | null) ?? null,
      };
    });

    const safePeriod = sanitizeFilename(period.period_code);
    const settings = await getCompanySettings();
    let branchName: string | undefined;
    if (period.branch_id) {
      const { data: branchRow } = await admin
        .from("branches")
        .select("name")
        .eq("id", period.branch_id)
        .maybeSingle();
      branchName = (branchRow?.name as string | undefined) ?? undefined;
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: period.branch_id ?? null,
      action: "PAYROLL_EXPORT",
      entityType: "payroll_periods",
      entityId: id,
      metadata: {
        format,
        exportedRowCount: exportRows.length,
        targetEmployeeId,
      },
    });

    if (format === "pdf") {
      if (targetEmployeeId && authorizedItems.length === 1) {
        const firstItem = authorizedItems[0]!;
        const firstRow = exportRows[0]!;
        const pdfBytes = await buildEmployeePayslipPdfBuffer({
          ...firstRow,
          companyName: settings.company_name,
          periodCode: period.period_code,
          periodTitle: period.title,
          periodStart: period.start_date,
          periodEnd: period.end_date,
          periodStatus: period.status,
          dailyBreakdown: (firstItem.daily_breakdown as PayrollDailyBreakdown[]) ?? [],
        });

        const fileName = `phieu-luong-${safePeriod}-${sanitizeFilename(firstRow.employeeCode)}.pdf`;
        return new NextResponse(Buffer.from(pdfBytes), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${fileName}"`,
            "Cache-Control": "no-store",
          },
        });
      }

      const summaryPdfBytes = await buildPayrollSummaryPdfBuffer({
        companyName: settings.company_name,
        branchName: branchName || exportRows[0]?.branchName,
        periodCode: period.period_code,
        periodTitle: period.title,
        periodStart: period.start_date,
        periodEnd: period.end_date,
        periodStatus: period.status,
        rows: exportRows,
      });

      const fileName = `bang-luong-${safePeriod}.pdf`;
      return new NextResponse(Buffer.from(summaryPdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (format === "xlsx") {
      const xlsxBytes = await buildPayrollXlsxBuffer({
        companyName: settings.company_name,
        branchName: branchName || exportRows[0]?.branchName,
        periodCode: period.period_code,
        periodTitle: period.title,
        periodStart: period.start_date,
        periodEnd: period.end_date,
        periodStatus: period.status,
        rows: exportRows,
      });
      const fileName = `bang-luong-${safePeriod}.xlsx`;
      return new NextResponse(Buffer.from(xlsxBytes), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const csvBytes = buildPayrollCsvBuffer(exportRows);
    const fileName = `bang-luong-${safePeriod}.csv`;
    return new NextResponse(Buffer.from(csvBytes), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
