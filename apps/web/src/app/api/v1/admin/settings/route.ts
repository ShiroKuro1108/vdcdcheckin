import { NextResponse } from "next/server";
import { z } from "zod";
import { getCompanySettings, invalidateCompanySettingsCache } from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const patchSettingsSchema = z.object({
  company_name: z.string().trim().min(2).max(200).optional(),
  tax_code: z.string().trim().max(50).nullable().optional(),
  default_work_hours_per_day: z.number().min(1).max(24).optional(),
  default_late_grace_minutes: z.number().int().min(0).max(180).optional(),
  default_half_day_hours_threshold: z.number().min(0).max(24).optional(),
  require_photo_on_check_in: z.boolean().optional(),
  require_photo_on_check_out: z.boolean().optional(),
  allow_mobile_web: z.boolean().optional(),
  mobile_web_policy: z
    .enum(["all", "branch_only", "field_requires_review"])
    .optional(),
  enable_sandwich_rule: z.boolean().optional(),
  allow_same_day_ot_offset: z.boolean().optional(),
  auto_checkout_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  standard_workdays_mode: z.enum(["calendar_weekdays", "fixed_days"]).optional(),
  fixed_standard_workdays: z.number().min(1).max(31).optional(),
  weekly_off_days: z.array(z.number().int().min(0).max(6)).optional(),
  photo_retention_months: z.number().int().min(1).max(120).optional(),
  require_admin_2fa: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const settings = await getCompanySettings();
    return NextResponse.json({ ok: true, settings });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin"]);
    const body = await parseJsonBody(request, patchSettingsSchema);
    const before = await getCompanySettings();
    const admin = createAdminClient();

    const { data: updated, error } = await admin
      .from("company_settings")
      .update(body)
      .eq("singleton_key", true)
      .select("*")
      .single();

    if (error || !updated) {
      throw new ApiError(500, "SETTINGS_UPDATE_FAILED", error?.message || "Lỗi cập nhật.");
    }

    invalidateCompanySettingsCache();

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "COMPANY_SETTINGS_UPDATE",
      entityType: "company_settings",
      entityId: "singleton",
      beforeData: before,
      afterData: updated,
    });

    return NextResponse.json({ ok: true, settings: updated });
  } catch (err) {
    return jsonError(err);
  }
}
