import { NextResponse } from "next/server";
import { canManageEmployee, isOwnedEmployeePhotoPath, requireAuth } from "@/lib/auth/context";
import { ApiError, jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const admin = createAdminClient();

    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const requestedEmployeeId = searchParams.get("employeeId");
    const scope = searchParams.get("scope");
    const branchId = searchParams.get("branchId");
    const departmentId = searchParams.get("departmentId");
    const search = searchParams.get("search")?.trim().toLowerCase() ?? "";
    const mode = searchParams.get("mode");
    const channel = searchParams.get("channel");
    const approvalStatus = searchParams.get("approvalStatus");
    const includePhotos = searchParams.get("includePhotos") !== "false";
    const punctuality =
      searchParams.get("punctuality") ||
      (searchParams.get("lateOnly") === "true" ? "late" : null);
    const page = Math.max(1, Number(searchParams.get("page") || "1"));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || "20")));

    let allowedEmployeeIds: string[] | null = null;

    if (scope === "self" || ctx.profile.role === "employee") {
      if (!ctx.employee) {
        return NextResponse.json({ ok: true, items: [], total: 0, page, pageSize });
      }
      if (requestedEmployeeId && requestedEmployeeId !== ctx.employee.id) {
        throw new ApiError(403, "FORBIDDEN", "Không có quyền xem chấm công của nhân viên khác.");
      }
      allowedEmployeeIds = [ctx.employee.id];
    } else if (ctx.profile.role === "admin") {
      if (ctx.adminBranchIds.length === 0) {
        return NextResponse.json({ ok: true, items: [], total: 0, page, pageSize });
      }
      if (branchId && !ctx.adminBranchIds.includes(branchId)) {
        throw new ApiError(403, "BRANCH_FORBIDDEN", "Bạn không được xem dữ liệu của chi nhánh khác.");
      }
      const { data: branchEmps } = await admin
        .from("employees")
        .select("id, employee_code, full_name, department_id")
        .in("primary_branch_id", ctx.adminBranchIds);

      const branchEmpRows = branchEmps ?? [];
      const branchEmpSet = new Set(branchEmpRows.map((e) => e.id as string));

      if (requestedEmployeeId) {
        if (!branchEmpSet.has(requestedEmployeeId)) {
          throw new ApiError(403, "BRANCH_FORBIDDEN", "Nhân sự thuộc chi nhánh khác.");
        }
        allowedEmployeeIds = [requestedEmployeeId];
      } else {
        allowedEmployeeIds = branchEmpRows
          .filter((e) => {
            if (departmentId && e.department_id !== departmentId) return false;
            if (!search) return true;
            const name = String(e.full_name ?? "").toLowerCase();
            const code = String(e.employee_code ?? "").toLowerCase();
            return name.includes(search) || code.includes(search);
          })
          .map((e) => e.id as string);
      }
    } else if (ctx.profile.role === "manager") {
      if (!ctx.employee) {
        return NextResponse.json({ ok: true, items: [], total: 0, page, pageSize });
      }
      if (requestedEmployeeId) {
        const allowed = await canManageEmployee(ctx, requestedEmployeeId);
        if (!allowed && requestedEmployeeId !== ctx.employee?.id) {
          throw new ApiError(403, "FORBIDDEN", "Nhân viên không thuộc phạm vi quản lý.");
        }
        allowedEmployeeIds = [requestedEmployeeId];
      } else if (ctx.employee) {
        const { data: allEmps } = await admin
          .from("employees")
          .select("id, employee_code, full_name, primary_branch_id, department_id, direct_manager_id");
        allowedEmployeeIds = (allEmps ?? [])
          .filter((e) => {
            const inScope =
              e.id === ctx.employee?.id ||
              e.direct_manager_id === ctx.employee?.id ||
              ctx.managerScopes.some(
                (s) =>
                  (s.branch_id === null || s.branch_id === e.primary_branch_id) &&
                  (s.department_id === null || s.department_id === e.department_id),
              );
            if (!inScope) return false;
            if (departmentId && e.department_id !== departmentId) return false;
            if (!search) return true;
            const name = String(e.full_name ?? "").toLowerCase();
            const code = String(e.employee_code ?? "").toLowerCase();
            return name.includes(search) || code.includes(search);
          })
          .map((e) => e.id as string);
      }
    } else if (requestedEmployeeId) {
      allowedEmployeeIds = [requestedEmployeeId];
    }

    if (
      scope !== "self" &&
      ctx.profile.role === "superadmin" &&
      (departmentId || search)
    ) {
      let empFilterQuery = admin
        .from("employees")
        .select("id, employee_code, full_name, department_id");
      if (allowedEmployeeIds) {
        if (allowedEmployeeIds.length === 0) {
          return NextResponse.json({ ok: true, items: [], total: 0, page, pageSize });
        }
        empFilterQuery = empFilterQuery.in("id", allowedEmployeeIds);
      }
      if (departmentId) {
        empFilterQuery = empFilterQuery.eq("department_id", departmentId);
      }
      const { data: matchedEmps } = await empFilterQuery;
      const filteredIds = (matchedEmps ?? [])
        .filter((e) => {
          if (!search) return true;
          const name = String(e.full_name ?? "").toLowerCase();
          const code = String(e.employee_code ?? "").toLowerCase();
          return name.includes(search) || code.includes(search);
        })
        .map((e) => e.id as string);
      allowedEmployeeIds = filteredIds;
    }

    if (allowedEmployeeIds && allowedEmployeeIds.length === 0) {
      return NextResponse.json({ ok: true, items: [], total: 0, page, pageSize });
    }

    let query = admin
      .from("attendance_records")
      .select(
        "*, employees!inner(id, employee_code, full_name, primary_branch_id, department_id)",
        { count: "exact" },
      )
      .order("work_date", { ascending: false })
      .order("check_in_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (allowedEmployeeIds) query = query.in("employee_id", allowedEmployeeIds);
    if (from) query = query.gte("work_date", from);
    if (to) query = query.lte("work_date", to);
    if (branchId) query = query.eq("branch_id", branchId);
    if (mode) query = query.eq("check_in_mode", mode);
    if (channel) query = query.eq("check_in_channel", channel);
    if (approvalStatus) query = query.eq("approval_status", approvalStatus);
    if (punctuality === "late") {
      query = query.or("late_minutes.gt.0,day_status.eq.late");
    } else if (punctuality === "on_time") {
      query = query.eq("late_minutes", 0).neq("day_status", "late");
    }

    const { data, count, error } = await query;
    if (error) {
      throw new ApiError(500, "HISTORY_QUERY_FAILED", error.message);
    }

    const records = data ?? [];
    const signedUrlMap = new Map<string, string>();
    if (includePhotos && records.length > 0) {
      const pathsToSign = Array.from(
        new Set(
          records.flatMap((r) =>
            [r.check_in_photo_path, r.check_out_photo_path].filter((p): p is string =>
              isOwnedEmployeePhotoPath(p, r.employee_id as string),
            ),
          ),
        ),
      );

      if (pathsToSign.length > 0) {
        const { data: signedList } = await admin.storage
          .from("attendance-photos")
          .createSignedUrls(pathsToSign, 180);
        for (const item of signedList ?? []) {
          if (item.path && item.signedUrl) {
            signedUrlMap.set(item.path, item.signedUrl);
          }
        }
      }
    }

    const enriched = records.map((r) => ({
      ...r,
      check_in_photo_url:
        includePhotos && r.check_in_photo_path
          ? (signedUrlMap.get(r.check_in_photo_path) ?? null)
          : null,
      check_out_photo_url:
        includePhotos && r.check_out_photo_path
          ? (signedUrlMap.get(r.check_out_photo_path) ?? null)
          : null,
    }));

    return NextResponse.json({
      ok: true,
      items: enriched,
      total: count ?? enriched.length,
      page,
      pageSize,
    });
  } catch (err) {
    return jsonError(err);
  }
}
