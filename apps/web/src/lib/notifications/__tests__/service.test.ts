import { describe, expect, it, vi } from "vitest";
import * as webpushNamespace from "web-push";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      insert: async () => ({ error: null }),
      select: () => ({
        in: () => ({
          eq: async () => ({ data: [] }),
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/env", async () => {
  const wp = await import("web-push");
  const keys = wp.generateVAPIDKeys();
  return {
    getServerEnv: () => ({
      webPushServerConfigured: true,
      vapidSubject: "mailto:admin@example.com",
      vapidPublicKey: keys.publicKey,
      vapidPrivateKey: keys.privateKey,
    }),
  };
});

import { notifyUsers } from "../service";

describe("Notifications Service & web-push v4 ESM interop", () => {
  it("resolves named web-push exports without crashing notifyUsers", async () => {
    expect(typeof webpushNamespace.setVapidDetails).toBe("function");
    expect(typeof webpushNamespace.sendNotification).toBe("function");

    await expect(
      notifyUsers({
        recipientUserIds: ["550e8400-e29b-41d4-a716-446655440000"],
        eventType: "LEAVE_REQUEST_DECIDED",
        title: "Đơn nghỉ phép đã được phê duyệt",
        body: "Test body",
      }),
    ).resolves.toBeUndefined();
  });
});
