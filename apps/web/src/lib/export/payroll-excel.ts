import { sanitizeSpreadsheetCell } from "@chamcong/shared";
import ExcelJS from "exceljs";

export interface PayrollExportRow {
  employeeCode: string;
  fullName: string;
  departmentName: string;
  branchName: string;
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
  adjustmentNote: string | null;
}

const HEADERS = [
  "Mã NV",
  "Họ và tên",
  "Phòng ban",
  "Chi nhánh",
  "Công chuẩn",
  "Ngày đủ công",
  "Ngày nửa công",
  "Công hiện trường",
  "Công WFH",
  "Nghỉ phép có lương",
  "Nghỉ không lương",
  "Ngày lễ",
  "Vắng mặt",
  "Đi muộn (phút)",
  "Tăng ca (phút)",
  "Lương cơ bản (VND)",
  "Phụ cấp cố định (VND)",
  "Phụ cấp hiện trường (VND)",
  "Lương tăng ca (VND)",
  "Thưởng/Cộng thêm (VND)",
  "Khấu trừ (VND)",
  "Tổng thu nhập (VND)",
  "Thực lĩnh (VND)",
  "Ghi chú điều chỉnh",
];

function toSafeRowValues(row: PayrollExportRow): (string | number)[] {
  return [
    sanitizeSpreadsheetCell(row.employeeCode),
    sanitizeSpreadsheetCell(row.fullName),
    sanitizeSpreadsheetCell(row.departmentName),
    sanitizeSpreadsheetCell(row.branchName),
    row.standardWorkdays,
    row.fullDays,
    row.halfDays,
    row.fieldDays,
    row.wfhDays,
    row.paidLeaveDays,
    row.unpaidLeaveDays,
    row.holidayDays,
    row.absentDays,
    row.lateMinutes,
    row.overtimeMinutes,
    row.baseSalary,
    row.fixedAllowance,
    row.fieldAllowance,
    row.overtimePay,
    row.manualBonus,
    row.manualDeduction,
    row.grossPay,
    row.netPay,
    sanitizeSpreadsheetCell(row.adjustmentNote),
  ];
}

export async function buildPayrollXlsxBuffer(params: {
  periodCode: string;
  periodTitle: string;
  rows: PayrollExportRow[];
}): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ChamCongVDCD";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Bảng Lương");
  sheet.addRow([
    sanitizeSpreadsheetCell(`BẢNG LƯƠNG: ${params.periodTitle} (${params.periodCode})`),
  ]);
  sheet.addRow([]);
  const headerRow = sheet.addRow(HEADERS);
  headerRow.font = { bold: true };

  for (const row of params.rows) {
    sheet.addRow(toSafeRowValues(row));
  }

  sheet.columns.forEach((column) => {
    column.width = 18;
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(arrayBuffer);
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPayrollCsvBuffer(rows: PayrollExportRow[]): Uint8Array {
  const lines = [
    HEADERS.map(escapeCsvField).join(","),
    ...rows.map((r) => toSafeRowValues(r).map(escapeCsvField).join(",")),
  ];
  // UTF-8 BOM để Excel trên Windows/iOS đọc đúng tiếng Việt có dấu
  const csvText = `\uFEFF${lines.join("\r\n")}`;
  return new TextEncoder().encode(csvText);
}
