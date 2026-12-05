import { DEFAULT_LOCALE, DEFAULT_TIMEZONE } from "./constants";

/**
 * Returns YYYY-MM-DD in the target IANA timezone (defaults to Asia/Ho_Chi_Minh).
 */
export function formatWorkDate(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * Formats a timestamp in Vietnamese readable form for watermarks and UI display.
 */
export function formatVietnamDateTime(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  return new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}
