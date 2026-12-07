import { formatWorkDate } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin", "manager"]);
    const admin = createAdminClient();
    const today = formatWorkDate(new Date());

    let scopedEmployeeIds: string[] | null = null;
    let activeEmployeeCount = 0;

    if (ctx.profile.role === "admin") {
      if (ctx.adminBranchIds.length === 0) {
        return NextResponse.json({
          ok: true,
          today,
          todayRecords: [],
          totalEmployees: 0,
          pendingLeaves: 0,
          pendingOvertimes: 0,
          pendingAdjustments: 0,
        });
      }
      const { data: branchEmps } = await admin
        .from("employees")
        .select("id, employment_status")
        .in("primary_branch_id", ctx.adminBranchIds);

      scopedEmployeeIds = (branchEmps ?? []).map((e) => e.id as string);
      activeEmployeeCount = (branchEmps ?? []).filter(
        (e) => e.employment_status === "active",
      ).length;
    } else if (ctx.profile.role === "manager") {
      if (!ctx.employee) {
        return NextResponse.json({
          ok: true,
          today,
          todayRecords: [],
          totalEmployees: 0,
          pendingLeaves: 0,
          pendingOvertimes: 0,
          pendingAdjustments: 0,
        });
      }
      const { data: allEmps } = await admin
        .from("employees")
        .select("id, primary_branch_id, department_id, direct_manager_id, employment_status");

      const visible = (allEmps ?? []).filter(
        (e) =>
          e.id === ctx.employee?.id ||
          e.direct_manager_id === ctx.employee?.id ||
          ctx.managerScopes.some(
            (s) =>
              (s.branch_id === null || s.branch_id === e.primary_branch_id) &&
              (s.department_id === null || s.department_id === e.department_id),
          ),
      );
      scopedEmployeeIds = visible.map((e) => e.id as string);
      activeEmployeeCount = visible.filter((e) => e.employment_status === "active").length;
    }

    if (scopedEmployeeIds && scopedEmployeeIds.length === 0) {
      return NextResponse.json({
        ok: true,
        today,
        todayRecords: [],
        totalEmployees: 0,
        pendingLeaves: 0,
        pendingOvertimes: 0,
        pendingAdjustments: 0,
      });
    }

    let todayAttQuery = admin
      .from("attendance_records")
      .select(
        "id, employee_id, work_date, check_in_mode, check_in_channel, check_in_at, check_out_at, actual_work_minutes, late_minutes, day_status, approval_status, employees!inner(employee_code, full_name)",
      )
      .eq("work_date", today)
      .order("check_in_at", { ascending: false })
      .limit(100);

    let leavesCountQuery = admin
      .from("leave_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");

    let otCountQuery = admin
      .from("overtime_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");

    let adjCountQuery = admin
      .from("attendance_adjustments")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");

    if (scopedEmployeeIds) {
      todayAttQuery = todayAttQuery.in("employee_id", scopedEmployeeIds);
      leavesCountQuery = leavesCountQuery.in("employee_id", scopedEmployeeIds);
      otCountQuery = otCountQuery.in("employee_id", scopedEmployeeIds);
      adjCountQuery = adjCountQuery.in("employee_id", scopedEmployeeIds);
    }

    const [attRes, empCountRes, leavesRes, otRes, adjRes] = await Promise.all([
      todayAttQuery,
      scopedEmployeeIds === null
        ? admin
            .from("employees")
            .select("id", { count: "exact", head: true })
            .eq("employment_status", "active")
        : Promise.resolve({ count: activeEmployeeCount }),
      leavesCountQuery,
      otCountQuery,
      adjCountQuery,
    ]);

    return NextResponse.json({
      ok: true,
      today,
      todayRecords: attRes.data ?? [],
      totalEmployees:
        scopedEmployeeIds === null ? (empCountRes.count ?? 0) : activeEmployeeCount,
      pendingLeaves: leavesRes.count ?? 0,
      pendingOvertimes: otRes.count ?? 0,
      pendingAdjustments: adjRes.count ?? 0,
    });
  } catch (err) {
    return jsonError(err);
  }
}
