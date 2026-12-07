import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/context";
import { buildAuthMePayload } from "@/lib/auth/session-payload";
import { jsonError } from "@/lib/http/responses";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { allowPasswordResetPending: true });
    const payload = await buildAuthMePayload(ctx);
    return NextResponse.json(payload);
  } catch (err) {
    return jsonError(err);
  }
}
