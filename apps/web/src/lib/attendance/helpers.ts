import type { CompanySettings, Shift } from "@chamcong/shared";
import { ApiError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getCompanySettings(): Promise<CompanySettings> {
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
  return data;
}

export async function resolveShiftForEmployee(
  employeeId: string,
  defaultShiftId: string | null,
  workDate: string,
): Promise<Shift> {
  const admin = createAdminClient();
  const weekday = new Date(`${workDate}T00:00:00Z`).getUTCDay();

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
    if (shift) return shift;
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

  return fallbackShift;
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
