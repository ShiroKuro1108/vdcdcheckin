import { describe, expect, it } from "vitest";
import { GET as getAuditLogs } from "@/app/api/v1/admin/audit-logs/route";
import { GET as getEmployees } from "@/app/api/v1/admin/employees/route";
import { GET as getSettings } from "@/app/api/v1/admin/settings/route";
import { POST as postCheckIn } from "@/app/api/v1/attendance/check-in/route";
import { GET as getHistory } from "@/app/api/v1/attendance/history/route";
import { POST as postAutoCheckout } from "@/app/api/v1/cron/auto-checkout/route";
import { GET as getLeaves } from "@/app/api/v1/leaves/route";
import { GET as exportPayroll } from "@/app/api/v1/payroll/periods/[id]/export/route";
import { GET as getPayrollPeriods } from "@/app/api/v1/payroll/periods/route";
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
});
