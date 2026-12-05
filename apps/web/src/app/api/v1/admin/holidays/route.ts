import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const createHolidaySchema = z.object({
  holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().trim().min(2).max(150),
  isNational: z.boolean().default(true),
  isPaid: z.boolean().default(true),
});

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("holidays")
      .select("*")
      .order("holiday_date", { ascending: true });
    if (error) throw new ApiError(500, "QUERY_FAILED", error.message);
    return NextResponse.json({ ok: true, items: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const body = await parseJsonBody(request, createHolidaySchema);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("holidays")
      .insert({
        holiday_date: body.holidayDate,
        name: body.name,
        is_national: body.isNational,
        is_paid: body.isPaid,
      })
      .select("*")
      .single();

    if (error || !created) throw new ApiError(409, "HOLIDAY_CREATE_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "HOLIDAY_CREATE",
      entityType: "holidays",
      entityId: created.id,
      afterData: created,
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) throw new ApiError(400, "MISSING_ID", "Thiếu id ngày lễ.");

    const admin = createAdminClient();
    const { error } = await admin.from("holidays").delete().eq("id", id);
    if (error) throw new ApiError(500, "HOLIDAY_DELETE_FAILED", error.message);

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "HOLIDAY_DELETE",
      entityType: "holidays",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
