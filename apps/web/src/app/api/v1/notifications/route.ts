import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const markReadSchema = z.object({
  id: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();

    const { data, error } = await admin
      .from("notifications")
      .select("*")
      .eq("recipient_user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw new ApiError(500, "NOTIF_QUERY_FAILED", error.message);

    return NextResponse.json({
      ok: true,
      items: data ?? [],
      unreadCount: (data ?? []).filter((n) => !n.is_read).length,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const body = await parseJsonBody(request, markReadSchema);
    const admin = createAdminClient();
    const now = new Date().toISOString();

    if (body.markAll) {
      await admin
        .from("notifications")
        .update({ is_read: true, read_at: now })
        .eq("recipient_user_id", ctx.userId)
        .eq("is_read", false);
    } else if (body.id) {
      await admin
        .from("notifications")
        .update({ is_read: true, read_at: now })
        .eq("id", body.id)
        .eq("recipient_user_id", ctx.userId);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
