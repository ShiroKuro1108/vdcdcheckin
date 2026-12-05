import { formatWorkDate } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin"]);
    const admin = createAdminClient();
    const today = formatWorkDate(new Date());

    const [
      { data: branches },
      { data: scopes },
      { data: adminProfiles },
      { data: employees },
      { data: todayAttendance },
      { count: auditLogsCount, data: recentLogs },
    ] = await Promise.all([
      admin.from("branches").select("*").order("code", { ascending: true }),
      admin.from("admin_branch_scopes").select("user_id, branch_id"),
      admin
        .from("user_profiles")
        .select("id, role, is_active")
        .in("role", ["superadmin", "admin"]),
      admin.from("employees").select("id, primary_branch_id, employment_status"),
      admin
        .from("attendance_records")
        .select("id, employee_id, branch_id, late_minutes, day_status, check_out_at")
        .eq("work_date", today),
      admin
        .from("audit_logs")
        .select("id, action, actor_role, entity_type, branch_id, created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    const empBranchMap = new Map(
      (employees ?? []).map((e) => [e.id as string, e.primary_branch_id as string]),
    );

    const branchSummaries = (branches ?? []).map((b) => {
      const branchId = b.id as string;
      const branchEmployees = (employees ?? []).filter(
        (e) => e.primary_branch_id === branchId && e.employment_status === "active",
      );
      const branchAdminUserIds = new Set(
        (scopes ?? []).filter((s) => s.branch_id === branchId).map((s) => s.user_id as string),
      );
      const branchToday = (todayAttendance ?? []).filter(
        (a) => empBranchMap.get(a.employee_id as string) === branchId,
      );

      return {
        id: branchId,
        code: b.code,
        name: b.name,
        address: b.address,
        is_active: b.is_active,
        employeeCount: branchEmployees.length,
        adminCount: branchAdminUserIds.size,
        todayAttendanceCount: branchToday.length,
        todayLateCount: branchToday.filter(
          (r) => Number(r.late_minutes) > 0 || r.day_status === "late",
        ).length,
      };
    });

    const adminsOnly = (adminProfiles ?? []).filter((p) => p.role === "admin");

    return NextResponse.json({
      ok: true,
      today,
      metrics: {
        totalBranches: (branches ?? []).length,
        activeBranches: (branches ?? []).filter((b) => b.is_active).length,
        totalAdmins: adminsOnly.length,
        activeAdmins: adminsOnly.filter((a) => a.is_active).length,
        totalEmployees: (employees ?? []).length,
        activeEmployees: (employees ?? []).filter((e) => e.employment_status === "active")
          .length,
        todayAttendanceTotal: (todayAttendance ?? []).length,
        todayLateTotal: (todayAttendance ?? []).filter(
          (r) => Number(r.late_minutes) > 0 || r.day_status === "late",
        ).length,
        todayOpenTotal: (todayAttendance ?? []).filter((r) => !r.check_out_at).length,
        auditLogsTotal: auditLogsCount ?? 0,
      },
      branches: branchSummaries,
      recentLogs: recentLogs ?? [],
    });
  } catch (err) {
    return jsonError(err);
  }
}
