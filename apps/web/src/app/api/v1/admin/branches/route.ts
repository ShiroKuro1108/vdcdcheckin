import { adminBranchSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const branchPatchSchema = adminBranchSchema.partial().extend({
  id: z.string().uuid(),
});

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("branches")
      .select("*")
      .order("code", { ascending: true });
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
    const body = await parseJsonBody(request, adminBranchSchema);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("branches")
      .insert({
        code: body.code,
        name: body.name,
        address: body.address,
        latitude: body.latitude,
        longitude: body.longitude,
        geofence_radius_meters: body.geofenceRadiusMeters,
        timezone: body.timezone ?? null,
        is_active: body.isActive,
      })
      .select("*")
      .single();

    if (error || !created) throw new ApiError(409, "BRANCH_CREATE_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "BRANCH_CREATE",
      entityType: "branches",
      entityId: created.id,
      afterData: created,
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["admin"]);
    const body = await parseJsonBody(request, branchPatchSchema);
    const admin = createAdminClient();

    const patch: Record<string, unknown> = {};
    if (body.code !== undefined) patch.code = body.code;
    if (body.name !== undefined) patch.name = body.name;
    if (body.address !== undefined) patch.address = body.address;
    if (body.latitude !== undefined) patch.latitude = body.latitude;
    if (body.longitude !== undefined) patch.longitude = body.longitude;
    if (body.geofenceRadiusMeters !== undefined) {
      patch.geofence_radius_meters = body.geofenceRadiusMeters;
    }
    if (body.timezone !== undefined) patch.timezone = body.timezone;
    if (body.isActive !== undefined) patch.is_active = body.isActive;

    const { data: updated, error } = await admin
      .from("branches")
      .update(patch)
      .eq("id", body.id)
      .select("*")
      .single();

    if (error || !updated) throw new ApiError(404, "BRANCH_UPDATE_FAILED", error?.message || "Lỗi.");

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "BRANCH_UPDATE",
      entityType: "branches",
      entityId: body.id,
      afterData: updated,
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return jsonError(err);
  }
}
