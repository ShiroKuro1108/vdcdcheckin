import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { readVietnameseCurrency } from "../formatters";
import {
  buildPayrollCsvBuffer,
  buildPayrollXlsxBuffer,
  type PayrollExportRow,
} from "../payroll-excel";
import {
  buildEmployeePayslipPdfBuffer,
  buildPayrollSummaryPdfBuffer,
} from "../payroll-pdf";

const SAMPLE_ROW: PayrollExportRow = {
  employeeCode: "NV001",
  fullName: "Nguyễn Văn An",
  departmentName: "Kỹ thuật & Hiện trường",
  branchName: "Trụ sở chính TP.HCM",
  standardWorkdays: 22,
  fullDays: 20,
  halfDays: 1,
  fieldDays: 5,
  wfhDays: 2,
  paidLeaveDays: 1,
  unpaidLeaveDays: 0,
  holidayDays: 0,
  absentDays: 0,
  lateMinutes: 15,
  overtimeMinutes: 120,
  baseSalary: 15_000_000,
  fixedAllowance: 1_500_000,
  fieldAllowance: 500_000,
  overtimePay: 300_000,
  manualBonus: 200_000,
  manualDeduction: 100_000,
  grossPay: 17_500_000,
  netPay: 17_400_000,
  adjustmentNote: "=SUM(A1:A2) Thưởng hoàn thành dự án",
};

describe("Payroll Export Services (PDF / XLSX / CSV)", () => {
  it("generates valid Vietnamese Unicode PDF payslip buffer", async () => {
    const pdfBytes = await buildEmployeePayslipPdfBuffer({
      ...SAMPLE_ROW,
      companyName: "Công ty Demo Chấm Công Việt Nam",
      periodCode: "2026-12",
      periodTitle: "Tháng 12/2026",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      dailyBreakdown: [
        {
          date: "2026-12-01",
          classification: "full_day",
          mode: "field",
          lateMinutes: 0,
          overtimeMinutes: 60,
          credit: 1,
        },
      ],
    });

    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(header).toBe("%PDF-");
  });

  it("generates administrative PDF summary report across multiple employees", async () => {
    const pdfBytes = await buildPayrollSummaryPdfBuffer({
      companyName: "Công ty Demo Chấm Công Việt Nam",
      branchName: "Chi nhánh Gia Lai",
      periodCode: "2026-12",
      periodTitle: "Bảng lương Tháng 12/2026",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      periodStatus: "approved",
      rows: [SAMPLE_ROW],
    });

    expect(pdfBytes.byteLength).toBeGreaterThan(2000);
    expect(new TextDecoder().decode(pdfBytes.slice(0, 5))).toBe("%PDF-");
  });

  it("reads Vietnamese currency amounts cleanly into formal words", () => {
    expect(readVietnameseCurrency(17_400_000)).toBe(
      "Mười bảy triệu bốn trăm nghìn đồng",
    );
    expect(readVietnameseCurrency(105_000)).toBe("Một trăm lẻ năm nghìn đồng");
    expect(readVietnameseCurrency(0)).toBe("Không đồng");
  });

  it("generates formal administrative XLSX workbook and sanitizes formula injection", async () => {
    const xlsxBytes = await buildPayrollXlsxBuffer({
      companyName: "Công ty Demo Chấm Công Việt Nam",
      branchName: "Trụ sở chính TP.HCM",
      periodCode: "2026-12",
      periodTitle: "Tháng 12/2026",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      periodStatus: "draft",
      rows: [SAMPLE_ROW],
    });

    expect(xlsxBytes.byteLength).toBeGreaterThan(3000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsxBytes) as unknown as ArrayBuffer);
    const sheet = wb.getWorksheet("Bảng Lương");
    expect(sheet).toBeDefined();
    expect(sheet?.getCell("N1").value).toBe("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM");
    expect(sheet?.getCell("A5").value).toBe("BẢNG THANH TOÁN TIỀN LƯƠNG VÀ PHỤ CẤP");
    // Data starts on row 11, column 25 (Y) is Ghi chú điều chỉnh
    const noteCell = sheet?.getRow(11).getCell(25).value;
    expect(noteCell).toBe("'=SUM(A1:A2) Thưởng hoàn thành dự án");
  });

  it("generates UTF-8 BOM CSV and neutralizes formula prefixes", () => {
    const csvBytes = buildPayrollCsvBuffer([SAMPLE_ROW]);
    expect(csvBytes[0]).toBe(0xef);
    expect(csvBytes[1]).toBe(0xbb);
    expect(csvBytes[2]).toBe(0xbf);

    const text = new TextDecoder("utf-8").decode(csvBytes);
    expect(text).toContain("Nguyễn Văn An");
    expect(text).toContain("'=SUM(A1:A2) Thưởng hoàn thành dự án");
  });
});
