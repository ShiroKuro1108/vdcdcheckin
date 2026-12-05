import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth/context";
import { ApiError, jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get("page") || "1"));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || "30")));
    const action = searchParams.get("action");
    const actorRole = searchParams.get("role");
    const entityType = searchParams.get("entityType");
    const branchId = searchParams.get("branchId");

    if (ctx.profile.role === "admin" && ctx.adminBranchIds.length === 0) {
      return NextResponse.json({ ok: true, items: [], total: 0, page, pageSize });
    }

    const admin = createAdminClient();
    let query = admin
      .from("audit_logs")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (ctx.profile.role === "admin") {
      query = query.in("branch_id", ctx.adminBranchIds);
      if (branchId) {
        if (!ctx.adminBranchIds.includes(branchId)) {
          return NextResponse.json({ ok: true, items: [], total: 0, page, pageSize });
        }
        query = query.eq("branch_id", branchId);
      }
    } else if (branchId) {
      query = query.eq("branch_id", branchId);
    }

    if (action) query = query.eq("action", action);
    if (actorRole) query = query.eq("actor_role", actorRole);
    if (entityType) query = query.eq("entity_type", entityType);

    const { data, count, error } = await query;
    if (error) throw new ApiError(500, "AUDIT_QUERY_FAILED", error.message);

    return NextResponse.json({
      ok: true,
      items: data ?? [],
      total: count ?? (data?.length ?? 0),
      page,
      pageSize,
    });
  } catch (err) {
    return jsonError(err);
  }
}
