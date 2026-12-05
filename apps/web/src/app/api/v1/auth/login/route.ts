import { loginRequestSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit/logger";
import { getServerEnv } from "@/lib/env";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const env = getServerEnv();
    if (!env.supabaseAdminConfigured) {
      throw new ApiError(503, "SUPABASE_NOT_CONFIGURED", "Supabase chưa được cấu hình.");
    }

    const body = await parseJsonBody(request, loginRequestSchema);
    const supabase = await createClient();
    const admin = createAdminClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error || !data.user || !data.session) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
    }

    const { data: profile } = await admin
      .from("user_profiles")
      .select("id, email, role, is_active, must_change_password")
      .eq("id", data.user.id)
      .maybeSingle();

    if (!profile || !profile.is_active) {
      await supabase.auth.signOut();
      throw new ApiError(403, "ACCOUNT_LOCKED", "Tài khoản đang bị khóa hoặc chưa kích hoạt.");
    }

    const { data: employee } = await admin
      .from("employees")
      .select("id, employee_code, full_name, employment_status")
      .eq("user_id", data.user.id)
      .maybeSingle();

    if (employee && employee.employment_status !== "active") {
      await supabase.auth.signOut();
      throw new ApiError(403, "EMPLOYEE_INACTIVE", "Hồ sơ nhân sự không còn hoạt động.");
    }

    await writeAuditLog({
      actorUserId: data.user.id,
      actorRole: profile.role,
      action: "AUTH_LOGIN",
      entityType: "user_profiles",
      entityId: data.user.id,
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: profile.id,
        email: profile.email,
        role: profile.role,
        mustChangePassword: profile.must_change_password,
        employee,
      },
      // Phục vụ cho Mobile App (Bearer JWT); trên Web/PWA trình duyệt dùng HTTP-only Cookie
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at,
    });
  } catch (err) {
    return jsonError(err);
  }
}
