import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/context";
import { jsonError } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { allowPasswordResetPending: true });
    const admin = createAdminClient();

    let allowedBranchIds: string[] = [];
    if (ctx.profile.role === "admin") {
      const { data: activeBranches } = await admin
        .from("branches")
        .select("id")
        .eq("is_active", true);
      allowedBranchIds = (activeBranches ?? []).map((b) => b.id as string);
    } else if (ctx.employee) {
      const { data: extraBranches } = await admin
        .from("employee_allowed_branches")
        .select("branch_id")
        .eq("employee_id", ctx.employee.id);
      allowedBranchIds = Array.from(
        new Set([
          ctx.employee.primary_branch_id,
          ...(extraBranches ?? []).map((b) => b.branch_id as string),
        ]),
      );
    }

    return NextResponse.json({
      ok: true,
      profile: ctx.profile,
      employee: ctx.employee,
      managerScopes: ctx.managerScopes,
      allowedBranchIds,
    });
  } catch (err) {
    return jsonError(err);
  }
}
