import type { CompanySettings, Shift } from "@chamcong/shared";
import { ApiError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const SETTINGS_CACHE_TTL_MS = 30_000;
let cachedSettings: { value: CompanySettings; expiresAt: number } | null = null;

export function invalidateCompanySettingsCache(): void {
  cachedSettings = null;
}

export async function getCompanySettings(): Promise<CompanySettings> {
  const now = Date.now();
  if (cachedSettings && cachedSettings.expiresAt > now) {
    return cachedSettings.value;
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("company_settings")
    .select("*")
    .eq("singleton_key", true)
    .maybeSingle<CompanySettings>();

  if (error || !data) {
    throw new ApiError(
      500,
      "COMPANY_SETTINGS_MISSING",
      "Chưa thiết lập cấu hình doanh nghiệp.",
    );
  }
  cachedSettings = { value: data, expiresAt: now + SETTINGS_CACHE_TTL_MS };
  return data;
}

export async function applyBranchOverridesToShift(
  shift: Shift,
  branchId?: string | null,
): Promise<Shift> {
  if (!branchId) return shift;
  const admin = createAdminClient();
  const { data: branch } = await admin
    .from("branches")
    .select("full_day_hours_threshold, half_day_hours_threshold, late_grace_minutes")
    .eq("id", branchId)
    .maybeSingle<{
      full_day_hours_threshold: number | null;
      half_day_hours_threshold: number | null;
      late_grace_minutes: number | null;
    }>();

  if (!branch) return shift;

  return {
    ...shift,
    full_day_hours_threshold:
      branch.full_day_hours_threshold !== null && branch.full_day_hours_threshold !== undefined
        ? Number(branch.full_day_hours_threshold)
        : shift.full_day_hours_threshold,
    half_day_hours_threshold:
      branch.half_day_hours_threshold !== null && branch.half_day_hours_threshold !== undefined
        ? Number(branch.half_day_hours_threshold)
        : shift.half_day_hours_threshold,
    late_grace_minutes:
      branch.late_grace_minutes !== null && branch.late_grace_minutes !== undefined
        ? Number(branch.late_grace_minutes)
        : shift.late_grace_minutes,
  };
}

export async function resolveShiftForEmployee(
  employeeId: string,
  defaultShiftId: string | null,
  workDate: string,
  primaryBranchId?: string | null,
): Promise<Shift> {
  const admin = createAdminClient();
  const weekday = new Date(`${workDate}T00:00:00Z`).getUTCDay();

  let resolvedBranchId = primaryBranchId ?? null;
  if (!resolvedBranchId) {
    const { data: emp } = await admin
      .from("employees")
      .select("primary_branch_id")
      .eq("id", employeeId)
      .maybeSingle<{ primary_branch_id: string }>();
    resolvedBranchId = emp?.primary_branch_id ?? null;
  }

  const { data: assignments } = await admin
    .from("employee_shift_assignments")
    .select("shift_id, weekday, effective_from")
    .eq("employee_id", employeeId)
    .lte("effective_from", workDate)
    .or(`effective_to.is.null,effective_to.gte.${workDate}`)
    .order("effective_from", { ascending: false });

  const matched =
    assignments?.find((a) => a.weekday === weekday) ??
    assignments?.find((a) => a.weekday === null);

  const shiftId = matched?.shift_id ?? defaultShiftId;
  if (shiftId) {
    const { data: shift } = await admin
      .from("shifts")
      .select("*")
      .eq("id", shiftId)
      .eq("is_active", true)
      .maybeSingle<Shift>();
    if (shift) return applyBranchOverridesToShift(shift, resolvedBranchId);
  }

  if (resolvedBranchId) {
    const { data: branchShift } = await admin
      .from("shifts")
      .select("*")
      .eq("branch_id", resolvedBranchId)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle<Shift>();
    if (branchShift) return applyBranchOverridesToShift(branchShift, resolvedBranchId);
  }

  const { data: fallbackShift } = await admin
    .from("shifts")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<Shift>();

  if (!fallbackShift) {
    throw new ApiError(500, "NO_ACTIVE_SHIFT", "Chưa có ca làm việc hoạt động.");
  }

  return applyBranchOverridesToShift(fallbackShift, resolvedBranchId);
}

export async function resolveShiftByIdWithBranch(params: {
  shiftId: string | null;
  employeeId: string;
  defaultShiftId: string | null;
  workDate: string;
  primaryBranchId?: string | null;
}): Promise<Shift> {
  if (params.shiftId) {
    const admin = createAdminClient();
    const { data: foundShift } = await admin
      .from("shifts")
      .select("*")
      .eq("id", params.shiftId)
      .maybeSingle<Shift>();
    if (foundShift) {
      return applyBranchOverridesToShift(foundShift, params.primaryBranchId);
    }
  }
  return resolveShiftForEmployee(
    params.employeeId,
    params.defaultShiftId,
    params.workDate,
    params.primaryBranchId,
  );
}

export async function getApproverUserIdsForEmployee(
  employeeId: string,
): Promise<string[]> {
  const admin = createAdminClient();
  const { data: emp } = await admin
    .from("employees")
    .select("primary_branch_id, department_id, direct_manager_id")
    .eq("id", employeeId)
    .maybeSingle<{
      primary_branch_id: string;
      department_id: string;
      direct_manager_id: string | null;
    }>();

  const userIds = new Set<string>();

  if (emp) {
    const { data: branchScopes } = await admin
      .from("admin_branch_scopes")
      .select("user_id")
      .eq("branch_id", emp.primary_branch_id);

    const adminIds = (branchScopes ?? []).map((s) => s.user_id as string);
    if (adminIds.length > 0) {
      const { data: activeAdmins } = await admin
        .from("user_profiles")
        .select("id")
        .in("id", adminIds)
        .eq("role", "admin")
        .eq("is_active", true);
      for (const a of activeAdmins ?? []) {
        userIds.add(a.id);
      }
    }
  }

  if (emp?.direct_manager_id) {
    const { data: mgr } = await admin
      .from("employees")
      .select("user_id")
      .eq("id", emp.direct_manager_id)
      .maybeSingle<{ user_id: string | null }>();
    if (mgr?.user_id) userIds.add(mgr.user_id);
  }

  if (emp) {
    const { data: scopes } = await admin
      .from("manager_scopes")
      .select("employee_id, branch_id, department_id");
    const matchingMgrIds = (scopes ?? [])
      .filter(
        (s) =>
          (s.branch_id === null || s.branch_id === emp.primary_branch_id) &&
          (s.department_id === null || s.department_id === emp.department_id),
      )
      .map((s) => s.employee_id);

    if (matchingMgrIds.length > 0) {
      const { data: mgrUsers } = await admin
        .from("employees")
        .select("user_id")
        .in("id", matchingMgrIds);
      for (const m of mgrUsers ?? []) {
        if (m.user_id) userIds.add(m.user_id);
      }
    }
  }

  return Array.from(userIds);
}

/**
 * Resolves per-branch billing/workday rules and checks whether `workDate` is a regular working day.
 */
export async function resolveBranchWorkdayRules(params: {
  branchId: string;
  workDate: string;
  weeklyOffDays: readonly number[];
  shiftWeeklyOffDays?: readonly number[];
}) {
  const admin = createAdminClient();
  const [{ data: branch }, { data: holiday }] = await Promise.all([
    admin
      .from("branches")
      .select("payroll_calculation_mode, auto_full_day_on_working_day")
      .eq("id", params.branchId)
      .maybeSingle<{
        payroll_calculation_mode: string | null;
        auto_full_day_on_working_day: boolean | null;
      }>(),
    admin
      .from("holidays")
      .select("id")
      .eq("holiday_date", params.workDate)
      .or(`branch_id.is.null,branch_id.eq.${params.branchId}`)
      .limit(1)
      .maybeSingle(),
  ]);

  const effectiveOffDays =
    params.shiftWeeklyOffDays && params.shiftWeeklyOffDays.length > 0
      ? params.shiftWeeklyOffDays
      : params.weeklyOffDays;
  const weekday = new Date(`${params.workDate}T00:00:00Z`).getUTCDay();
  const isWeeklyOff = effectiveOffDays.includes(weekday);
  const isHoliday = Boolean(holiday);
  const calcMode = branch?.payroll_calculation_mode ?? "daily";
  const autoFullDayOnWorkingDay =
    calcMode === "daily" && (branch?.auto_full_day_on_working_day ?? true);

  return {
    isWorkingDay: !isWeeklyOff && !isHoliday,
    autoFullDayOnWorkingDay,
  };
}
