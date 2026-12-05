import { changePasswordRequestSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { allowPasswordResetPending: true });
    const body = await parseJsonBody(request, changePasswordRequestSchema);

    const admin = createAdminClient();
    const { error: updateAuthErr } = await admin.auth.admin.updateUserById(
      ctx.userId,
      { password: body.newPassword },
    );

    if (updateAuthErr) {
      throw new ApiError(400, "PASSWORD_UPDATE_FAILED", updateAuthErr.message);
    }

    await admin
      .from("user_profiles")
      .update({
        must_change_password: false,
        last_password_changed_at: new Date().toISOString(),
      })
      .eq("id", ctx.userId);

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "AUTH_CHANGE_PASSWORD",
      entityType: "user_profiles",
      entityId: ctx.userId,
    });

    return NextResponse.json({ ok: true, mustChangePassword: false });
  } catch (err) {
    return jsonError(err);
  }
}
