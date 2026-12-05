import { webPushSubscribeSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/context";
import { getPublicEnv } from "@/lib/env";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const unsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const env = getPublicEnv();
    return NextResponse.json({
      ok: true,
      webPushConfigured: env.webPushConfigured,
      vapidPublicKey: env.vapidPublicKey,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const body = await parseJsonBody(request, webPushSubscribeSchema);
    const admin = createAdminClient();

    const { error } = await admin.from("web_push_subscriptions").upsert(
      {
        user_id: ctx.userId,
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth_secret: body.keys.auth,
        user_agent: body.userAgent ?? request.headers.get("user-agent") ?? null,
        is_active: true,
      },
      { onConflict: "user_id,endpoint" },
    );

    if (error) throw new ApiError(500, "PUSH_SUBSCRIBE_FAILED", error.message);

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const body = await parseJsonBody(request, unsubscribeSchema);
    const admin = createAdminClient();

    await admin
      .from("web_push_subscriptions")
      .update({ is_active: false })
      .eq("user_id", ctx.userId)
      .eq("endpoint", body.endpoint);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
