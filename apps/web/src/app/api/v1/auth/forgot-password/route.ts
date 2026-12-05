import { forgotPasswordRequestSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Luôn trả về phản hồi đồng nhất, không tiết lộ tài khoản có tồn tại hay không.
 */
export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, forgotPasswordRequestSchema);
    const env = getServerEnv();

    if (env.supabaseAdminConfigured) {
      const admin = createAdminClient();
      const identifier = body.identifier.trim().toLowerCase();

      const { data: byEmail } = await admin
        .from("employees")
        .select("id, user_id, work_email")
        .eq("work_email", identifier)
        .maybeSingle<{ id: string; user_id: string | null; work_email: string }>();

      const employee =
        byEmail ??
        (
          await admin
            .from("employees")
            .select("id, user_id, work_email")
            .eq("employee_code", body.identifier.trim())
            .maybeSingle<{ id: string; user_id: string | null; work_email: string }>()
        ).data;

      await admin.from("password_reset_requests").insert({
        user_id: employee?.user_id ?? null,
        employee_id: employee?.id ?? null,
        requested_identifier: body.identifier.trim(),
        status: "pending",
      });
    }

    return NextResponse.json({
      ok: true,
      message:
        "Nếu thông tin khớp với hồ sơ doanh nghiệp, yêu cầu đặt lại mật khẩu đã được ghi nhận để xử lý.",
    });
  } catch (err) {
    return jsonError(err);
  }
}
