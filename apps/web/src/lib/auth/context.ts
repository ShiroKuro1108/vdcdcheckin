import type { EmployeeSummary, UserProfile, UserRole } from "@chamcong/shared";
import { getServerEnv } from "@/lib/env";
import { ApiError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface ManagerScope {
  id: string;
  branch_id: string | null;
  department_id: string | null;
  can_view_payroll: boolean;
}

export interface AuthContext {
  userId: string;
  profile: UserProfile;
  employee: EmployeeSummary | null;
  managerScopes: ManagerScope[];
  adminBranchIds: string[];
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

async function resolveUserIdFromClaimsOrUser(request?: Request): Promise<string> {
  const admin = createAdminClient();
  const bearerToken = request ? extractBearerToken(request) : null;

  if (bearerToken) {
    const { data: claimsData, error: claimsErr } = await admin.auth.getClaims(bearerToken);
    const sub = claimsData?.claims?.sub;
    if (claimsErr || typeof sub !== "string" || !sub) {
      throw new ApiError(401, "UNAUTHORIZED", "Mã truy cập không hợp lệ hoặc đã hết hạn.");
    }
    return sub;
  }

  const serverClient = await createClient();
  const { data: sessionData } = await serverClient.auth.getSession();
  const cookieAccessToken = sessionData?.session?.access_token;

  if (cookieAccessToken) {
    const { data: claimsData, error: claimsErr } = await admin.auth.getClaims(cookieAccessToken);
    const sub = claimsData?.claims?.sub;
    if (!claimsErr && typeof sub === "string" && sub) {
      return sub;
    }
  }

  const { data, error } = await serverClient.auth.getUser();
  if (error || !data.user) {
    throw new ApiError(401, "UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.");
  }
  return data.user.id;
}

export async function resolveOptionalCookieUserId(): Promise<string | null> {
  try {
    const env = getServerEnv();
    if (!env.supabaseConfigured || !env.supabaseAdminConfigured) {
      return null;
    }
    return await resolveUserIdFromClaimsOrUser();
  } catch {
    return null;
  }
}

/**
 * Xác thực kép hỗ trợ đồng thời HTTP-only Cookie (Web / Mobile Web)
 * và Authorization: Bearer <JWT> (Mobile App Expo tương lai).
 * Ưu tiên kiểm tra chữ ký JWT cục bộ bằng JWKS cache (getClaims) + 1 đợt truy vấn song song.
 */
export async function requireAuth(
  request?: Request,
  options?: { allowPasswordResetPending?: boolean },
): Promise<AuthContext> {
  const env = getServerEnv();
  if (!env.supabaseAdminConfigured) {
    throw new ApiError(
      503,
      "SUPABASE_NOT_CONFIGURED",
      "Hệ thống chưa cấu hình biến môi trường Supabase.",
    );
  }

  const admin = createAdminClient();
  const userId = await resolveUserIdFromClaimsOrUser(request);

  const [profileRes, employeeRes, branchScopesRes] = await Promise.all([
    admin
      .from("user_profiles")
      .select("id, email, role, is_active, must_change_password")
      .eq("id", userId)
      .maybeSingle<UserProfile>(),
    admin
      .from("employees")
      .select(
        "id, user_id, employee_code, full_name, phone, work_email, primary_branch_id, department_id, job_title, direct_manager_id, default_shift_id, can_field_check_in, can_wfh_check_in, field_auto_approve, employment_status, manager_scopes(id, branch_id, department_id, can_view_payroll)",
      )
      .eq("user_id", userId)
      .maybeSingle<EmployeeSummary & { manager_scopes?: ManagerScope[] | null }>(),
    admin
      .from("admin_branch_scopes")
      .select("branch_id")
      .eq("user_id", userId),
  ]);

  const { data: profile, error: profileErr } = profileRes;

  if (profileErr || !profile) {
    throw new ApiError(403, "PROFILE_NOT_FOUND", "Không tìm thấy hồ sơ tài khoản nội bộ.");
  }

  if (!profile.is_active) {
    throw new ApiError(403, "ACCOUNT_LOCKED", "Tài khoản của bạn đã bị khóa tạm thời.");
  }

  if (profile.must_change_password && !options?.allowPasswordResetPending) {
    throw new ApiError(
      403,
      "MUST_CHANGE_PASSWORD",
      "Bạn cần đổi mật khẩu lần đầu trước khi sử dụng chức năng này.",
    );
  }

  const rawEmployee = employeeRes.data;
  let employee: EmployeeSummary | null = null;
  let managerScopes: ManagerScope[] = [];

  if (rawEmployee) {
    const { manager_scopes: rawScopes, ...empFields } = rawEmployee;
    if (empFields.employment_status !== "active") {
      throw new ApiError(
        403,
        "EMPLOYEE_INACTIVE",
        "Hồ sơ nhân sự hiện không ở trạng thái đang làm việc.",
      );
    }
    employee = empFields;
    if (profile.role === "manager") {
      managerScopes = Array.isArray(rawScopes) ? rawScopes : [];
    }
  }

  let adminBranchIds: string[] = [];
  if (profile.role === "admin" && !branchScopesRes.error && branchScopesRes.data) {
    adminBranchIds = Array.from(
      new Set(branchScopesRes.data.map((s) => s.branch_id as string)),
    );
  }

  return {
    userId,
    profile,
    employee,
    managerScopes,
    adminBranchIds,
  };
}

export function requireEmployee(ctx: AuthContext): EmployeeSummary {
  if (!ctx.employee) {
    throw new ApiError(403, "NO_EMPLOYEE_RECORD", "Tài khoản chưa gắn với hồ sơ nhân sự.");
  }
  return ctx.employee;
}

export function requireRole(ctx: AuthContext, allowed: readonly UserRole[]) {
  if (!allowed.includes(ctx.profile.role)) {
    throw new ApiError(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này.");
  }
}

export function isSuperAdmin(ctx: AuthContext): boolean {
  return ctx.profile.role === "superadmin";
}

export function requireBranchAccess(ctx: AuthContext, branchId: string | null | undefined): string {
  if (!branchId) {
    if (isSuperAdmin(ctx)) {
      throw new ApiError(400, "MISSING_BRANCH_ID", "Vui lòng chọn chi nhánh / doanh nghiệp.");
    }
    throw new ApiError(403, "FORBIDDEN", "Tài khoản Admin không được thao tác dữ liệu toàn hệ thống.");
  }
  if (isSuperAdmin(ctx)) {
    return branchId;
  }
  if (ctx.profile.role === "admin" && ctx.adminBranchIds.includes(branchId)) {
    return branchId;
  }
  throw new ApiError(
    403,
    "BRANCH_FORBIDDEN",
    "Bạn chỉ được quản lý và thao tác trong phạm vi chi nhánh được phân công.",
  );
}

export function resolveBranchScopeForWrite(
  ctx: AuthContext,
  requestedBranchId?: string | null,
): string | null {
  if (isSuperAdmin(ctx)) {
    return requestedBranchId ?? null;
  }
  if (ctx.profile.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này.");
  }
  if (ctx.adminBranchIds.length === 0) {
    throw new ApiError(
      403,
      "NO_BRANCH_SCOPE",
      "Tài khoản Admin chưa được Superadmin phân công chi nhánh quản lý.",
    );
  }
  if (requestedBranchId) {
    return requireBranchAccess(ctx, requestedBranchId);
  }
  if (ctx.adminBranchIds.length === 1) {
    return ctx.adminBranchIds[0] ?? null;
  }
  throw new ApiError(
    400,
    "BRANCH_SELECTION_REQUIRED",
    "Bạn phụ trách nhiều chi nhánh; vui lòng chọn cụ thể chi nhánh thao tác.",
  );
}

export async function canManageEmployee(
  ctx: AuthContext,
  targetEmployeeId: string,
): Promise<boolean> {
  if (ctx.profile.role === "superadmin") {
    return true;
  }
  if (ctx.profile.role === "admin") {
    if (ctx.adminBranchIds.length === 0) return false;
    const admin = createAdminClient();
    const { data: target } = await admin
      .from("employees")
      .select("primary_branch_id")
      .eq("id", targetEmployeeId)
      .maybeSingle<{ primary_branch_id: string }>();
    return Boolean(target && ctx.adminBranchIds.includes(target.primary_branch_id));
  }
  if (ctx.profile.role !== "manager" || !ctx.employee) {
    return false;
  }

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("employees")
    .select("id, primary_branch_id, department_id, direct_manager_id")
    .eq("id", targetEmployeeId)
    .maybeSingle<{
      id: string;
      primary_branch_id: string;
      department_id: string;
      direct_manager_id: string | null;
    }>();

  if (!target) return false;
  if (target.direct_manager_id === ctx.employee.id) return true;

  return ctx.managerScopes.some(
    (s) =>
      (s.branch_id === null || s.branch_id === target.primary_branch_id) &&
      (s.department_id === null || s.department_id === target.department_id),
  );
}

export function isOwnedEmployeePhotoPath(
  photoPath: string | null | undefined,
  employeeId: string,
): boolean {
  if (!photoPath || !employeeId) return false;
  if (
    photoPath.includes("..") ||
    photoPath.includes("\\") ||
    photoPath.includes("//") ||
    photoPath.includes("\0")
  ) {
    return false;
  }
  const safePattern = /^[0-9a-f-]{36}\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_.-]+$/i;
  if (!safePattern.test(photoPath)) return false;
  return photoPath.startsWith(`${employeeId}/`);
}

export async function canViewEmployeePayroll(
  ctx: AuthContext,
  targetEmployeeId: string,
): Promise<boolean> {
  if (ctx.profile.role === "superadmin") return true;
  if (ctx.employee?.id === targetEmployeeId) return true;
  if (ctx.profile.role === "admin") {
    if (ctx.adminBranchIds.length === 0) return false;
    const admin = createAdminClient();
    const { data: target } = await admin
      .from("employees")
      .select("primary_branch_id")
      .eq("id", targetEmployeeId)
      .maybeSingle<{ primary_branch_id: string }>();
    return Boolean(target && ctx.adminBranchIds.includes(target.primary_branch_id));
  }
  if (ctx.profile.role !== "manager" || !ctx.employee) return false;

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("employees")
    .select("id, primary_branch_id, department_id")
    .eq("id", targetEmployeeId)
    .maybeSingle<{
      id: string;
      primary_branch_id: string;
      department_id: string;
    }>();

  if (!target) return false;

  return ctx.managerScopes.some(
    (s) =>
      s.can_view_payroll &&
      (s.branch_id === null || s.branch_id === target.primary_branch_id) &&
      (s.department_id === null || s.department_id === target.department_id),
  );
}
