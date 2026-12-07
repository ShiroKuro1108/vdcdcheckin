import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/lib/auth/context";

const ADMIN_USER_ID = "550e8400-e29b-41d4-a716-446655440001";
const EMP_ID = "550e8400-e29b-41d4-a716-446655440010";
const EMP_USER_ID = "550e8400-e29b-41d4-a716-446655440011";
const BRANCH_A = "550e8400-e29b-41d4-a716-446655440101";
const BRANCH_B_PREASSIGNED = "550e8400-e29b-41d4-a716-446655440102";
const BRANCH_C_FORBIDDEN = "550e8400-e29b-41d4-a716-446655440103";
const DEPT_A = "550e8400-e29b-41d4-a716-446655440201";

let insertedAllowedBranches: Array<{ employee_id: string; branch_id: string }> = [];
let mockEmploymentStatus = "active";
let lastProfileUpdate: Record<string, unknown> | null = null;
const mockSignOut = vi.fn(async () => ({}));

const adminCtx: AuthContext = {
  userId: ADMIN_USER_ID,
  profile: {
    id: ADMIN_USER_ID,
    email: "admin@vdcd.vn",
    role: "admin",
    is_active: true,
    must_change_password: false,
  },
  employee: null,
  managerScopes: [],
  adminBranchIds: [BRANCH_A],
};

function makeTableBuilder(table: string) {
  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: () => builder,
    update: (patch: Record<string, unknown>) => {
      if (table === "user_profiles") {
        lastProfileUpdate = patch;
      }
      return {
        eq: async () => ({ error: null }),
      };
    },
    upsert: async () => ({ error: null }),
    delete: () => ({
      eq: async () => ({ error: null }),
    }),
    insert: async (rows: unknown) => {
      if (table === "employee_allowed_branches" && Array.isArray(rows)) {
        insertedAllowedBranches = rows as Array<{ employee_id: string; branch_id: string }>;
      }
      return { error: null };
    },
    maybeSingle: async () => {
      if (table === "employees") {
        return {
          data: {
            id: EMP_ID,
            user_id: EMP_USER_ID,
            primary_branch_id: BRANCH_A,
            department_id: DEPT_A,
            employment_status: mockEmploymentStatus,
            user_profiles: { role: "employee" },
          },
          error: null,
        };
      }
      if (table === "departments") {
        return { data: { branch_id: BRANCH_A }, error: null };
      }
      return { data: null, error: null };
    },
    then: (resolve: (value: unknown) => unknown) => {
      if (table === "employee_allowed_branches") {
        return Promise.resolve({
          data: [{ branch_id: BRANCH_B_PREASSIGNED }],
          error: null,
        }).then(resolve);
      }
      return Promise.resolve({ data: [], error: null }).then(resolve);
    },
  };
  return builder;
}

vi.mock("@/lib/auth/context", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/context")>("@/lib/auth/context");
  return {
    ...actual,
    requireAuth: vi.fn(async () => adminCtx),
  };
});

vi.mock("@/lib/audit/logger", () => ({
  writeAuditLog: vi.fn(async () => undefined),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => makeTableBuilder(table),
    auth: { admin: { signOut: mockSignOut } },
  }),
}));

import { PATCH as patchEmployee } from "@/app/api/v1/admin/employees/route";

describe("PATCH /api/v1/admin/employees branch scope preservation", () => {
  beforeEach(() => {
    insertedAllowedBranches = [];
    mockEmploymentStatus = "active";
    lastProfileUpdate = null;
    mockSignOut.mockClear();
  });

  it("allows branch admin to edit employee when pre-assigned out-of-scope allowed branches exist and preserves them", async () => {
    const res = await patchEmployee(
      new Request("http://localhost:3000/api/v1/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: EMP_ID,
          fullName: "Nguyễn Văn An",
          role: "employee",
          primaryBranchId: BRANCH_A,
          allowedBranchIds: [BRANCH_A, BRANCH_B_PREASSIGNED],
          departmentId: DEPT_A,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(insertedAllowedBranches).toEqual([
      { employee_id: EMP_ID, branch_id: BRANCH_B_PREASSIGNED },
    ]);
  });

  it("blocks branch admin from adding a new allowed branch outside their scope", async () => {
    const res = await patchEmployee(
      new Request("http://localhost:3000/api/v1/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: EMP_ID,
          fullName: "Nguyễn Văn An",
          allowedBranchIds: [BRANCH_A, BRANCH_C_FORBIDDEN],
        }),
      }),
    );

    expect(res.status).toBe(403);
  });

  it("automatically locks user account when employment status is set to suspended or resigned", async () => {
    const res = await patchEmployee(
      new Request("http://localhost:3000/api/v1/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: EMP_ID,
          employmentStatus: "suspended",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(lastProfileUpdate).toEqual({ is_active: false });
    expect(mockSignOut).toHaveBeenCalledWith(EMP_USER_ID);
  });

  it("blocks unlocking login account while employee remains suspended or resigned", async () => {
    mockEmploymentStatus = "resigned";
    const res = await patchEmployee(
      new Request("http://localhost:3000/api/v1/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: EMP_ID,
          isActiveAccount: true,
        }),
      }),
    );

    expect(res.status).toBe(400);
    expect(lastProfileUpdate).toBeNull();
  });
});
