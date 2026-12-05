import webpush from "web-push";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export interface NotifyUsersInput {
  recipientUserIds: string[];
  eventType: string;
  title: string;
  body: string;
  targetUrl?: string;
  metadata?: Record<string, unknown>;
}

let vapidInitialized = false;

function ensureVapidConfigured(): boolean {
  const env = getServerEnv();
  if (!env.webPushServerConfigured) {
    return false;
  }
  if (!vapidInitialized) {
    webpush.setVapidDetails(
      env.vapidSubject,
      env.vapidPublicKey,
      env.vapidPrivateKey,
    );
    vapidInitialized = true;
  }
  return true;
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
    target_url: input.targetUrl ?? "/m",
    metadata: input.metadata ?? {},
  }));

  const { error: insertErr } = await admin.from("notifications").insert(rows);
  if (insertErr) {
    console.error("[Notifications] Insert error:", insertErr.message);
  }

  // 2. Gửi Web Push (VAPID) tới các thiết bị đã đăng ký
  if (!ensureVapidConfigured()) {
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
    url: input.targetUrl ?? "/m",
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
