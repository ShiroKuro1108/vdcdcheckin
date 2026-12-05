import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/context";
import { jsonError } from "@/lib/http/responses";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { allowPasswordResetPending: true });
    return NextResponse.json({
      ok: true,
      profile: ctx.profile,
      employee: ctx.employee,
      managerScopes: ctx.managerScopes,
    });
  } catch (err) {
    return jsonError(err);
  }
}
