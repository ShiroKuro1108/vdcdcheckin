import { sanitizeSpreadsheetCell, type PayrollStatus } from "@chamcong/shared";
import ExcelJS from "exceljs";
import {
  formatPeriodStatusVi,
  formatViDate,
  formatViFormalDateLine,
  readVietnameseCurrency,
} from "./formatters";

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
  "STT",
  "Mã NV",
  "Họ và tên",
  "Phòng ban",
  "Chi nhánh",
  "Công chuẩn",
  "Đủ công",
  "Nửa công",
  "Hiện trường",
  "WFH",
  "Phép có lương",
  "Không lương",
  "Nghỉ lễ",
  "Vắng mặt",
  "Đi muộn (p)",
  "Tăng ca (p)",
  "Lương cơ bản",
  "Phụ cấp CĐ",
  "Phụ cấp HT",
  "Lương tăng ca",
  "Thưởng / Cộng",
  "Khấu trừ",
  "Tổng thu nhập",
  "Thực lĩnh",
  "Ghi chú điều chỉnh",
];

const COLUMN_WIDTHS = [
  6, 12, 24, 20, 20, 10, 9, 9, 11, 8, 12, 11, 9, 9, 11, 11, 16, 15, 15, 15, 15, 15, 17,
  18, 28,
];

const BORDER_THIN_SLATE: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

const BORDER_HEADER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FF334155" } },
  left: { style: "thin", color: { argb: "FF475569" } },
  bottom: { style: "thin", color: { argb: "FF334155" } },
  right: { style: "thin", color: { argb: "FF475569" } },
};

const BORDER_TOTAL: Partial<ExcelJS.Borders> = {
  top: { style: "medium", color: { argb: "FF0F172A" } },
  left: { style: "thin", color: { argb: "FF94A3B8" } },
  bottom: { style: "double", color: { argb: "FF0F172A" } },
  right: { style: "thin", color: { argb: "FF94A3B8" } },
};

function toSafeRowValues(index: number, row: PayrollExportRow): (string | number)[] {
  return [
    index + 1,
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

function columnNumberToLetter(col: number): string {
  let n = col;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

export async function buildPayrollXlsxBuffer(params: {
  companyName?: string;
  branchName?: string;
  periodCode: string;
  periodTitle: string;
  periodStart?: string;
  periodEnd?: string;
  periodStatus?: PayrollStatus | string;
  rows: PayrollExportRow[];
}): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Hệ thống Chấm công Doanh nghiệp";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Bảng Lương", {
    pageSetup: {
      paperSize: 9, // A4
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.45,
        bottom: 0.45,
        header: 0.2,
        footer: 0.2,
      },
    },
    views: [{ state: "frozen", xSplit: 3, ySplit: 10 }],
  });

  const baseFontName = "Times New Roman";
  const companyLabel = params.companyName?.trim() || "ĐƠN VỊ QUẢN LÝ CHẤM CÔNG";
  const branchLabel =
    params.branchName?.trim() ||
    (params.rows[0]?.branchName ? params.rows[0].branchName : "Toàn hệ thống");

  // 1. Tiêu đề hành chính 2 cột (Đơn vị & Quốc hiệu - Tiêu ngữ)
  sheet.mergeCells("A1:K1");
  sheet.getCell("A1").value = sanitizeSpreadsheetCell(`ĐƠN VỊ: ${companyLabel.toUpperCase()}`);
  sheet.getCell("A1").font = { name: baseFontName, size: 10, bold: true, color: { argb: "FF0F172A" } };
  sheet.getCell("A1").alignment = { horizontal: "left", vertical: "middle" };

  sheet.mergeCells("N1:Y1");
  sheet.getCell("N1").value = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM";
  sheet.getCell("N1").font = { name: baseFontName, size: 10, bold: true, color: { argb: "FF0F172A" } };
  sheet.getCell("N1").alignment = { horizontal: "center", vertical: "middle" };

  sheet.mergeCells("A2:K2");
  sheet.getCell("A2").value = sanitizeSpreadsheetCell(`Chi nhánh / Bộ phận: ${branchLabel}`);
  sheet.getCell("A2").font = { name: baseFontName, size: 10, italic: true, color: { argb: "FF334155" } };
  sheet.getCell("A2").alignment = { horizontal: "left", vertical: "middle" };

  sheet.mergeCells("N2:Y2");
  sheet.getCell("N2").value = "Độc lập - Tự do - Hạnh phúc";
  sheet.getCell("N2").font = { name: baseFontName, size: 10, bold: true, underline: true, color: { argb: "FF0F172A" } };
  sheet.getCell("N2").alignment = { horizontal: "center", vertical: "middle" };

  sheet.mergeCells("A3:K3");
  sheet.getCell("A3").value = "Mẫu số: 02-LĐTL (Bảng thanh toán tiền lương nội bộ)";
  sheet.getCell("A3").font = { name: baseFontName, size: 9, color: { argb: "FF64748B" } };

  // 2. Tên văn bản & Kỳ lương
  sheet.getRow(4).height = 8;

  sheet.mergeCells("A5:Y5");
  sheet.getRow(5).height = 26;
  sheet.getCell("A5").value = "BẢNG THANH TOÁN TIỀN LƯƠNG VÀ PHỤ CẤP";
  sheet.getCell("A5").font = { name: baseFontName, size: 15, bold: true, color: { argb: "FF0F172A" } };
  sheet.getCell("A5").alignment = { horizontal: "center", vertical: "middle" };

  const periodRange =
    params.periodStart && params.periodEnd
      ? `Từ ngày ${formatViDate(params.periodStart)} đến ngày ${formatViDate(params.periodEnd)}`
      : "";
  const subtitleParts = [
    `${params.periodTitle} (Mã kỳ: ${params.periodCode})`,
    periodRange,
    params.periodStatus ? `Trạng thái: ${formatPeriodStatusVi(params.periodStatus)}` : "",
  ].filter(Boolean);

  sheet.mergeCells("A6:Y6");
  sheet.getRow(6).height = 20;
  sheet.getCell("A6").value = sanitizeSpreadsheetCell(subtitleParts.join("  ·  "));
  sheet.getCell("A6").font = { name: baseFontName, size: 10.5, italic: true, color: { argb: "FF334155" } };
  sheet.getCell("A6").alignment = { horizontal: "center", vertical: "middle" };

  sheet.mergeCells("A7:Y7");
  sheet.getCell("A7").value = "Đơn vị tính: Đồng Việt Nam (VND)";
  sheet.getCell("A7").font = { name: baseFontName, size: 9.5, italic: true, color: { argb: "FF475569" } };
  sheet.getCell("A7").alignment = { horizontal: "right", vertical: "middle" };

  sheet.getRow(8).height = 6;

  // 3. Header bảng 2 tầng (Row 9: Nhóm cột | Row 10: Tên cột chi tiết)
  const groupRow = sheet.getRow(9);
  groupRow.height = 22;
  const headerRow = sheet.getRow(10);
  headerRow.height = 28;

  sheet.mergeCells("A9:E9");
  sheet.getCell("A9").value = "THÔNG TIN NHÂN SỰ";
  sheet.mergeCells("F9:P9");
  sheet.getCell("F9").value = "CHẤM CÔNG & KỶ LUẬT LAO ĐỘNG";
  sheet.mergeCells("Q9:X9");
  sheet.getCell("Q9").value = "THU NHẬP, KHẤU TRỪ & THỰC LĨNH (VND)";
  sheet.getCell("Y9").value = "GHI CHÚ";

  HEADERS.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
  });

  for (const rIdx of [9, 10]) {
    const r = sheet.getRow(rIdx);
    for (let c = 1; c <= HEADERS.length; c += 1) {
      const cell = r.getCell(c);
      cell.font = { name: baseFontName, size: 9.5, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: rIdx === 9 ? "FF0F172A" : "FF1E293B" },
      };
      cell.border = BORDER_HEADER;
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    }
  }
  sheet.mergeCells("Y9:Y10");

  // 4. Dòng dữ liệu nhân viên (Row 11 trở đi)
  const firstDataRow = 11;
  params.rows.forEach((row, idx) => {
    const excelRow = sheet.getRow(firstDataRow + idx);
    excelRow.height = 22;
    const values = toSafeRowValues(idx, row);
    const isEven = idx % 2 === 1;

    values.forEach((val, colZeroIdx) => {
      const colNum = colZeroIdx + 1;
      const cell = excelRow.getCell(colNum);
      cell.value = val;
      cell.border = BORDER_THIN_SLATE;
      cell.font = {
        name: baseFontName,
        size: 10,
        bold: colNum === 23 || colNum === 24,
        color: { argb: colNum === 24 ? "FF991B1B" : "FF0F172A" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb: colNum === 24 ? "FFF8FAFC" : isEven ? "FFF8FAFC" : "FFFFFFFF",
        },
      };

      if (colNum === 1 || colNum === 2) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (colNum >= 3 && colNum <= 5) {
        cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      } else if (colNum >= 6 && colNum <= 14) {
        cell.numFmt = "0.##";
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (colNum === 15 || colNum === 16) {
        cell.numFmt = "#,##0";
        cell.alignment = { horizontal: "right", vertical: "middle" };
      } else if (colNum >= 17 && colNum <= 24) {
        cell.numFmt = "#,##0";
        cell.alignment = { horizontal: "right", vertical: "middle" };
      } else {
        cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      }
    });
  });

  // 5. Dòng TỔNG CỘNG (công thức SUM + cached result)
  const lastDataRow = firstDataRow + Math.max(0, params.rows.length - 1);
  const totalRowNum = firstDataRow + params.rows.length;
  const totalRow = sheet.getRow(totalRowNum);
  totalRow.height = 24;

  sheet.mergeCells(`A${totalRowNum}:E${totalRowNum}`);
  totalRow.getCell(1).value = `TỔNG CỘNG (${params.rows.length} nhân sự)`;
  totalRow.getCell(1).alignment = { horizontal: "center", vertical: "middle" };

  const numericTotals = new Array<number>(HEADERS.length + 1).fill(0);
  for (const row of params.rows) {
    const vals = toSafeRowValues(0, row);
    for (let c = 6; c <= 24; c += 1) {
      numericTotals[c] = (numericTotals[c] ?? 0) + Number(vals[c - 1] ?? 0);
    }
  }

  for (let c = 1; c <= HEADERS.length; c += 1) {
    const cell = totalRow.getCell(c);
    cell.border = BORDER_TOTAL;
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE2E8F0" },
    };
    cell.font = {
      name: baseFontName,
      size: 10,
      bold: true,
      color: { argb: c === 24 ? "FF991B1B" : "FF0F172A" },
    };

    if (c >= 6 && c <= 24) {
      const colLetter = columnNumberToLetter(c);
      cell.value =
        params.rows.length > 0
          ? {
              formula: `SUM(${colLetter}${firstDataRow}:${colLetter}${lastDataRow})`,
              result: numericTotals[c] ?? 0,
            }
          : 0;
      cell.numFmt = c <= 14 ? "0.##" : "#,##0";
      cell.alignment = {
        horizontal: c <= 14 ? "center" : "right",
        vertical: "middle",
      };
    }
  }

  // 6. Số tiền bằng chữ & Khối chữ ký hành chính 3 bên
  const totalNetPay = numericTotals[24] ?? 0;
  const wordsRowNum = totalRowNum + 2;
  sheet.mergeCells(`A${wordsRowNum}:Y${wordsRowNum}`);
  sheet.getCell(`A${wordsRowNum}`).value =
    `Tổng số tiền thực lĩnh (bằng chữ): ${readVietnameseCurrency(totalNetPay)}.`;
  sheet.getCell(`A${wordsRowNum}`).font = {
    name: baseFontName,
    size: 10.5,
    bold: true,
    italic: true,
    color: { argb: "FF0F172A" },
  };

  const dateRowNum = wordsRowNum + 2;
  sheet.mergeCells(`S${dateRowNum}:Y${dateRowNum}`);
  sheet.getCell(`S${dateRowNum}`).value = formatViFormalDateLine();
  sheet.getCell(`S${dateRowNum}`).font = {
    name: baseFontName,
    size: 10,
    italic: true,
    color: { argb: "FF334155" },
  };
  sheet.getCell(`S${dateRowNum}`).alignment = { horizontal: "center" };

  const sigTitleRowNum = dateRowNum + 1;
  const sigSubRowNum = dateRowNum + 2;

  const sigBlocks: Array<[string, string, string]> = [
    [`B${sigTitleRowNum}:F${sigTitleRowNum}`, `B${sigSubRowNum}:F${sigSubRowNum}`, "NGƯỜI LẬP BIỂU"],
    [`K${sigTitleRowNum}:P${sigTitleRowNum}`, `K${sigSubRowNum}:P${sigSubRowNum}`, "KẾ TOÁN TRƯỞNG / HR"],
    [`T${sigTitleRowNum}:Y${sigTitleRowNum}`, `T${sigSubRowNum}:Y${sigSubRowNum}`, "GIÁM ĐỐC / LÃNH ĐẠO DUYỆT"],
  ];

  for (const [titleRange, subRange, label] of sigBlocks) {
    sheet.mergeCells(titleRange);
    const titleCell = sheet.getCell(titleRange.split(":")[0]!);
    titleCell.value = label;
    titleCell.font = { name: baseFontName, size: 10, bold: true, color: { argb: "FF0F172A" } };
    titleCell.alignment = { horizontal: "center" };

    sheet.mergeCells(subRange);
    const subCell = sheet.getCell(subRange.split(":")[0]!);
    subCell.value = label.includes("GIÁM ĐỐC")
      ? "(Ký, đóng dấu, ghi rõ họ tên)"
      : "(Ký, ghi rõ họ tên)";
    subCell.font = { name: baseFontName, size: 9.5, italic: true, color: { argb: "FF475569" } };
    subCell.alignment = { horizontal: "center" };
  }

  // Đặt độ rộng từng cột chuẩn hành chính
  COLUMN_WIDTHS.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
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

const CSV_HEADERS = HEADERS.slice(1); // Bỏ cột STT ở CSV máy đọc

export function buildPayrollCsvBuffer(rows: PayrollExportRow[]): Uint8Array {
  const lines = [
    CSV_HEADERS.map(escapeCsvField).join(","),
    ...rows.map((r, i) =>
      toSafeRowValues(i, r)
        .slice(1)
        .map(escapeCsvField)
        .join(","),
    ),
  ];
  // UTF-8 BOM để Excel trên Windows/iOS đọc đúng tiếng Việt có dấu
  const csvText = `\uFEFF${lines.join("\r\n")}`;
  return new TextEncoder().encode(csvText);
}
