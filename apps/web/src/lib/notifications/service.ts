import * as webpushNamespace from "web-push";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

type WebPushApi = Pick<typeof webpushNamespace, "setVapidDetails" | "sendNotification">;

function resolveWebPush(): WebPushApi | null {
  if (typeof webpushNamespace.setVapidDetails === "function") {
    return webpushNamespace;
  }
  const maybeDefault = (webpushNamespace as { default?: Partial<WebPushApi> }).default;
  if (maybeDefault && typeof maybeDefault.setVapidDetails === "function" && typeof maybeDefault.sendNotification === "function") {
    return maybeDefault as WebPushApi;
  }
  return null;
}

export interface NotifyUsersInput {
  recipientUserIds: string[];
  eventType: string;
  title: string;
  body: string;
  targetUrl?: string;
  metadata?: Record<string, unknown>;
}

let vapidInitialized = false;

function ensureVapidConfigured(): WebPushApi | null {
  const env = getServerEnv();
  if (!env.webPushServerConfigured) {
    return null;
  }
  const webpush = resolveWebPush();
  if (!webpush) {
    console.error("[Notifications] web-push module did not expose setVapidDetails.");
    return null;
  }
  if (!vapidInitialized) {
    try {
      webpush.setVapidDetails(
        env.vapidSubject,
        env.vapidPublicKey,
        env.vapidPrivateKey,
      );
      vapidInitialized = true;
    } catch (err) {
      console.error("[Notifications] Failed to configure VAPID details:", err);
      return null;
    }
  }
  return webpush;
}

export async function notifyUsers(input: NotifyUsersInput): Promise<void> {
  const uniqueUserIds = Array.from(new Set(input.recipientUserIds)).filter(Boolean);
  if (uniqueUserIds.length === 0) return;

  const admin = createAdminClient();

  // 1. Lưu thông báo trong ứng dụng (Realtime + Lịch sử)
  const rows = uniqueUserIds.map((uid) => ({
    recipient_user_id: uid,
    event_type: input.eventType,
    title: input.title,
    body: input.body,
    target_url: input.targetUrl ?? "/employee",
    metadata: input.metadata ?? {},
  }));

  const { error: insertErr } = await admin.from("notifications").insert(rows);
  if (insertErr) {
    console.error("[Notifications] Insert error:", insertErr.message);
  }

  // 2. Gửi Web Push (VAPID) tới các thiết bị đã đăng ký
  const webpush = ensureVapidConfigured();
  if (!webpush) {
    return;
  }

  const { data: subscriptions } = await admin
    .from("web_push_subscriptions")
    .select("id, endpoint, p256dh, auth_secret")
    .in("user_id", uniqueUserIds)
    .eq("is_active", true);

  if (!subscriptions || subscriptions.length === 0) {
    return;
  }

  const payload = JSON.stringify({
    title: input.title,
    body: input.body,
    url: input.targetUrl ?? "/employee",
    eventType: input.eventType,
  });

  const expiredIds: string[] = [];

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth_secret,
            },
          },
          payload,
        );
      } catch (err) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    }),
  );

  if (expiredIds.length > 0) {
    await admin
      .from("web_push_subscriptions")
      .update({ is_active: false })
      .in("id", expiredIds);
  }
}
