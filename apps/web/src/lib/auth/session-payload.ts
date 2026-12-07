import {
  requireAuth,
  resolveOptionalCookieUserId,
  type AuthContext,
} from "@/lib/auth/context";
import { ApiError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export interface AuthMePayload {
  ok: true;
  profile: AuthContext["profile"];
  employee: AuthContext["employee"];
  employeeOrg: {
    branchName: string | null;
    departmentName: string | null;
    shiftName: string | null;
    shiftWindow: string | null;
  } | null;
  managerScopes: AuthContext["managerScopes"];
  adminBranchIds: string[];
  adminBranches: Array<{ id: string; code: string; name: string }>;
  allowedBranchIds: string[];
}

export async function buildAuthMePayload(ctx: AuthContext): Promise<AuthMePayload> {
  const admin = createAdminClient();
  const emp = ctx.employee;

  const [
    activeBranchesRes,
    adminBranchesRes,
    extraBranchesRes,
    empBranchRes,
    empDeptRes,
    empShiftRes,
  ] = await Promise.all([
    ctx.profile.role === "superadmin"
      ? admin.from("branches").select("id").eq("is_active", true)
      : Promise.resolve({ data: null }),
    ctx.profile.role === "admin" && ctx.adminBranchIds.length > 0
      ? admin
          .from("branches")
          .select("id, code, name")
          .in("id", ctx.adminBranchIds)
          .order("code", { ascending: true })
      : Promise.resolve({ data: null }),
    emp && ctx.profile.role !== "superadmin"
      ? admin
          .from("employee_allowed_branches")
          .select("branch_id")
          .eq("employee_id", emp.id)
      : Promise.resolve({ data: null }),
    emp
      ? admin
          .from("branches")
          .select("name")
          .eq("id", emp.primary_branch_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    emp
      ? admin
          .from("departments")
          .select("name")
          .eq("id", emp.department_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    emp?.default_shift_id
      ? admin
          .from("shifts")
          .select("name, start_time, end_time")
          .eq("id", emp.default_shift_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  let allowedBranchIds: string[] = [];
  if (ctx.profile.role === "superadmin") {
    allowedBranchIds = (activeBranchesRes.data ?? []).map((b) => b.id as string);
  } else if (ctx.profile.role === "admin") {
    allowedBranchIds = Array.from(
      new Set([
        ...ctx.adminBranchIds,
        ...(emp ? [emp.primary_branch_id] : []),
        ...(extraBranchesRes.data ?? []).map((b) => b.branch_id as string),
      ]),
    );
  } else if (emp) {
    allowedBranchIds = Array.from(
      new Set([
        emp.primary_branch_id,
        ...(extraBranchesRes.data ?? []).map((b) => b.branch_id as string),
      ]),
    );
  }

  const adminBranches =
    ctx.profile.role === "admin" && ctx.adminBranchIds.length > 0
      ? ((adminBranchesRes.data ?? []) as Array<{ id: string; code: string; name: string }>)
      : [];

  const sh = empShiftRes.data as
    | { name?: string; start_time?: string; end_time?: string }
    | null
    | undefined;
  const employeeOrg = emp
    ? {
        branchName:
          ((empBranchRes.data as { name?: string } | null)?.name as string | undefined) ?? null,
        departmentName:
          ((empDeptRes.data as { name?: string } | null)?.name as string | undefined) ?? null,
        shiftName: sh?.name ?? null,
        shiftWindow: sh
          ? `${String(sh.start_time).slice(0, 5)} – ${String(sh.end_time).slice(0, 5)}`
          : null,
      }
    : null;

  return {
    ok: true,
    profile: ctx.profile,
    employee: ctx.employee,
    employeeOrg,
    managerScopes: ctx.managerScopes,
    adminBranchIds: ctx.adminBranchIds,
    adminBranches,
    allowedBranchIds,
  };
}

export type ServerSessionResult =
  | { status: "ok"; payload: AuthMePayload }
  | { status: "unauthenticated" }
  | { status: "must_change_password" }
  | { status: "error"; message: string };

export async function getServerSessionSnapshot(): Promise<ServerSessionResult> {
  try {
    const userId = await resolveOptionalCookieUserId();
    if (!userId) {
      return { status: "unauthenticated" };
    }
    const ctx = await requireAuth(undefined, { allowPasswordResetPending: true });
    if (ctx.profile.must_change_password) {
      return { status: "must_change_password" };
    }
    const payload = await buildAuthMePayload(ctx);
    return { status: "ok", payload };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        return { status: "unauthenticated" };
      }
      if (err.code === "MUST_CHANGE_PASSWORD") {
        return { status: "must_change_password" };
      }
      return { status: "error", message: err.message };
    }
    return { status: "unauthenticated" };
  }
}
