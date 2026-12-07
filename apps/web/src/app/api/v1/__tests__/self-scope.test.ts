import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/lib/auth/context";

const ADMIN_EMP_ID = "550e8400-e29b-41d4-a716-446655440010";
const OTHER_EMP_ID = "550e8400-e29b-41d4-a716-446655440020";
const BRANCH_ID = "550e8400-e29b-41d4-a716-446655440001";
const DEPT_ID = "550e8400-e29b-41d4-a716-446655440002";
const PERIOD_ID = "550e8400-e29b-41d4-a716-446655440030";

let currentAuthCtx: AuthContext;
let eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
let inCalls: Array<{ table: string; col: string; vals: unknown[] }> = [];

function createMockAdminContext(role: "admin" | "superadmin" = "admin"): AuthContext {
  return {
    userId: `user-${role}`,
    profile: {
      id: `user-${role}`,
      email: `${role}@vdcd.vn`,
      role,
      is_active: true,
      must_change_password: false,
    },
    employee: {
      id: ADMIN_EMP_ID,
      user_id: `user-${role}`,
      employee_code: "VDCD-001",
      full_name: "Quản trị viên VDCD",
      phone: null,
      work_email: `${role}@vdcd.vn`,
      primary_branch_id: BRANCH_ID,
      department_id: DEPT_ID,
      job_title: "Quản trị",
      direct_manager_id: null,
      default_shift_id: null,
      can_field_check_in: true,
      can_wfh_check_in: true,
      field_auto_approve: true,
      employment_status: "active",
    },
    managerScopes: [],
    adminBranchIds: role === "admin" ? [BRANCH_ID] : [],
  };
}

function getMockTableData(table: string): unknown[] {
  const otherEmployeeMeta = {
    id: OTHER_EMP_ID,
    employee_code: "VDCD-003",
    full_name: "Nhân viên Hiện trường",
    primary_branch_id: BRANCH_ID,
    department_id: DEPT_ID,
  };
  const adminEmployeeMeta = {
    id: ADMIN_EMP_ID,
    employee_code: "VDCD-001",
    full_name: "Quản trị viên VDCD",
    primary_branch_id: BRANCH_ID,
    department_id: DEPT_ID,
  };

  switch (table) {
    case "employees":
      return [
        { id: ADMIN_EMP_ID, primary_branch_id: BRANCH_ID, department_id: DEPT_ID },
        { id: OTHER_EMP_ID, primary_branch_id: BRANCH_ID, department_id: DEPT_ID },
      ];
    case "attendance_records":
      return [
        {
          id: "rec-other",
          employee_id: OTHER_EMP_ID,
          work_date: "2026-12-07",
          check_in_at: "2026-12-07T02:45:55.000Z",
          employees: otherEmployeeMeta,
        },
        {
          id: "rec-admin",
          employee_id: ADMIN_EMP_ID,
          work_date: "2026-12-06",
          check_in_at: "2026-12-06T01:00:00.000Z",
          employees: adminEmployeeMeta,
        },
      ];
    case "leave_requests":
    case "overtime_requests":
    case "wfh_requests":
    case "attendance_adjustments":
      return [
        { id: "row-other", employee_id: OTHER_EMP_ID, employees: otherEmployeeMeta },
        { id: "row-admin", employee_id: ADMIN_EMP_ID, employees: adminEmployeeMeta },
      ];
    case "payroll_periods":
      return [
        { id: PERIOD_ID, branch_id: BRANCH_ID, status: "approved", period_code: "2026-12" },
      ];
    case "payroll_items":
      return [
        { id: "pi-other", employee_id: OTHER_EMP_ID, payroll_period_id: PERIOD_ID, employees: otherEmployeeMeta },
        { id: "pi-admin", employee_id: ADMIN_EMP_ID, payroll_period_id: PERIOD_ID, employees: adminEmployeeMeta },
      ];
    default:
      return [];
  }
}

function makeQueryBuilder(table: string) {
  let rows = [...getMockTableData(table)] as Array<Record<string, unknown>>;
  let singleMode = false;

  const builder: Record<string, unknown> = {
    select: () => builder,
    order: () => builder,
    limit: () => builder,
    range: () => builder,
    gte: () => builder,
    lte: () => builder,
    or: () => builder,
    eq: (col: string, val: unknown) => {
      eqCalls.push({ table, col, val });
      if (col === "employee_id") {
        rows = rows.filter((r) => r.employee_id === val);
      } else if (col === "id") {
        rows = rows.filter((r) => r.id === val);
      }
      return builder;
    },
    in: (col: string, vals: unknown[]) => {
      inCalls.push({ table, col, vals });
      if (col === "employee_id") {
        rows = rows.filter((r) => vals.includes(r.employee_id));
      } else if (col === "status") {
        rows = rows.filter((r) => vals.includes(r.status));
      }
      return builder;
    },
    maybeSingle: () => {
      singleMode = true;
      return Promise.resolve({ data: rows[0] ?? null, error: null });
    },
    then: (resolve: (value: unknown) => unknown) => {
      if (singleMode) {
        return Promise.resolve({ data: rows[0] ?? null, error: null }).then(resolve);
      }
      return Promise.resolve({ data: rows, count: rows.length, error: null }).then(resolve);
    },
  };

  return builder;
}

vi.mock("@/lib/auth/context", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/context")>("@/lib/auth/context");
  return {
    ...actual,
    requireAuth: vi.fn(async () => currentAuthCtx),
    canViewEmployeePayroll: vi.fn(async (ctx: AuthContext, employeeId: string) => {
      if (ctx.profile.role === "superadmin" || ctx.profile.role === "admin") return true;
      return ctx.employee?.id === employeeId;
    }),
  };
});

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => makeQueryBuilder(table),
  }),
}));

import { GET as getAdjustments } from "@/app/api/v1/attendance/adjustments/route";
import { GET as getHistory } from "@/app/api/v1/attendance/history/route";
import { GET as getLeaves } from "@/app/api/v1/leaves/route";
import { GET as getOvertime } from "@/app/api/v1/overtime/route";
import { GET as getPayrollPeriodDetail } from "@/app/api/v1/payroll/periods/[id]/route";
import { GET as getPayrollPeriods } from "@/app/api/v1/payroll/periods/route";
import { GET as getWfh } from "@/app/api/v1/wfh/route";

describe("Employee Portal scope=self isolation for privileged roles", () => {
  beforeEach(() => {
    currentAuthCtx = createMockAdminContext("admin");
    eqCalls = [];
    inCalls = [];
  });

  it("restricts attendance history to the caller's own employee_id when scope=self is set", async () => {
    const selfRes = await getHistory(
      new Request("http://localhost:3000/api/v1/attendance/history?scope=self&from=2026-12-01&to=2026-12-07"),
    );
    expect(selfRes.status).toBe(200);
    const selfJson = (await selfRes.json()) as { items: Array<{ employee_id: string }> };
    expect(selfJson.items.map((r) => r.employee_id)).toEqual([ADMIN_EMP_ID]);

    const adminRes = await getHistory(
      new Request("http://localhost:3000/api/v1/attendance/history?from=2026-12-01&to=2026-12-07"),
    );
    expect(adminRes.status).toBe(200);
    const adminJson = (await adminRes.json()) as { items: Array<{ employee_id: string }> };
    expect(adminJson.items).toHaveLength(2);
  });

  it("enforces scope=self for superadmin and blocks mismatched employeeId queries", async () => {
    currentAuthCtx = createMockAdminContext("superadmin");

    const selfRes = await getHistory(
      new Request("http://localhost:3000/api/v1/attendance/history?scope=self"),
    );
    expect(selfRes.status).toBe(200);
    const selfJson = (await selfRes.json()) as { items: Array<{ employee_id: string }> };
    expect(selfJson.items.map((r) => r.employee_id)).toEqual([ADMIN_EMP_ID]);

    const forbiddenRes = await getHistory(
      new Request(`http://localhost:3000/api/v1/attendance/history?scope=self&employeeId=${OTHER_EMP_ID}`),
    );
    expect(forbiddenRes.status).toBe(403);
  });

  it("restricts leaves, overtime, wfh, and adjustments to own records when scope=self", async () => {
    for (const role of ["admin", "superadmin"] as const) {
      currentAuthCtx = createMockAdminContext(role);

      for (const [handler, path] of [
        [getLeaves, "/api/v1/leaves"],
        [getOvertime, "/api/v1/overtime"],
        [getWfh, "/api/v1/wfh"],
        [getAdjustments, "/api/v1/attendance/adjustments"],
      ] as const) {
        const selfRes = await handler(new Request(`http://localhost:3000${path}?scope=self`));
        expect(selfRes.status).toBe(200);
        const selfBody = (await selfRes.json()) as { items: Array<{ employee_id: string }> };
        expect(selfBody.items.map((i) => i.employee_id)).toEqual([ADMIN_EMP_ID]);

        const mgmtRes = await handler(new Request(`http://localhost:3000${path}`));
        expect(mgmtRes.status).toBe(200);
        const mgmtBody = (await mgmtRes.json()) as { items: Array<{ employee_id: string }> };
        expect(mgmtBody.items).toHaveLength(2);
      }
    }
  });

  it("restricts payroll periods & period items to caller's own published data when scope=self", async () => {
    const periodsRes = await getPayrollPeriods(
      new Request("http://localhost:3000/api/v1/payroll/periods?scope=self"),
    );
    expect(periodsRes.status).toBe(200);
    expect(inCalls).toContainEqual({
      table: "payroll_periods",
      col: "status",
      vals: ["approved", "paid_locked"],
    });

    const detailRes = await getPayrollPeriodDetail(
      new Request(`http://localhost:3000/api/v1/payroll/periods/${PERIOD_ID}?scope=self`),
      { params: Promise.resolve({ id: PERIOD_ID }) },
    );
    expect(detailRes.status).toBe(200);
    const detailJson = (await detailRes.json()) as { items: Array<{ employee_id: string }> };
    expect(detailJson.items.map((i) => i.employee_id)).toEqual([ADMIN_EMP_ID]);
  });
});
