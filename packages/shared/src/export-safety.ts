const FORMULA_PREFIXES = new Set(["=", "+", "-", "@", "\t", "\r"]);

/**
 * Neutralizes spreadsheet formula injection (CSV/XLSX) when exporting user-supplied text.
 */
export function sanitizeSpreadsheetCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }
  const text = String(value);
  if (text.length === 0) {
    return "";
  }
  const firstChar = text.charAt(0);
  if (FORMULA_PREFIXES.has(firstChar)) {
    return `'${text}`;
  }
  return text;
}
