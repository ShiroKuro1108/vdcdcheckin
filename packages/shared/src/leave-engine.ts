import type { LeaveDurationType } from "./constants";

function parseUtcDate(dateStr: string): Date {
  const [y = 1970, m = 1, d = 1] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addUtcDays(dateStr: string, days: number): string {
  const dt = parseUtcDate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcDate(dt);
}

export function enumerateDateRange(startDate: string, endDate: string): string[] {
  if (endDate < startDate) {
    return [];
  }
  const dates: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = addUtcDays(cursor, 1);
  }
  return dates;
}

export function getWeekdayUtc(dateStr: string): number {
  return parseUtcDate(dateStr).getUTCDay();
}

export function isNonWorkingDate(
  dateStr: string,
  weeklyOffDays: readonly number[],
  holidayDates: ReadonlySet<string>,
): boolean {
  return weeklyOffDays.includes(getWeekdayUtc(dateStr)) || holidayDates.has(dateStr);
}

export interface DeductedLeaveInput {
  startDate: string;
  endDate: string;
  durationType: LeaveDurationType;
  weeklyOffDays: readonly number[];
  holidayDates: readonly string[];
}

export function calculateDeductedLeaveDays(input: DeductedLeaveInput): number {
  const holidaySet = new Set(input.holidayDates);

  if (input.durationType !== "full_day") {
    if (input.startDate !== input.endDate) {
      throw new Error("Nghỉ nửa ngày chỉ áp dụng trong cùng một ngày.");
    }
    return isNonWorkingDate(input.startDate, input.weeklyOffDays, holidaySet)
      ? 0
      : 0.5;
  }

  const allDays = enumerateDateRange(input.startDate, input.endDate);
  let workingDays = 0;
  for (const day of allDays) {
    if (!isNonWorkingDate(day, input.weeklyOffDays, holidaySet)) {
      workingDays += 1;
    }
  }
  return workingDays;
}

export interface SandwichSpan {
  startDate: string;
  endDate: string;
  deductedDays: number;
}

export interface SandwichRuleInput {
  startDate: string;
  endDate: string;
  adjacentApprovedRanges: ReadonlyArray<{ startDate: string; endDate: string }>;
  weeklyOffDays: readonly number[];
  holidayDates: readonly string[];
  enableSandwichRule: boolean;
}

/**
 * Computes non-working day spans (weekends/holidays) sandwiched between leave days.
 * Handles both internal gaps inside a multi-day request and bridge gaps adjacent to
 * previously approved leave requests.
 */
export function computeSandwichSpans(input: SandwichRuleInput): SandwichSpan[] {
  if (!input.enableSandwichRule) {
    return [];
  }

  const holidaySet = new Set(input.holidayDates);
  const approvedWorkingDays = new Set<string>();
  for (const range of input.adjacentApprovedRanges) {
    for (const day of enumerateDateRange(range.startDate, range.endDate)) {
      if (!isNonWorkingDate(day, input.weeklyOffDays, holidaySet)) {
        approvedWorkingDays.add(day);
      }
    }
  }

  const currentWorkingDays = enumerateDateRange(input.startDate, input.endDate).filter(
    (d) => !isNonWorkingDate(d, input.weeklyOffDays, holidaySet),
  );
  if (currentWorkingDays.length === 0) {
    return [];
  }

  const sandwichDates = new Set<string>();

  // 1. Khoảng ngày nghỉ xen kẽ bên trong đơn hiện tại
  const firstCurrent = currentWorkingDays[0]!;
  const lastCurrent = currentWorkingDays[currentWorkingDays.length - 1]!;
  for (const day of enumerateDateRange(firstCurrent, lastCurrent)) {
    if (isNonWorkingDate(day, input.weeklyOffDays, holidaySet)) {
      sandwichDates.add(day);
    }
  }

  // 2. Khoảng ngày nghỉ kẹp ngay trước đơn (tối đa 10 ngày) chạm đơn đã duyệt trước đó
  const beforeCandidates: string[] = [];
  let cursorBefore = addUtcDays(firstCurrent, -1);
  for (let i = 0; i < 10; i++) {
    if (isNonWorkingDate(cursorBefore, input.weeklyOffDays, holidaySet)) {
      beforeCandidates.push(cursorBefore);
      cursorBefore = addUtcDays(cursorBefore, -1);
    } else {
      if (approvedWorkingDays.has(cursorBefore)) {
        for (const d of beforeCandidates) {
          sandwichDates.add(d);
        }
      }
      break;
    }
  }

  // 3. Khoảng ngày nghỉ kẹp ngay sau đơn (tối đa 10 ngày) chạm đơn đã duyệt sau đó
  const afterCandidates: string[] = [];
  let cursorAfter = addUtcDays(lastCurrent, 1);
  for (let i = 0; i < 10; i++) {
    if (isNonWorkingDate(cursorAfter, input.weeklyOffDays, holidaySet)) {
      afterCandidates.push(cursorAfter);
      cursorAfter = addUtcDays(cursorAfter, 1);
    } else {
      if (approvedWorkingDays.has(cursorAfter)) {
        for (const d of afterCandidates) {
          sandwichDates.add(d);
        }
      }
      break;
    }
  }

  const sorted = Array.from(sandwichDates).sort();
  if (sorted.length === 0) {
    return [];
  }

  const spans: SandwichSpan[] = [];
  let spanStart = sorted[0]!;
  let spanEnd = sorted[0]!;
  let count = 1;

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i]!;
    if (current === addUtcDays(spanEnd, 1)) {
      spanEnd = current;
      count += 1;
    } else {
      spans.push({ startDate: spanStart, endDate: spanEnd, deductedDays: count });
      spanStart = current;
      spanEnd = current;
      count = 1;
    }
  }
  spans.push({ startDate: spanStart, endDate: spanEnd, deductedDays: count });
  return spans;
}
