import fs from "node:fs";
import path from "node:path";
import type { PayrollDailyBreakdown } from "@chamcong/shared";
import PDFDocument from "pdfkit";

function resolveFontPath(filename: "DejaVuSans.ttf" | "DejaVuSans-Bold.ttf"): string {
  const webRootPath = path.join(process.cwd(), "assets", "fonts", filename);
  if (fs.existsSync(/*turbopackIgnore: true*/ webRootPath)) {
    return webRootPath;
  }
  const monorepoPath = path.join(process.cwd(), "apps", "web", "assets", "fonts", filename);
  if (fs.existsSync(/*turbopackIgnore: true*/ monorepoPath)) {
    return monorepoPath;
  }
  throw new Error(`Không tìm thấy font PDF: ${filename}`);
}

export interface EmployeePayslipPdfInput {
  companyName: string;
  periodCode: string;
  periodTitle: string;
  periodStart: string;
  periodEnd: string;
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
  dailyBreakdown: PayrollDailyBreakdown[];
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} VND`;
}

export async function buildEmployeePayslipPdfBuffer(
  data: EmployeePayslipPdfInput,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);

    doc.registerFont("Regular", resolveFontPath("DejaVuSans.ttf"));
    doc.registerFont("Bold", resolveFontPath("DejaVuSans-Bold.ttf"));

    // Header doanh nghiệp
    doc.font("Bold").fontSize(15).text(data.companyName, { align: "left" });
    doc
      .font("Bold")
      .fontSize(13)
      .moveDown(0.3)
      .text(`PHIẾU LƯƠNG NHÂN VIÊN — ${data.periodTitle}`, { align: "left" });
    doc
      .font("Regular")
      .fontSize(9.5)
      .fillColor("#475569")
      .text(
        `Mã kỳ lương: ${data.periodCode} | Từ ${data.periodStart} đến ${data.periodEnd}`,
      );
    doc.fillColor("#0f172a").moveDown(0.8);

    // Thông tin nhân sự
    doc.font("Bold").fontSize(11).text("1. Thông tin nhân viên");
    doc.font("Regular").fontSize(9.5).moveDown(0.2);
    doc.text(`Họ và tên: ${data.fullName} (${data.employeeCode})`);
    doc.text(`Phòng ban: ${data.departmentName} | Chi nhánh: ${data.branchName}`);
    doc.moveDown(0.7);

    // Tổng hợp công
    doc.font("Bold").fontSize(11).text("2. Tổng hợp ngày công");
    doc.font("Regular").fontSize(9.5).moveDown(0.2);
    doc.text(
      `Công chuẩn: ${data.standardWorkdays} | Đủ công: ${data.fullDays} | Nửa công: ${data.halfDays} | Hiện trường: ${data.fieldDays} | WFH: ${data.wfhDays}`,
    );
    doc.text(
      `Nghỉ phép hưởng lương: ${data.paidLeaveDays} | Nghỉ không lương: ${data.unpaidLeaveDays} | Nghỉ lễ: ${data.holidayDays} | Vắng: ${data.absentDays}`,
    );
    doc.text(
      `Tổng đi muộn: ${data.lateMinutes} phút | Tổng tăng ca: ${data.overtimeMinutes} phút`,
    );
    doc.moveDown(0.7);

    // Chi tiết thu nhập & khấu trừ
    doc.font("Bold").fontSize(11).text("3. Chi tiết thu nhập & khấu trừ");
    doc.font("Regular").fontSize(9.5).moveDown(0.2);
    const lines: Array<[string, string]> = [
      ["Lương cơ bản (mức tháng):", formatVnd(data.baseSalary)],
      ["Phụ cấp cố định:", formatVnd(data.fixedAllowance)],
      ["Phụ cấp công tác hiện trường:", formatVnd(data.fieldAllowance)],
      ["Tiền làm thêm giờ (OT):", formatVnd(data.overtimePay)],
      ["Thưởng / Cộng bổ sung:", formatVnd(data.manualBonus)],
      ["Tổng thu nhập (Gross):", formatVnd(data.grossPay)],
      ["Khấu trừ:", `-${formatVnd(data.manualDeduction)}`],
    ];

    for (const [label, val] of lines) {
      doc.text(`${label} ${val}`);
    }

    if (data.adjustmentNote) {
      doc.text(`Ghi chú điều chỉnh: ${data.adjustmentNote}`);
    }

    doc.moveDown(0.4);
    doc
      .font("Bold")
      .fontSize(12)
      .fillColor("#0f766e")
      .text(`THỰC LĨNH: ${formatVnd(data.netPay)}`);
    doc.fillColor("#0f172a").moveDown(0.8);

    // Bảng đối chiếu công theo ngày
    if (data.dailyBreakdown.length > 0) {
      doc.font("Bold").fontSize(11).text("4. Đối chiếu công theo ngày");
      doc.font("Regular").fontSize(8.5).moveDown(0.2);

      for (const item of data.dailyBreakdown) {
        doc.text(
          `${item.date} | ${item.classification}${item.mode ? ` (${item.mode})` : ""} | Công: ${item.credit} | Muộn: ${item.lateMinutes}p | OT: ${item.overtimeMinutes}p`,
        );
      }
    }

    doc.end();
  });
}
