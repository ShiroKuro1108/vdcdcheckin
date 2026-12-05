import { DEFAULT_TIMEZONE, type PayrollStatus } from "@chamcong/shared";

const DIGITS = [
  "không",
  "một",
  "hai",
  "ba",
  "bốn",
  "năm",
  "sáu",
  "bảy",
  "tám",
  "chín",
] as const;

const SCALES = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ"] as const;

function readThreeDigits(num: number, showZeroHundreds: boolean): string {
  const hundreds = Math.floor(num / 100);
  const tens = Math.floor((num % 100) / 10);
  const units = num % 10;
  const parts: string[] = [];

  if (hundreds > 0 || showZeroHundreds) {
    parts.push(`${DIGITS[hundreds]} trăm`);
  }

  if (tens > 1) {
    parts.push(`${DIGITS[tens]} mươi`);
    if (units === 1) parts.push("mốt");
    else if (units === 4) parts.push("tư");
    else if (units === 5) parts.push("lăm");
    else if (units > 0) parts.push(DIGITS[units]!);
  } else if (tens === 1) {
    parts.push("mười");
    if (units === 5) parts.push("lăm");
    else if (units > 0) parts.push(DIGITS[units]!);
  } else if (units > 0) {
    if (hundreds > 0 || showZeroHundreds) parts.push("lẻ");
    parts.push(DIGITS[units]!);
  }

  return parts.join(" ");
}

/**
 * Đọc số tiền VND thành chữ chuẩn văn bản hành chính Việt Nam.
 */
export function readVietnameseCurrency(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  if (rounded === 0) return "Không đồng";

  const groups: number[] = [];
  let remaining = rounded;
  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }

  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const val = groups[i] ?? 0;
    if (val === 0) continue;
    const showZeroHundreds = i < groups.length - 1;
    const text = readThreeDigits(val, showZeroHundreds);
    const scale = SCALES[i] ?? "";
    parts.push(scale ? `${text} ${scale}` : text);
  }

  const joined = `${amount < 0 ? "Âm " : ""}${parts.join(" ").trim()} đồng`;
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

export function formatViDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatViFormalDateLine(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const map = new Map(parts.map((p) => [p.type, p.value]));
  return `Ngày ${map.get("day") ?? ".."} tháng ${map.get("month") ?? ".."} năm ${map.get("year") ?? "...."}`;
}

export function formatVndNumber(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(amount));
}

export function formatPeriodStatusVi(status?: PayrollStatus | string | null): string {
  switch (status) {
    case "draft":
      return "Bản nháp (Chờ duyệt)";
    case "approved":
      return "Đã duyệt & Phát hành";
    case "paid_locked":
      return "Đã chốt & Khóa sổ";
    default:
      return "Đang lập";
  }
}

export function formatClassificationVi(classification: string): string {
  switch (classification) {
    case "full_day":
      return "Đủ công";
    case "half_day":
      return "Nửa công";
    case "paid_leave":
      return "Nghỉ có lương";
    case "unpaid_leave":
      return "Nghỉ không lương";
    case "holiday":
      return "Nghỉ lễ";
    case "weekly_off":
      return "Nghỉ hàng tuần";
    case "absent":
      return "Vắng mặt";
    default:
      return classification;
  }
}

export function formatCheckInModeVi(mode?: string): string {
  switch (mode) {
    case "branch":
      return "Tại chi nhánh";
    case "field":
      return "Hiện trường";
    case "wfh":
      return "WFH";
    default:
      return "—";
  }
}
