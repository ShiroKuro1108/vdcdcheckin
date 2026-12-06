import { describe, expect, it } from "vitest";
import { GET as getAuditLogs } from "@/app/api/v1/admin/audit-logs/route";
import { GET as getEmployees } from "@/app/api/v1/admin/employees/route";
import { GET as getSettings } from "@/app/api/v1/admin/settings/route";
import { GET as getAdjustments } from "@/app/api/v1/attendance/adjustments/route";
import { DELETE as deleteAttendance } from "@/app/api/v1/attendance/[id]/route";
import { POST as reviewAttendance } from "@/app/api/v1/attendance/[id]/review/route";
import { POST as postCheckIn } from "@/app/api/v1/attendance/check-in/route";
import { GET as getHistory } from "@/app/api/v1/attendance/history/route";
import { POST as postAutoCheckout } from "@/app/api/v1/cron/auto-checkout/route";
import { POST as postReverseGeocode } from "@/app/api/v1/geo/reverse-geocode/route";
import { GET as getLeaves } from "@/app/api/v1/leaves/route";
import { GET as getOvertime } from "@/app/api/v1/overtime/route";
import { POST as reviewOvertime } from "@/app/api/v1/overtime/[id]/review/route";
import { GET as exportPayroll } from "@/app/api/v1/payroll/periods/[id]/export/route";
import { GET as getPayrollPeriods } from "@/app/api/v1/payroll/periods/route";
import {
  GET as getSuperadminAdmins,
  POST as postSuperadminAdmins,
} from "@/app/api/v1/superadmin/admins/route";
import { GET as getSuperadminOverview } from "@/app/api/v1/superadmin/overview/route";
import { GET as getWfh } from "@/app/api/v1/wfh/route";
import {
  isOwnedEmployeePhotoPath,
  requireBranchAccess,
  requireRole,
  resolveBranchScopeForWrite,
  type AuthContext,
} from "@/lib/auth/context";
import { ApiError, assertUuid } from "@/lib/http/responses";

describe("Phase 5 Security & Fail-Closed Audit Tests", () => {
  it("validates UUID path parameters strictly to prevent malformed ID errors", () => {
    expect(assertUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(
      "550e8400-e29b-41d4-a716-446655440000",
    );

    for (const bad of ["../etc/passwd", "123", "not-a-uuid", "' OR 1=1 --"]) {
      expect(() => assertUuid(bad)).toThrowError(ApiError);
    }
  });

  it("fails closed (401/503) on unauthenticated requests to all protected routes", async () => {
    const protectedResponses = await Promise.all([
      postCheckIn(
        new Request("http://localhost:3000/api/v1/attendance/check-in", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
      ),
      getHistory(new Request("http://localhost:3000/api/v1/attendance/history")),
      getPayrollPeriods(new Request("http://localhost:3000/api/v1/payroll/periods")),
      exportPayroll(
        new Request(
          "http://localhost:3000/api/v1/payroll/periods/550e8400-e29b-41d4-a716-446655440000/export?format=pdf",
        ),
        { params: Promise.resolve({ id: "550e8400-e29b-41d4-a716-446655440000" }) },
      ),
      getEmployees(new Request("http://localhost:3000/api/v1/admin/employees")),
      getSettings(new Request("http://localhost:3000/api/v1/admin/settings")),
      getAuditLogs(new Request("http://localhost:3000/api/v1/admin/audit-logs")),
      getLeaves(new Request("http://localhost:3000/api/v1/leaves")),
      getSuperadminAdmins(new Request("http://localhost:3000/api/v1/superadmin/admins")),
      postSuperadminAdmins(
        new Request("http://localhost:3000/api/v1/superadmin/admins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
      ),
      getSuperadminOverview(new Request("http://localhost:3000/api/v1/superadmin/overview")),
      getAdjustments(new Request("http://localhost:3000/api/v1/attendance/adjustments")),
      getOvertime(new Request("http://localhost:3000/api/v1/overtime")),
      getWfh(new Request("http://localhost:3000/api/v1/wfh")),
      postReverseGeocode(
        new Request("http://localhost:3000/api/v1/geo/reverse-geocode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ latitude: 10.77, longitude: 106.7 }),
        }),
      ),
      deleteAttendance(
        new Request("http://localhost:3000/api/v1/attendance/550e8400-e29b-41d4-a716-446655440000", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: "550e8400-e29b-41d4-a716-446655440000" }) },
      ),
      reviewAttendance(
        new Request("http://localhost:3000/api/v1/attendance/550e8400-e29b-41d4-a716-446655440000/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
        { params: Promise.resolve({ id: "550e8400-e29b-41d4-a716-446655440000" }) },
      ),
      reviewOvertime(
        new Request("http://localhost:3000/api/v1/overtime/550e8400-e29b-41d4-a716-446655440000/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
        { params: Promise.resolve({ id: "550e8400-e29b-41d4-a716-446655440000" }) },
      ),
    ]);

    for (const res of protectedResponses) {
      expect([401, 503]).toContain(res.status);
    }
  });

  it("rejects cron auto-checkout requests with missing or mismatched secret lengths", async () => {
    const missing = await postAutoCheckout(
      new Request("http://localhost:3000/api/v1/cron/auto-checkout", {
        method: "POST",
      }),
    );
    expect(missing.status).toBe(401);

    const shortSecret = await postAutoCheckout(
      new Request("http://localhost:3000/api/v1/cron/auto-checkout", {
        method: "POST",
        headers: { "x-cron-secret": "a" },
      }),
    );
    expect(shortSecret.status).toBe(401);
  });

  it("enforces strict branch isolation for branch admin and global access for superadmin", () => {
    const branchA = "550e8400-e29b-41d4-a716-446655440001";
    const branchB = "550e8400-e29b-41d4-a716-446655440002";

    const branchAdminCtx: AuthContext = {
      userId: "user-admin-a",
      profile: {
        id: "user-admin-a",
        email: "admin.a@vdcd.vn",
        role: "admin",
        is_active: true,
        must_change_password: false,
      },
      employee: null,
      managerScopes: [],
      adminBranchIds: [branchA],
    };

    const superadminCtx: AuthContext = {
      userId: "user-superadmin",
      profile: {
        id: "user-superadmin",
        email: "superadmin@vdcd.vn",
        role: "superadmin",
        is_active: true,
        must_change_password: false,
      },
      employee: null,
      managerScopes: [],
      adminBranchIds: [],
    };

    expect(requireBranchAccess(branchAdminCtx, branchA)).toBe(branchA);
    expect(() => requireBranchAccess(branchAdminCtx, branchB)).toThrowError(ApiError);
    expect(() => requireBranchAccess(branchAdminCtx, null)).toThrowError(ApiError);
    expect(resolveBranchScopeForWrite(branchAdminCtx)).toBe(branchA);

    expect(requireBranchAccess(superadminCtx, branchB)).toBe(branchB);
    expect(resolveBranchScopeForWrite(superadminCtx, branchB)).toBe(branchB);
    expect(resolveBranchScopeForWrite(superadminCtx, null)).toBeNull();
  });

  it("blocks photo path traversal, IDOR photo ownership, and cross-role actions", () => {
    const ownerId = "550e8400-e29b-41d4-a716-446655440010";
    const victimId = "550e8400-e29b-41d4-a716-446655440020";

    expect(
      isOwnedEmployeePhotoPath(`${ownerId}/2026-12-06/check_in-abc123.jpg`, ownerId),
    ).toBe(true);

    // Reject path traversal, cross-employee paths, backslashes, and malformed folders
    for (const badPath of [
      `${victimId}/2026-12-06/check_in-abc123.jpg`,
      `${ownerId}/../${victimId}/2026-12-06/check_in-abc123.jpg`,
      `${ownerId}/2026-12-06/../../etc/passwd`,
      `${ownerId}\\2026-12-06\\check_in.jpg`,
      `${ownerId}//2026-12-06/check_in.jpg`,
      `${ownerId}/2026-12-06/nested/file.jpg`,
      "",
      null,
    ]) {
      expect(isOwnedEmployeePhotoPath(badPath, ownerId)).toBe(false);
    }

    const employeeCtx: AuthContext = {
      userId: "user-emp",
      profile: {
        id: "user-emp",
        email: "emp@vdcd.vn",
        role: "employee",
        is_active: true,
        must_change_password: false,
      },
      employee: null,
      managerScopes: [],
      adminBranchIds: [],
    };
    expect(() => requireRole(employeeCtx, ["admin", "superadmin"])).toThrowError(ApiError);
    expect(() => requireRole(employeeCtx, ["manager", "admin", "superadmin"])).toThrowError(
      ApiError,
    );
  });
});
