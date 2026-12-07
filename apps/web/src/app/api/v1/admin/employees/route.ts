import { randomBytes } from "node:crypto";
import { adminEmployeeCreateSchema, USER_ROLES } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireBranchAccess, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const employeeCreatePayloadSchema = adminEmployeeCreateSchema.extend({
  allowedBranchIds: z.array(z.string().uuid()).optional(),
});

const employeePatchSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().trim().min(2).max(150).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  role: z.enum(USER_ROLES).optional(),
  isActiveAccount: z.boolean().optional(),
  employmentStatus: z.enum(["active", "suspended", "resigned"]).optional(),
  primaryBranchId: z.string().uuid().optional(),
  allowedBranchIds: z.array(z.string().uuid()).optional(),
  departmentId: z.string().uuid().optional(),
  defaultShiftId: z.string().uuid().nullable().optional(),
  canFieldCheckIn: z.boolean().optional(),
  canWfhCheckIn: z.boolean().optional(),
  fieldAutoApprove: z.boolean().optional(),
  baseSalary: z.number().min(0).optional(),
  fixedAllowance: z.number().min(0).optional(),
  fieldAllowancePerDay: z.number().min(0).optional(),
  overtimeHourlyRate: z.number().min(0).optional(),
});

function generateTemporaryPassword(): string {
  return `Tmp@${randomBytes(6).toString("hex")}1A`;
}

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin", "manager"]);
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const branchFilter = searchParams.get("branchId");

    if (ctx.profile.role === "admin" && ctx.adminBranchIds.length === 0) {
      return NextResponse.json({ ok: true, items: [] });
    }

    let query = admin
      .from("employees")
      .select(
        "*, user_profiles(role, is_active, must_change_password), branches!employees_primary_branch_id_fkey(id, code, name), departments!employees_department_id_fkey(id, code, name), employee_allowed_branches(branch_id)",
      )
      .order("employee_code", { ascending: true });

    if (branchFilter) {
      if (ctx.profile.role === "admin" && !ctx.adminBranchIds.includes(branchFilter)) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.eq("primary_branch_id", branchFilter);
    } else if (ctx.profile.role === "admin") {
      query = query.in("primary_branch_id", ctx.adminBranchIds);
    }

    const { data: employees, error } = await query;
    if (error) throw new ApiError(500, "EMPLOYEE_QUERY_FAILED", error.message);

    const rows = (employees ?? []).filter((emp) => {
      const empRole = (emp.user_profiles as { role?: string } | null)?.role;
      if (ctx.profile.role === "superadmin") return true;
      if (ctx.profile.role === "admin") {
        // Admin chi nhánh không thấy tài khoản Superadmin
        if (empRole === "superadmin") return false;
        return ctx.adminBranchIds.includes(emp.primary_branch_id as string);
      }
      if (emp.id === ctx.employee?.id || emp.direct_manager_id === ctx.employee?.id) {
        return true;
      }
      return ctx.managerScopes.some(
        (s) =>
          (s.branch_id === null || s.branch_id === emp.primary_branch_id) &&
          (s.department_id === null || s.department_id === emp.department_id),
      );
    });

    if (ctx.profile.role === "superadmin" || ctx.profile.role === "admin") {
      const empIds = rows.map((r) => r.id as string);
      const { data: comps } =
        empIds.length > 0
          ? await admin.from("employee_compensation").select("*").in("employee_id", empIds)
          : { data: [] };
      const compMap = new Map((comps ?? []).map((c) => [c.employee_id as string, c]));
      return NextResponse.json({
        ok: true,
        items: rows.map((r) => ({
          ...r,
          compensation: compMap.get(r.id as string) ?? null,
        })),
      });
    }

    return NextResponse.json({ ok: true, items: rows });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const body = await parseJsonBody(request, employeeCreatePayloadSchema);
    const admin = createAdminClient();

    if (body.role === "superadmin") {
      throw new ApiError(403, "FORBIDDEN", "Không được cấp tài khoản Superadmin từ màn hình này.");
    }
    if (ctx.profile.role === "admin") {
      if (body.role === "admin") {
        throw new ApiError(
          403,
          "ONLY_SUPERADMIN_CAN_CREATE_ADMIN",
          "Chỉ Superadmin mới có quyền cấp tài khoản Admin chi nhánh.",
        );
      }
      requireBranchAccess(ctx, body.primaryBranchId);
      const invalidExtra = (body.allowedBranchIds ?? []).find(
        (bid) => !ctx.adminBranchIds.includes(bid),
      );
      if (invalidExtra) {
        throw new ApiError(
          403,
          "BRANCH_FORBIDDEN",
          "Không được phân công nhân sự sang chi nhánh ngoài phạm vi quản lý.",
        );
      }
      const { data: deptRow } = await admin
        .from("departments")
        .select("branch_id")
        .eq("id", body.departmentId)
        .maybeSingle();
      if (deptRow?.branch_id && !ctx.adminBranchIds.includes(deptRow.branch_id)) {
        throw new ApiError(
          403,
          "BRANCH_FORBIDDEN",
          "Phòng ban được chọn thuộc chi nhánh khác.",
        );
      }
    }

    const tempPassword = body.temporaryPassword || generateTemporaryPassword();

    const { data: authData, error: authErr } = await admin.auth.admin.createUser({
      email: body.email,
      password: tempPassword,
      email_confirm: true,
    });

    if (authErr || !authData.user) {
      throw new ApiError(
        409,
        "AUTH_CREATE_FAILED",
        authErr?.message || "Không thể tạo tài khoản Auth (email có thể đã tồn tại).",
      );
    }

    const userId = authData.user.id;

    const { error: profileErr } = await admin.from("user_profiles").insert({
      id: userId,
      email: body.email.toLowerCase(),
      role: body.role,
      is_active: true,
      must_change_password: true,
    });

    if (profileErr) {
      await admin.auth.admin.deleteUser(userId);
      throw new ApiError(409, "PROFILE_CREATE_FAILED", profileErr.message);
    }

    const { data: employee, error: empErr } = await admin
      .from("employees")
      .insert({
        user_id: userId,
        employee_code: body.employeeCode,
        full_name: body.fullName,
        phone: body.phone ?? null,
        work_email: body.email.toLowerCase(),
        primary_branch_id: body.primaryBranchId,
        department_id: body.departmentId,
        job_title: body.jobTitle ?? null,
        default_shift_id: body.defaultShiftId ?? null,
        can_field_check_in: body.canFieldCheckIn,
        can_wfh_check_in: body.canWfhCheckIn,
        field_auto_approve: body.fieldAutoApprove,
      })
      .select("*")
      .single();

    if (empErr || !employee) {
      await admin.auth.admin.deleteUser(userId);
      throw new ApiError(409, "EMPLOYEE_CREATE_FAILED", empErr?.message || "Lỗi tạo hồ sơ.");
    }

    const extraBranches = (body.allowedBranchIds ?? []).filter(
      (bid) => bid !== body.primaryBranchId,
    );
    if (extraBranches.length > 0) {
      await admin.from("employee_allowed_branches").insert(
        extraBranches.map((branch_id) => ({
          employee_id: employee.id,
          branch_id,
        })),
      );
    }

    const { data: branchDefaults } = await admin
      .from("branches")
      .select("default_field_allowance_per_day, default_overtime_hourly_rate")
      .eq("id", body.primaryBranchId)
      .maybeSingle<{
        default_field_allowance_per_day: number | null;
        default_overtime_hourly_rate: number | null;
      }>();

    await admin.from("employee_compensation").insert({
      employee_id: employee.id,
      base_salary: body.baseSalary,
      fixed_allowance: body.fixedAllowance,
      field_allowance_per_day:
        body.fieldAllowancePerDay ?? Number(branchDefaults?.default_field_allowance_per_day ?? 0),
      overtime_hourly_rate:
        body.overtimeHourlyRate ?? Number(branchDefaults?.default_overtime_hourly_rate ?? 0),
    });

    const currentYear = new Date().getUTCFullYear();
    await admin.from("leave_balances").insert({
      employee_id: employee.id,
      year: currentYear,
      leave_type: "annual",
      entitled_days: 12,
      carried_over_days: 0,
      used_days: 0,
      pending_days: 0,
    });

    if (body.role === "admin") {
      await admin.from("admin_branch_scopes").upsert(
        Array.from(new Set([body.primaryBranchId, ...(body.allowedBranchIds ?? [])])).map(
          (branch_id) => ({ user_id: userId, branch_id }),
        ),
        { onConflict: "user_id,branch_id" },
      );
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: body.primaryBranchId,
      action: "EMPLOYEE_PROVISION",
      entityType: "employees",
      entityId: employee.id,
      afterData: {
        employeeCode: employee.employee_code,
        role: body.role,
        branchId: body.primaryBranchId,
        departmentId: body.departmentId,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        employee,
        temporaryPassword: tempPassword,
      },
      { status: 201 },
    );
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const body = await parseJsonBody(request, employeePatchSchema);
    const admin = createAdminClient();

    const { data: current } = await admin
      .from("employees")
      .select("*, user_profiles(role)")
      .eq("id", body.id)
      .maybeSingle();

    if (!current) {
      throw new ApiError(404, "EMPLOYEE_NOT_FOUND", "Không tìm thấy nhân sự.");
    }

    const currentRole = (current.user_profiles as { role?: string } | null)?.role;
    if (body.role === "superadmin" || (currentRole === "superadmin" && ctx.profile.role !== "superadmin")) {
      throw new ApiError(403, "FORBIDDEN", "Không được phép chỉnh sửa tài khoản Superadmin.");
    }

    let existingExtraBranchIds: string[] = [];
    if (body.allowedBranchIds !== undefined) {
      const { data: currentExtras } = await admin
        .from("employee_allowed_branches")
        .select("branch_id")
        .eq("employee_id", body.id);
      existingExtraBranchIds = (currentExtras ?? []).map(
        (row) => row.branch_id as string,
      );
    }

    if (ctx.profile.role === "admin") {
      requireBranchAccess(ctx, current.primary_branch_id);
      if (currentRole === "admin") {
        throw new ApiError(
          403,
          "ONLY_SUPERADMIN_MANAGES_ADMIN",
          "Chỉ Superadmin mới được chỉnh sửa hoặc khóa tài khoản Admin.",
        );
      }
      if (body.role === "admin") {
        throw new ApiError(
          403,
          "ONLY_SUPERADMIN_CAN_CREATE_ADMIN",
          "Chỉ Superadmin mới được nâng quyền lên Admin.",
        );
      }
      if (body.primaryBranchId !== undefined) {
        requireBranchAccess(ctx, body.primaryBranchId);
      }
      if (body.departmentId !== undefined) {
        const { data: deptRow } = await admin
          .from("departments")
          .select("branch_id")
          .eq("id", body.departmentId)
          .maybeSingle();
        if (deptRow?.branch_id && !ctx.adminBranchIds.includes(deptRow.branch_id)) {
          throw new ApiError(
            403,
            "BRANCH_FORBIDDEN",
            "Phòng ban được chọn thuộc chi nhánh khác.",
          );
        }
      }
      if (body.allowedBranchIds !== undefined) {
        const existingExtraSet = new Set(existingExtraBranchIds);
        const invalidNewBranch = body.allowedBranchIds.find(
          (bid) =>
            !ctx.adminBranchIds.includes(bid) &&
            !existingExtraSet.has(bid) &&
            bid !== current.primary_branch_id,
        );
        if (invalidNewBranch) {
          throw new ApiError(
            403,
            "BRANCH_FORBIDDEN",
            "Không được gán chi nhánh ngoài phạm vi quản lý.",
          );
        }
      }
    }

    const effectiveEmploymentStatus =
      body.employmentStatus ?? (current.employment_status as string);
    if (body.isActiveAccount === true && effectiveEmploymentStatus !== "active") {
      throw new ApiError(
        400,
        "EMPLOYEE_NOT_ACTIVE",
        "Nhân sự đang Tạm đình chỉ hoặc Đã nghỉ việc; vui lòng đổi trạng thái làm việc về 'Đang làm việc' trước khi mở khóa tài khoản.",
      );
    }

    let syncedIsActive: boolean | undefined = body.isActiveAccount;
    if (body.employmentStatus === "suspended" || body.employmentStatus === "resigned") {
      syncedIsActive = false;
    } else if (body.employmentStatus === "active" && body.isActiveAccount === undefined) {
      syncedIsActive = true;
    }

    if (current.user_id && (body.role !== undefined || syncedIsActive !== undefined)) {
      const profilePatch: Record<string, unknown> = {};
      if (body.role !== undefined) profilePatch.role = body.role;
      if (syncedIsActive !== undefined) profilePatch.is_active = syncedIsActive;

      const { error: profileErr } = await admin
        .from("user_profiles")
        .update(profilePatch)
        .eq("id", current.user_id);

      if (profileErr) {
        throw new ApiError(409, "PROFILE_UPDATE_FAILED", profileErr.message);
      }

      if (syncedIsActive === false) {
        await admin.auth.admin.signOut(current.user_id);
      }
    }

    const empPatch: Record<string, unknown> = {};
    if (body.fullName !== undefined) empPatch.full_name = body.fullName;
    if (body.phone !== undefined) empPatch.phone = body.phone;
    if (body.employmentStatus !== undefined) {
      empPatch.employment_status = body.employmentStatus;
    }
    if (body.primaryBranchId !== undefined) {
      empPatch.primary_branch_id = body.primaryBranchId;
    }
    if (body.departmentId !== undefined) empPatch.department_id = body.departmentId;
    if (body.defaultShiftId !== undefined) {
      empPatch.default_shift_id = body.defaultShiftId;
    }
    if (body.canFieldCheckIn !== undefined) {
      empPatch.can_field_check_in = body.canFieldCheckIn;
    }
    if (body.canWfhCheckIn !== undefined) empPatch.can_wfh_check_in = body.canWfhCheckIn;
    if (body.fieldAutoApprove !== undefined) {
      empPatch.field_auto_approve = body.fieldAutoApprove;
    }

    if (Object.keys(empPatch).length > 0) {
      const { error: empErr } = await admin
        .from("employees")
        .update(empPatch)
        .eq("id", body.id);
      if (empErr) throw new ApiError(400, "EMPLOYEE_UPDATE_FAILED", empErr.message);
    }

    if (body.allowedBranchIds !== undefined) {
      const primaryId = body.primaryBranchId ?? (current.primary_branch_id as string);
      const preservedOutOfScope =
        ctx.profile.role === "admin"
          ? existingExtraBranchIds.filter((bid) => !ctx.adminBranchIds.includes(bid))
          : [];
      const requestedScoped =
        ctx.profile.role === "admin"
          ? body.allowedBranchIds.filter((bid) => ctx.adminBranchIds.includes(bid))
          : body.allowedBranchIds;

      const extras = Array.from(
        new Set(
          [...preservedOutOfScope, ...requestedScoped].filter((bid) => bid !== primaryId),
        ),
      );
      await admin
        .from("employee_allowed_branches")
        .delete()
        .eq("employee_id", body.id);

      if (extras.length > 0) {
        await admin.from("employee_allowed_branches").insert(
          extras.map((branch_id) => ({ employee_id: body.id, branch_id })),
        );
      }
    }

    const compPatch: Record<string, unknown> = {};
    if (body.baseSalary !== undefined) compPatch.base_salary = body.baseSalary;
    if (body.fixedAllowance !== undefined) compPatch.fixed_allowance = body.fixedAllowance;
    if (body.fieldAllowancePerDay !== undefined) {
      compPatch.field_allowance_per_day = body.fieldAllowancePerDay;
    }
    if (body.overtimeHourlyRate !== undefined) {
      compPatch.overtime_hourly_rate = body.overtimeHourlyRate;
    }

    if (Object.keys(compPatch).length > 0) {
      await admin
        .from("employee_compensation")
        .upsert({ employee_id: body.id, ...compPatch });
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: body.primaryBranchId ?? (current.primary_branch_id as string),
      action: "EMPLOYEE_UPDATE",
      entityType: "employees",
      entityId: body.id,
      afterData: body,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const { searchParams } = new URL(request.url);
    const id = assertUuid(searchParams.get("id") || "", "Employee ID");
    const admin = createAdminClient();

    const { data: current } = await admin
      .from("employees")
      .select("*, user_profiles(role)")
      .eq("id", id)
      .maybeSingle();

    if (!current) {
      throw new ApiError(404, "EMPLOYEE_NOT_FOUND", "Không tìm thấy nhân sự.");
    }

    const targetRole = (current.user_profiles as { role?: string } | null)?.role;
    if (targetRole === "superadmin") {
      throw new ApiError(403, "FORBIDDEN", "Không được xóa tài khoản Superadmin.");
    }
    if (ctx.profile.role === "admin") {
      requireBranchAccess(ctx, current.primary_branch_id);
      if (targetRole === "admin") {
        throw new ApiError(
          403,
          "ONLY_SUPERADMIN_MANAGES_ADMIN",
          "Chỉ Superadmin mới có quyền xóa tài khoản Admin.",
        );
      }
    }

    if (current.user_id === ctx.userId) {
      throw new ApiError(400, "CANNOT_DELETE_SELF", "Không thể tự xóa tài khoản của chính mình.");
    }

    const [{ count: attCount }, { count: leaveCount }, { count: payCount }] =
      await Promise.all([
        admin
          .from("attendance_records")
          .select("id", { count: "exact", head: true })
          .eq("employee_id", id),
        admin
          .from("leave_requests")
          .select("id", { count: "exact", head: true })
          .eq("employee_id", id),
        admin
          .from("payroll_items")
          .select("id", { count: "exact", head: true })
          .eq("employee_id", id),
      ]);

    if ((attCount ?? 0) > 0 || (leaveCount ?? 0) > 0 || (payCount ?? 0) > 0) {
      throw new ApiError(
        409,
        "EMPLOYEE_HAS_HISTORY",
        "Nhân sự đã phát sinh dữ liệu chấm công/nghỉ phép/bảng lương nên không thể xóa vĩnh viễn; hãy chuyển trạng thái Nghỉ việc hoặc Khóa tài khoản.",
      );
    }

    const { error: delEmpErr } = await admin.from("employees").delete().eq("id", id);
    if (delEmpErr) {
      throw new ApiError(409, "EMPLOYEE_DELETE_FAILED", delEmpErr.message);
    }

    if (current.user_id) {
      await admin.auth.admin.deleteUser(current.user_id as string);
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: current.primary_branch_id as string,
      action: "EMPLOYEE_DELETE",
      entityType: "employees",
      entityId: id,
      beforeData: {
        employee_code: current.employee_code,
        full_name: current.full_name,
        work_email: current.work_email,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
