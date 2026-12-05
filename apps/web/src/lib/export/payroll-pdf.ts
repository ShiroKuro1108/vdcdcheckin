import fs from "node:fs";
import path from "node:path";
import {
  formatVietnamDateTime,
  type PayrollDailyBreakdown,
  type PayrollStatus,
} from "@chamcong/shared";
import PDFDocument from "pdfkit";
import {
  formatCheckInModeVi,
  formatClassificationVi,
  formatPeriodStatusVi,
  formatViDate,
  formatViFormalDateLine,
  formatVndNumber,
  readVietnameseCurrency,
} from "./formatters";
import type { PayrollExportRow } from "./payroll-excel";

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

export interface EmployeePayslipPdfInput extends PayrollExportRow {
  companyName: string;
  periodCode: string;
  periodTitle: string;
  periodStart: string;
  periodEnd: string;
  periodStatus?: PayrollStatus | string;
  dailyBreakdown: PayrollDailyBreakdown[];
}

export interface PayrollSummaryPdfInput {
  companyName: string;
  branchName?: string;
  periodCode: string;
  periodTitle: string;
  periodStart: string;
  periodEnd: string;
  periodStatus?: PayrollStatus | string;
  rows: PayrollExportRow[];
}

interface TableColumnSpec {
  label: string;
  width: number;
  align?: "left" | "center" | "right";
}

function drawFormalHeader(
  doc: PDFKit.PDFDocument,
  params: {
    leftX: number;
    usableWidth: number;
    companyName: string;
    branchLabel: string;
    formCode: string;
  },
): number {
  const { leftX, usableWidth, companyName, branchLabel, formCode } = params;
  const rightWidth = Math.min(280, Math.floor(usableWidth * 0.48));
  const leftWidth = usableWidth - rightWidth - 12;
  const rightX = leftX + usableWidth - rightWidth;
  const topY = doc.y;

  doc
    .font("Bold")
    .fontSize(9)
    .fillColor("#0F172A")
    .text(`ĐƠN VỊ: ${companyName.toUpperCase()}`, leftX, topY, {
      width: leftWidth,
    });
  const afterUnitY = doc.y;
  doc
    .font("Regular")
    .fontSize(8)
    .fillColor("#334155")
    .text(`Chi nhánh / Bộ phận: ${branchLabel}`, leftX, afterUnitY + 2, {
      width: leftWidth,
    });
  doc
    .font("Regular")
    .fontSize(7.5)
    .fillColor("#64748B")
    .text(formCode, leftX, doc.y + 2, { width: leftWidth });
  const leftBottomY = doc.y;

  doc
    .font("Bold")
    .fontSize(9)
    .fillColor("#0F172A")
    .text("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", rightX, topY, {
      width: rightWidth,
      align: "center",
    });
  doc
    .font("Bold")
    .fontSize(8.5)
    .text("Độc lập - Tự do - Hạnh phúc", rightX, doc.y + 2, {
      width: rightWidth,
      align: "center",
    });
  const lineCenterX = rightX + rightWidth / 2;
  const underlineY = doc.y + 2;
  doc
    .moveTo(lineCenterX - 60, underlineY)
    .lineTo(lineCenterX + 60, underlineY)
    .lineWidth(0.8)
    .strokeColor("#0F172A")
    .stroke();
  const rightBottomY = underlineY + 6;

  const sepY = Math.max(leftBottomY, rightBottomY) + 6;
  doc
    .moveTo(leftX, sepY)
    .lineTo(leftX + usableWidth, sepY)
    .lineWidth(1.2)
    .strokeColor("#0F172A")
    .stroke();
  doc
    .moveTo(leftX, sepY + 2.5)
    .lineTo(leftX + usableWidth, sepY + 2.5)
    .lineWidth(0.4)
    .strokeColor("#94A3B8")
    .stroke();

  return sepY + 12;
}

function drawTableRow(
  doc: PDFKit.PDFDocument,
  params: {
    startX: number;
    y: number;
    columns: TableColumnSpec[];
    values: string[];
    rowHeight: number;
    isHeader?: boolean;
    fillColor?: string;
    boldColumns?: number[];
    textColorMap?: Record<number, string>;
    fontSize?: number;
  },
): number {
  const {
    startX,
    y,
    columns,
    values,
    rowHeight,
    isHeader = false,
    fillColor,
    boldColumns = [],
    textColorMap = {},
    fontSize = 8,
  } = params;

  let curX = startX;
  for (let i = 0; i < columns.length; i += 1) {
    const col = columns[i]!;
    const bg = isHeader ? "#1E293B" : fillColor ?? "#FFFFFF";
    doc
      .rect(curX, y, col.width, rowHeight)
      .fillAndStroke(bg, isHeader ? "#334155" : "#CBD5E1");

    const useBold = isHeader || boldColumns.includes(i);
    const color = isHeader ? "#FFFFFF" : textColorMap[i] ?? "#0F172A";
    const text = values[i] ?? "";

    doc
      .font(useBold ? "Bold" : "Regular")
      .fontSize(fontSize)
      .fillColor(color)
      .text(text, curX + 4, y + Math.max(4, (rowHeight - fontSize * 1.25) / 2), {
        width: col.width - 8,
        align: isHeader ? "center" : col.align ?? "left",
        lineBreak: true,
        height: rowHeight - 4,
        ellipsis: true,
      });

    curX += col.width;
  }

  return y + rowHeight;
}

function addPageFooters(
  doc: PDFKit.PDFDocument,
  leftX: number,
  usableWidth: number,
): void {
  const range = doc.bufferedPageRange();
  const totalPages = range.count;
  const stampedAt = formatVietnamDateTime(new Date());

  for (let i = 0; i < totalPages; i += 1) {
    doc.switchToPage(range.start + i);
    const footerY = doc.page.height - doc.page.margins.bottom + 8;
    doc
      .moveTo(leftX, footerY - 4)
      .lineTo(leftX + usableWidth, footerY - 4)
      .lineWidth(0.5)
      .strokeColor("#CBD5E1")
      .stroke();
    doc
      .font("Regular")
      .fontSize(7)
      .fillColor("#64748B")
      .text(`Tài liệu hành chính nội bộ · Xuất lúc ${stampedAt}`, leftX, footerY, {
        width: usableWidth * 0.7,
        align: "left",
      });
    doc.text(`Trang ${i + 1} / ${totalPages}`, leftX, footerY, {
      width: usableWidth,
      align: "right",
    });
  }
}

export async function buildEmployeePayslipPdfBuffer(
  data: EmployeePayslipPdfInput,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 36,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);

    doc.registerFont("Regular", resolveFontPath("DejaVuSans.ttf"));
    doc.registerFont("Bold", resolveFontPath("DejaVuSans-Bold.ttf"));

    const leftX = doc.page.margins.left;
    const usableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const bottomLimit = doc.page.height - doc.page.margins.bottom - 20;

    // 1. Header hành chính 2 cột
    let curY = drawFormalHeader(doc, {
      leftX,
      usableWidth,
      companyName: data.companyName,
      branchLabel: data.branchName || "Toàn hệ thống",
      formCode: `Số phiếu: PL-${data.periodCode}-${data.employeeCode}`,
    });

    // 2. Tiêu đề văn bản
    doc
      .font("Bold")
      .fontSize(13.5)
      .fillColor("#0F172A")
      .text("PHIẾU THANH TOÁN LƯƠNG VÀ PHỤ CẤP", leftX, curY, {
        width: usableWidth,
        align: "center",
      });
    doc
      .font("Regular")
      .fontSize(8.5)
      .fillColor("#475569")
      .text(
        `Kỳ lương: ${data.periodTitle} (${data.periodCode})  ·  Từ ${formatViDate(data.periodStart)} đến ${formatViDate(data.periodEnd)}`,
        leftX,
        doc.y + 3,
        { width: usableWidth, align: "center" },
      );

    curY = doc.y + 12;

    // 3. Khung I: Thông tin nhân sự
    doc.font("Bold").fontSize(9.5).fillColor("#0F172A").text("I. THÔNG TIN NHÂN SỰ", leftX, curY);
    curY = doc.y + 4;

    const infoBoxHeight = 52;
    doc.rect(leftX, curY, usableWidth, infoBoxHeight).fillAndStroke("#F8FAFC", "#CBD5E1");
    const colMid = leftX + usableWidth / 2 + 6;
    doc.font("Regular").fontSize(8.5).fillColor("#0F172A");
    doc.text(`Họ và tên: ${data.fullName}`, leftX + 10, curY + 8, { width: usableWidth / 2 - 12 });
    doc.text(`Mã nhân viên: ${data.employeeCode}`, colMid, curY + 8, { width: usableWidth / 2 - 16 });
    doc.text(`Phòng ban: ${data.departmentName || "—"}`, leftX + 10, curY + 23, {
      width: usableWidth / 2 - 12,
    });
    doc.text(`Chi nhánh: ${data.branchName || "—"}`, colMid, curY + 23, {
      width: usableWidth / 2 - 16,
    });
    doc.text(`Công chuẩn kỳ: ${data.standardWorkdays} ngày`, leftX + 10, curY + 38, {
      width: usableWidth / 2 - 12,
    });
    doc.text(`Trạng thái kỳ: ${formatPeriodStatusVi(data.periodStatus)}`, colMid, curY + 38, {
      width: usableWidth / 2 - 16,
    });
    curY += infoBoxHeight + 12;

    // 4. Khung II: Bảng tổng hợp chấm công
    doc
      .font("Bold")
      .fontSize(9.5)
      .fillColor("#0F172A")
      .text("II. TỔNG HỢP CHẤM CÔNG & KỶ LUẬT LAO ĐỘNG", leftX, curY);
    curY = doc.y + 4;

    const attCols: TableColumnSpec[] = [
      { label: "Chuẩn", width: 52, align: "center" },
      { label: "Đủ công", width: 56, align: "center" },
      { label: "Nửa công", width: 58, align: "center" },
      { label: "Hiện trường", width: 68, align: "center" },
      { label: "WFH", width: 46, align: "center" },
      { label: "Phép / Lễ", width: 68, align: "center" },
      { label: "KL / Vắng", width: 78, align: "center" },
      { label: "Muộn / OT", width: usableWidth - 426, align: "center" },
    ];

    curY = drawTableRow(doc, {
      startX: leftX,
      y: curY,
      columns: attCols,
      values: attCols.map((c) => c.label),
      rowHeight: 22,
      isHeader: true,
      fontSize: 7.5,
    });
    curY = drawTableRow(doc, {
      startX: leftX,
      y: curY,
      columns: attCols,
      values: [
        String(data.standardWorkdays),
        String(data.fullDays),
        String(data.halfDays),
        String(data.fieldDays),
        String(data.wfhDays),
        `${data.paidLeaveDays} / ${data.holidayDays}`,
        `${data.unpaidLeaveDays} / ${data.absentDays}`,
        `${data.lateMinutes}p / ${data.overtimeMinutes}p`,
      ],
      rowHeight: 22,
      boldColumns: [1],
      fontSize: 8,
    });
    curY += 12;

    // 5. Khung III: Bảng chi tiết thu nhập & khấu trừ
    doc
      .font("Bold")
      .fontSize(9.5)
      .fillColor("#0F172A")
      .text("III. CHI TIẾT THU NHẬP & KHẤU TRỪ", leftX, curY);
    curY = doc.y + 4;

    const payCols: TableColumnSpec[] = [
      { label: "STT", width: 32, align: "center" },
      { label: "Khoản mục", width: 175, align: "left" },
      { label: "Diễn giải / Ghi chú", width: usableWidth - 337, align: "left" },
      { label: "Số tiền (VND)", width: 130, align: "right" },
    ];

    const paidCredits =
      data.fullDays + data.halfDays * 0.5 + data.paidLeaveDays + data.holidayDays;
    const proratedBasePay = Math.max(
      0,
      data.grossPay -
        data.fixedAllowance -
        data.fieldAllowance -
        data.overtimePay -
        data.manualBonus,
    );

    curY = drawTableRow(doc, {
      startX: leftX,
      y: curY,
      columns: payCols,
      values: payCols.map((c) => c.label),
      rowHeight: 22,
      isHeader: true,
      fontSize: 8,
    });

    const payLines: Array<{
      vals: string[];
      fill?: string;
      boldCols?: number[];
      colors?: Record<number, string>;
    }> = [
      {
        vals: [
          "1",
          "Lương cơ bản theo ngày công",
          `CB ${formatVndNumber(data.baseSalary)} đ × ${paidCredits}/${data.standardWorkdays} công`,
          formatVndNumber(proratedBasePay),
        ],
      },
      {
        vals: [
          "2",
          "Phụ cấp cố định",
          "Theo vị trí công tác",
          formatVndNumber(data.fixedAllowance),
        ],
      },
      {
        vals: [
          "3",
          "Phụ cấp công tác hiện trường",
          `${data.fieldDays} ngày hiện trường`,
          formatVndNumber(data.fieldAllowance),
        ],
      },
      {
        vals: [
          "4",
          "Lương làm thêm giờ (OT)",
          `${data.overtimeMinutes} phút tăng ca`,
          formatVndNumber(data.overtimePay),
        ],
      },
      {
        vals: [
          "5",
          "Thưởng / Cộng bổ sung",
          data.manualBonus > 0 ? data.adjustmentNote || "Điều chỉnh cộng" : "—",
          formatVndNumber(data.manualBonus),
        ],
      },
      {
        vals: ["", "TỔNG THU NHẬP (GROSS)", "", formatVndNumber(data.grossPay)],
        fill: "#F1F5F9",
        boldCols: [1, 3],
      },
      {
        vals: [
          "6",
          "Các khoản khấu trừ",
          data.manualDeduction > 0
            ? data.adjustmentNote || "Điều chỉnh khấu trừ"
            : "Không phát sinh",
          data.manualDeduction > 0 ? `-${formatVndNumber(data.manualDeduction)}` : "0",
        ],
        colors: data.manualDeduction > 0 ? { 3: "#B91C1C" } : {},
      },
    ];

    for (const line of payLines) {
      curY = drawTableRow(doc, {
        startX: leftX,
        y: curY,
        columns: payCols,
        values: line.vals,
        rowHeight: 20,
        fillColor: line.fill,
        boldColumns: line.boldCols,
        textColorMap: line.colors,
        fontSize: 8,
      });
    }

    // Khối THỰC LĨNH nổi bật
    curY += 6;
    const netBoxHeight = 44;
    doc.rect(leftX, curY, usableWidth, netBoxHeight).fillAndStroke("#F8FAFC", "#0F172A");
    doc
      .font("Bold")
      .fontSize(10.5)
      .fillColor("#0F172A")
      .text("SỐ TIỀN THỰC LĨNH:", leftX + 12, curY + 8, { width: 220 });
    doc
      .font("Bold")
      .fontSize(12)
      .fillColor("#991B1B")
      .text(`${formatVndNumber(data.netPay)} VND`, leftX + 12, curY + 7, {
        width: usableWidth - 24,
        align: "right",
      });
    doc
      .font("Regular")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(`Bằng chữ: ${readVietnameseCurrency(data.netPay)}.`, leftX + 12, curY + 26, {
        width: usableWidth - 24,
      });
    curY += netBoxHeight + 14;

    // 6. Khối xác nhận / Chữ ký hành chính
    if (curY + 85 > bottomLimit) {
      doc.addPage();
      curY = doc.page.margins.top;
    }

    doc
      .font("Regular")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(formatViFormalDateLine(), leftX + usableWidth / 2, curY, {
        width: usableWidth / 2,
        align: "center",
      });
    curY = doc.y + 4;

    doc.font("Bold").fontSize(8.5).fillColor("#0F172A");
    doc.text("NGƯỜI NHẬN LƯƠNG", leftX, curY, { width: usableWidth / 2, align: "center" });
    doc.text("ĐẠI DIỆN ĐƠN VỊ / KẾ TOÁN", leftX + usableWidth / 2, curY, {
      width: usableWidth / 2,
      align: "center",
    });
    curY = doc.y + 2;

    doc.font("Regular").fontSize(7.5).fillColor("#64748B");
    doc.text("(Ký, ghi rõ họ tên)", leftX, curY, { width: usableWidth / 2, align: "center" });
    doc.text("(Ký, đóng dấu, ghi rõ họ tên)", leftX + usableWidth / 2, curY, {
      width: usableWidth / 2,
      align: "center",
    });
    curY = doc.y + 28;
    doc
      .font("Bold")
      .fontSize(8.5)
      .fillColor("#0F172A")
      .text(data.fullName, leftX, curY, { width: usableWidth / 2, align: "center" });
    curY += 22;

    // 7. Khung IV: Bảng đối chiếu công theo ngày
    if (data.dailyBreakdown.length > 0) {
      if (curY + 60 > bottomLimit) {
        doc.addPage();
        curY = doc.page.margins.top;
      }

      doc
        .font("Bold")
        .fontSize(9.5)
        .fillColor("#0F172A")
        .text("IV. BẢNG ĐỐI CHIẾU CHẤM CÔNG THEO NGÀY", leftX, curY);
      curY = doc.y + 4;

      const dailyCols: TableColumnSpec[] = [
        { label: "Ngày", width: 70, align: "center" },
        { label: "Phân loại", width: 108, align: "left" },
        { label: "Hình thức", width: 88, align: "left" },
        { label: "Vào – Ra", width: usableWidth - 426, align: "center" },
        { label: "Công", width: 48, align: "center" },
        { label: "Muộn (p)", width: 56, align: "right" },
        { label: "OT (p)", width: 56, align: "right" },
      ];

      curY = drawTableRow(doc, {
        startX: leftX,
        y: curY,
        columns: dailyCols,
        values: dailyCols.map((c) => c.label),
        rowHeight: 20,
        isHeader: true,
        fontSize: 7.5,
      });

      data.dailyBreakdown.forEach((item, idx) => {
        if (curY + 18 > bottomLimit) {
          doc.addPage();
          curY = doc.page.margins.top;
          curY = drawTableRow(doc, {
            startX: leftX,
            y: curY,
            columns: dailyCols,
            values: dailyCols.map((c) => c.label),
            rowHeight: 20,
            isHeader: true,
            fontSize: 7.5,
          });
        }

        const inTime = item.checkInAt
          ? formatVietnamDateTime(new Date(item.checkInAt)).slice(11)
          : "—";
        const outTime = item.checkOutAt
          ? formatVietnamDateTime(new Date(item.checkOutAt)).slice(11)
          : item.checkInAt
            ? "Mở"
            : "—";

        curY = drawTableRow(doc, {
          startX: leftX,
          y: curY,
          columns: dailyCols,
          values: [
            formatViDate(item.date),
            formatClassificationVi(item.classification),
            formatCheckInModeVi(item.mode),
            item.checkInAt ? `${inTime} - ${outTime}` : "—",
            String(item.credit),
            String(item.lateMinutes),
            String(item.overtimeMinutes),
          ],
          rowHeight: 17,
          fillColor: idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF",
          textColorMap: item.lateMinutes > 0 ? { 5: "#B91C1C" } : {},
          fontSize: 7.5,
        });
      });
    }

    addPageFooters(doc, leftX, usableWidth);
    doc.end();
  });
}

export async function buildPayrollSummaryPdfBuffer(
  params: PayrollSummaryPdfInput,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 30,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);

    doc.registerFont("Regular", resolveFontPath("DejaVuSans.ttf"));
    doc.registerFont("Bold", resolveFontPath("DejaVuSans-Bold.ttf"));

    const leftX = doc.page.margins.left;
    const usableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const bottomLimit = doc.page.height - doc.page.margins.bottom - 20;

    const branchLabel =
      params.branchName?.trim() ||
      (params.rows[0]?.branchName ? params.rows[0].branchName : "Toàn hệ thống");

    let curY = drawFormalHeader(doc, {
      leftX,
      usableWidth,
      companyName: params.companyName,
      branchLabel,
      formCode: "Mẫu số: 02-LĐTL (Bảng thanh toán tiền lương tổng hợp)",
    });

    doc
      .font("Bold")
      .fontSize(14)
      .fillColor("#0F172A")
      .text("BẢNG THANH TOÁN TIỀN LƯƠNG VÀ PHỤ CẤP", leftX, curY, {
        width: usableWidth,
        align: "center",
      });
    doc
      .font("Regular")
      .fontSize(9)
      .fillColor("#334155")
      .text(
        `${params.periodTitle} (Mã kỳ: ${params.periodCode})  ·  Từ ${formatViDate(params.periodStart)} đến ${formatViDate(params.periodEnd)}  ·  ${formatPeriodStatusVi(params.periodStatus)}`,
        leftX,
        doc.y + 3,
        { width: usableWidth, align: "center" },
      );
    doc
      .font("Regular")
      .fontSize(8)
      .fillColor("#64748B")
      .text("Đơn vị tính: Đồng Việt Nam (VND)", leftX, doc.y + 3, {
        width: usableWidth,
        align: "right",
      });
    curY = doc.y + 6;

    const cols: TableColumnSpec[] = [
      { label: "STT", width: 26, align: "center" },
      { label: "Mã NV", width: 58, align: "center" },
      { label: "Họ và tên", width: 112, align: "left" },
      { label: "Phòng ban", width: 86, align: "left" },
      { label: "Chuẩn", width: 38, align: "center" },
      { label: "Đủ/Nửa", width: 46, align: "center" },
      { label: "Phép/Lễ", width: 46, align: "center" },
      { label: "Muộn/OT", width: 54, align: "center" },
      { label: "Lương CB", width: 68, align: "right" },
      { label: "Phụ cấp", width: 64, align: "right" },
      { label: "OT+Thưởng", width: 64, align: "right" },
      { label: "Khấu trừ", width: 52, align: "right" },
      { label: "Thực lĩnh", width: usableWidth - 714, align: "right" },
    ];

    curY = drawTableRow(doc, {
      startX: leftX,
      y: curY,
      columns: cols,
      values: cols.map((c) => c.label),
      rowHeight: 24,
      isHeader: true,
      fontSize: 7.5,
    });

    let sumBase = 0;
    let sumAllow = 0;
    let sumOtBonus = 0;
    let sumDeduct = 0;
    let sumNet = 0;

    params.rows.forEach((r, idx) => {
      if (curY + 20 > bottomLimit) {
        doc.addPage();
        curY = doc.page.margins.top;
        curY = drawTableRow(doc, {
          startX: leftX,
          y: curY,
          columns: cols,
          values: cols.map((c) => c.label),
          rowHeight: 24,
          isHeader: true,
          fontSize: 7.5,
        });
      }

      const allowances = r.fixedAllowance + r.fieldAllowance;
      const otAndBonus = r.overtimePay + r.manualBonus;
      sumBase += r.baseSalary;
      sumAllow += allowances;
      sumOtBonus += otAndBonus;
      sumDeduct += r.manualDeduction;
      sumNet += r.netPay;

      curY = drawTableRow(doc, {
        startX: leftX,
        y: curY,
        columns: cols,
        values: [
          String(idx + 1),
          r.employeeCode,
          r.fullName,
          r.departmentName || "—",
          String(r.standardWorkdays),
          `${r.fullDays}/${r.halfDays}`,
          `${r.paidLeaveDays}/${r.holidayDays}`,
          `${r.lateMinutes}p/${r.overtimeMinutes}p`,
          formatVndNumber(r.baseSalary),
          formatVndNumber(allowances),
          formatVndNumber(otAndBonus),
          formatVndNumber(r.manualDeduction),
          formatVndNumber(r.netPay),
        ],
        rowHeight: 19,
        fillColor: idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF",
        boldColumns: [12],
        textColorMap: { 12: "#991B1B" },
        fontSize: 7.5,
      });
    });

    // Dòng tổng cộng
    if (curY + 24 > bottomLimit) {
      doc.addPage();
      curY = doc.page.margins.top;
    }
    curY = drawTableRow(doc, {
      startX: leftX,
      y: curY,
      columns: cols,
      values: [
        "",
        "TỔNG",
        `${params.rows.length} nhân sự`,
        "",
        "",
        "",
        "",
        "",
        formatVndNumber(sumBase),
        formatVndNumber(sumAllow),
        formatVndNumber(sumOtBonus),
        formatVndNumber(sumDeduct),
        formatVndNumber(sumNet),
      ],
      rowHeight: 22,
      fillColor: "#E2E8F0",
      boldColumns: [1, 2, 8, 9, 10, 11, 12],
      textColorMap: { 12: "#991B1B" },
      fontSize: 7.5,
    });

    curY += 10;
    if (curY + 95 > bottomLimit) {
      doc.addPage();
      curY = doc.page.margins.top;
    }

    doc
      .font("Bold")
      .fontSize(9)
      .fillColor("#0F172A")
      .text(
        `Tổng số tiền thực lĩnh (viết bằng chữ): ${readVietnameseCurrency(sumNet)}.`,
        leftX,
        curY,
        { width: usableWidth },
      );

    curY = doc.y + 10;
    const thirdW = usableWidth / 3;
    doc
      .font("Regular")
      .fontSize(8.5)
      .fillColor("#334155")
      .text(formatViFormalDateLine(), leftX + thirdW * 2, curY, {
        width: thirdW,
        align: "center",
      });
    curY = doc.y + 4;

    doc.font("Bold").fontSize(8.5).fillColor("#0F172A");
    doc.text("NGƯỜI LẬP BIỂU", leftX, curY, { width: thirdW, align: "center" });
    doc.text("KẾ TOÁN TRƯỞNG / HR", leftX + thirdW, curY, {
      width: thirdW,
      align: "center",
    });
    doc.text("GIÁM ĐỐC / LÃNH ĐẠO DUYỆT", leftX + thirdW * 2, curY, {
      width: thirdW,
      align: "center",
    });
    curY = doc.y + 2;

    doc.font("Regular").fontSize(7.5).fillColor("#64748B");
    doc.text("(Ký, ghi rõ họ tên)", leftX, curY, { width: thirdW, align: "center" });
    doc.text("(Ký, ghi rõ họ tên)", leftX + thirdW, curY, {
      width: thirdW,
      align: "center",
    });
    doc.text("(Ký, đóng dấu, ghi rõ họ tên)", leftX + thirdW * 2, curY, {
      width: thirdW,
      align: "center",
    });

    addPageFooters(doc, leftX, usableWidth);
    doc.end();
  });
}
