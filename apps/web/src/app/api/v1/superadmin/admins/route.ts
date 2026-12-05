import { randomBytes } from "node:crypto";
import { superadminCreateAdminSchema, superadminUpdateAdminSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

function generateTemporaryPassword(): string {
  return `Adm@${randomBytes(6).toString("hex")}1A`;
}

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin"]);
    const admin = createAdminClient();

    const [{ data: profiles, error: profErr }, { data: scopes }, { data: employees }] =
      await Promise.all([
        admin
          .from("user_profiles")
          .select("id, email, role, is_active, must_change_password, created_at, updated_at")
          .in("role", ["superadmin", "admin"])
          .order("role", { ascending: false })
          .order("created_at", { ascending: false }),
        admin
          .from("admin_branch_scopes")
          .select("user_id, branch_id, branches(id, code, name, is_active)"),
        admin
          .from("employees")
          .select("id, user_id, employee_code, full_name, phone, primary_branch_id"),
      ]);

    if (profErr) {
      throw new ApiError(500, "SUPERADMIN_QUERY_FAILED", profErr.message);
    }

    const scopesByUser = new Map<
      string,
      Array<{ id: string; code: string; name: string; is_active: boolean }>
    >();
    for (const s of scopes ?? []) {
      const br = Array.isArray(s.branches) ? s.branches[0] : s.branches;
      if (!br) continue;
      const list = scopesByUser.get(s.user_id as string) ?? [];
      list.push(br as { id: string; code: string; name: string; is_active: boolean });
      scopesByUser.set(s.user_id as string, list);
    }

    const empByUser = new Map(
      (employees ?? [])
        .filter((e) => e.user_id)
        .map((e) => [e.user_id as string, e]),
    );

    const items = (profiles ?? []).map((p) => ({
      ...p,
      branches: scopesByUser.get(p.id as string) ?? [],
      employee: empByUser.get(p.id as string) ?? null,
    }));

    return NextResponse.json({ ok: true, items });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin"]);
    const body = await parseJsonBody(request, superadminCreateAdminSchema);
    const admin = createAdminClient();

    const uniqueBranchIds = Array.from(new Set(body.branchIds));
    const { data: branchRows, error: brErr } = await admin
      .from("branches")
      .select("id, code, name")
      .in("id", uniqueBranchIds);

    if (brErr || !branchRows || branchRows.length !== uniqueBranchIds.length) {
      throw new ApiError(
        400,
        "INVALID_BRANCHES",
        "Một hoặc nhiều chi nhánh được chọn không tồn tại.",
      );
    }

    const tempPassword = body.temporaryPassword || generateTemporaryPassword();
    const { data: authData, error: authErr } = await admin.auth.admin.createUser({
      email: body.email.toLowerCase(),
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
    const { error: profErr } = await admin.from("user_profiles").insert({
      id: userId,
      email: body.email.toLowerCase(),
      role: "admin",
      is_active: true,
      must_change_password: true,
    });

    if (profErr) {
      await admin.auth.admin.deleteUser(userId);
      throw new ApiError(409, "PROFILE_CREATE_FAILED", profErr.message);
    }

    const { error: scopeErr } = await admin.from("admin_branch_scopes").insert(
      uniqueBranchIds.map((branch_id) => ({
        user_id: userId,
        branch_id,
      })),
    );

    if (scopeErr) {
      await admin.from("user_profiles").delete().eq("id", userId);
      await admin.auth.admin.deleteUser(userId);
      throw new ApiError(500, "SCOPE_ASSIGN_FAILED", scopeErr.message);
    }

    let createdEmployee: Record<string, unknown> | null = null;
    if (body.createEmployeeProfile) {
      const primaryBranchId = uniqueBranchIds[0];
      let resolvedDeptId = body.departmentId;
      if (!resolvedDeptId) {
        const { data: deptRow } = await admin
          .from("departments")
          .select("id")
          .or(`branch_id.eq.${primaryBranchId},branch_id.is.null`)
          .limit(1)
          .maybeSingle();
        resolvedDeptId = deptRow?.id as string | undefined;
      }
      if (!resolvedDeptId) {
        await admin.from("user_profiles").delete().eq("id", userId);
        await admin.auth.admin.deleteUser(userId);
        throw new ApiError(
          400,
          "DEPARTMENT_REQUIRED",
          "Cần ít nhất 1 phòng ban để tạo hồ sơ nhân sự cho Admin.",
        );
      }

      const generatedCode =
        body.employeeCode?.trim() ||
        `ADM-${randomBytes(3).toString("hex").toUpperCase()}`;

      const { data: empRow, error: empErr } = await admin
        .from("employees")
        .insert({
          user_id: userId,
          employee_code: generatedCode,
          full_name: body.fullName,
          phone: body.phone ?? null,
          work_email: body.email.toLowerCase(),
          primary_branch_id: primaryBranchId,
          department_id: resolvedDeptId,
          job_title: body.jobTitle ?? "Quản trị viên Chi nhánh",
          default_shift_id: body.defaultShiftId ?? null,
          can_field_check_in: true,
          can_wfh_check_in: true,
          field_auto_approve: true,
        })
        .select("*")
        .single();

      if (empErr || !empRow) {
        await admin.from("user_profiles").delete().eq("id", userId);
        await admin.auth.admin.deleteUser(userId);
        throw new ApiError(409, "EMPLOYEE_CREATE_FAILED", empErr?.message || "Lỗi tạo hồ sơ.");
      }

      createdEmployee = empRow;
      await admin.from("employee_compensation").insert({ employee_id: empRow.id });
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: uniqueBranchIds[0],
      action: "SUPERADMIN_ADMIN_PROVISION",
      entityType: "user_profiles",
      entityId: userId,
      afterData: {
        email: body.email.toLowerCase(),
        fullName: body.fullName,
        branchIds: uniqueBranchIds,
        branches: branchRows.map((b) => b.code),
        createdEmployeeCode: createdEmployee?.employee_code ?? null,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        item: {
          id: userId,
          email: body.email.toLowerCase(),
          role: "admin",
          is_active: true,
          must_change_password: true,
          branches: branchRows,
          employee: createdEmployee,
        },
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
    requireRole(ctx, ["superadmin"]);
    const body = await parseJsonBody(request, superadminUpdateAdminSchema);
    const admin = createAdminClient();

    const { data: targetProfile } = await admin
      .from("user_profiles")
      .select("*")
      .eq("id", body.userId)
      .maybeSingle();

    if (!targetProfile) {
      throw new ApiError(404, "ADMIN_NOT_FOUND", "Không tìm thấy tài khoản.");
    }

    if (targetProfile.role !== "admin") {
      throw new ApiError(
        400,
        "NOT_BRANCH_ADMIN",
        "Chỉ được chỉnh sửa phân quyền chi nhánh cho tài khoản role Admin.",
      );
    }

    if (body.userId === ctx.userId && body.isActive === false) {
      throw new ApiError(400, "CANNOT_LOCK_SELF", "Không thể tự khóa tài khoản của chính mình.");
    }

    const profilePatch: Record<string, unknown> = {};
    if (body.isActive !== undefined) {
      profilePatch.is_active = body.isActive;
    }

    let issuedTempPassword: string | null = null;
    if (body.resetPassword || body.generateNewTempPassword) {
      issuedTempPassword = body.resetPassword || generateTemporaryPassword();
      const { error: resetErr } = await admin.auth.admin.updateUserById(body.userId, {
        password: issuedTempPassword,
      });
      if (resetErr) {
        throw new ApiError(500, "PASSWORD_RESET_FAILED", resetErr.message);
      }
      profilePatch.must_change_password = true;
    }

    if (Object.keys(profilePatch).length > 0) {
      const { error: updErr } = await admin
        .from("user_profiles")
        .update(profilePatch)
        .eq("id", body.userId);
      if (updErr) {
        throw new ApiError(409, "PROFILE_UPDATE_FAILED", updErr.message);
      }
      if (body.isActive === false) {
        await admin.auth.admin.signOut(body.userId);
      }
    }

    let nextBranchIds: string[] | undefined;
    if (body.branchIds) {
      nextBranchIds = Array.from(new Set(body.branchIds));
      const { data: validBranches } = await admin
        .from("branches")
        .select("id")
        .in("id", nextBranchIds);
      if (!validBranches || validBranches.length !== nextBranchIds.length) {
        throw new ApiError(400, "INVALID_BRANCHES", "Danh sách chi nhánh không hợp lệ.");
      }

      await admin.from("admin_branch_scopes").delete().eq("user_id", body.userId);
      await admin.from("admin_branch_scopes").insert(
        nextBranchIds.map((branch_id) => ({
          user_id: body.userId,
          branch_id,
        })),
      );
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: nextBranchIds?.[0] ?? null,
      action: "SUPERADMIN_ADMIN_UPDATE",
      entityType: "user_profiles",
      entityId: body.userId,
      afterData: {
        isActive: body.isActive,
        branchIds: nextBranchIds,
        passwordReset: Boolean(issuedTempPassword),
      },
    });

    return NextResponse.json({
      ok: true,
      temporaryPassword: issuedTempPassword,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin"]);
    const { searchParams } = new URL(request.url);
    const userId = assertUuid(searchParams.get("userId") || "", "Admin User ID");
    const admin = createAdminClient();

    if (userId === ctx.userId) {
      throw new ApiError(400, "CANNOT_DELETE_SELF", "Không thể tự xóa tài khoản của chính mình.");
    }

    const { data: targetProfile } = await admin
      .from("user_profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (!targetProfile) {
      throw new ApiError(404, "ADMIN_NOT_FOUND", "Không tìm thấy tài khoản.");
    }
    if (targetProfile.role !== "admin") {
      throw new ApiError(400, "CANNOT_DELETE_NON_ADMIN", "Chỉ xóa tài khoản Admin chi nhánh tại đây.");
    }

    const { data: linkedEmployee } = await admin
      .from("employees")
      .select("id, employee_code")
      .eq("user_id", userId)
      .maybeSingle();

    if (linkedEmployee) {
      const [{ count: attCount }, { count: leaveCount }, { count: payCount }] =
        await Promise.all([
          admin
            .from("attendance_records")
            .select("id", { count: "exact", head: true })
            .eq("employee_id", linkedEmployee.id),
          admin
            .from("leave_requests")
            .select("id", { count: "exact", head: true })
            .eq("employee_id", linkedEmployee.id),
          admin
            .from("payroll_items")
            .select("id", { count: "exact", head: true })
            .eq("employee_id", linkedEmployee.id),
        ]);

      if ((attCount ?? 0) > 0 || (leaveCount ?? 0) > 0 || (payCount ?? 0) > 0) {
        throw new ApiError(
          409,
          "ADMIN_HAS_EMPLOYEE_HISTORY",
          "Admin này có hồ sơ nhân sự đã phát sinh chấm công/bảng lương nên không thể xóa vĩnh viễn; hãy dùng Khóa tài khoản.",
        );
      }
      await admin.from("employees").delete().eq("id", linkedEmployee.id);
    }

    await admin.from("admin_branch_scopes").delete().eq("user_id", userId);
    const { error: delAuthErr } = await admin.auth.admin.deleteUser(userId);
    if (delAuthErr) {
      throw new ApiError(500, "DELETE_AUTH_FAILED", delAuthErr.message);
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "SUPERADMIN_ADMIN_DELETE",
      entityType: "user_profiles",
      entityId: userId,
      beforeData: {
        email: targetProfile.email,
        role: targetProfile.role,
        linkedEmployeeCode: linkedEmployee?.employee_code ?? null,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
