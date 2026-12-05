import { describe, expect, it } from "vitest";
import { POST } from "../route";

describe("POST /api/v1/cron/auto-checkout", () => {
  it("rejects unauthorized requests missing valid x-cron-secret", async () => {
    const req = new Request("http://localhost:3000/api/v1/cron/auto-checkout", {
      method: "POST",
      headers: { "x-cron-secret": "wrong-secret" },
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});
