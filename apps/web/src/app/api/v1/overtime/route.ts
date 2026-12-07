import {
  overtimeRequestCreateSchema,
  overtimeRequestUpdateSchema,
} from "@chamcong/shared";
import { NextResponse } from "next/server";
import { getApproverUserIdsForEmployee } from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireEmployee } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { notifyUsers } from "@/lib/notifications/service";
import { createAdminClient } from "@/lib/supabase/admin";

function normalizeTime(value: string): string {
  return value.length === 5 ? `${value}:00` : value;
}

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();
    const isSelfScope = new URL(request.url).searchParams.get("scope") === "self";

    let query = admin
      .from("overtime_requests")
      .select(
        "*, employees!inner(id, employee_code, full_name, primary_branch_id, department_id)",
      )
      .order("work_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200);

    if (isSelfScope || ctx.profile.role === "employee") {
      if (!ctx.employee) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.eq("employee_id", ctx.employee.id);
    }

    const { data, error } = await query;
    if (error) {
      throw new ApiError(500, "OVERTIME_QUERY_FAILED", error.message);
    }

    const items = (data ?? []).filter((row) => {
      if (isSelfScope || ctx.profile.role === "employee") {
        return Boolean(ctx.employee && row.employee_id === ctx.employee.id);
      }
      if (ctx.profile.role === "superadmin") {
        return true;
      }
      const emp = row.employees as {
        id: string;
        primary_branch_id: string;
        department_id: string;
      };
      if (ctx.profile.role === "admin") {
        return ctx.adminBranchIds.includes(emp.primary_branch_id);
      }
      if (ctx.profile.role === "manager" && ctx.employee) {
        return (
          emp.id === ctx.employee.id ||
          ctx.managerScopes.some(
            (s) =>
              (s.branch_id === null || s.branch_id === emp.primary_branch_id) &&
              (s.department_id === null || s.department_id === emp.department_id),
          )
        );
      }
      return false;
    });

    return NextResponse.json({ ok: true, items });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const employee = requireEmployee(ctx);
    const body = await parseJsonBody(request, overtimeRequestCreateSchema);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("overtime_requests")
      .insert({
        employee_id: employee.id,
        work_date: body.workDate,
        start_time: normalizeTime(body.startTime),
        end_time: normalizeTime(body.endTime),
        requested_hours: body.requestedHours,
        reason: body.reason,
        status: "pending",
      })
      .select("*")
      .single();

    if (error || !created) {
      throw new ApiError(
        500,
        "OVERTIME_CREATE_FAILED",
        error?.message || "Không thể tạo phiếu đăng ký tăng ca.",
      );
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: employee.primary_branch_id,
      action: "OVERTIME_REQUEST_CREATE",
      entityType: "overtime_requests",
      entityId: created.id,
      afterData: created,
    });

    const approvers = await getApproverUserIdsForEmployee(employee.id);
    await notifyUsers({
      recipientUserIds: approvers,
      eventType: "OVERTIME_REQUEST_PENDING",
      title: "Có phiếu đăng ký tăng ca (OT) mới",
      body: `${employee.full_name} đăng ký tăng ca ${body.requestedHours}h ngày ${body.workDate}.`,
      targetUrl: "/admin/approvals",
      metadata: { overtimeRequestId: created.id },
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const employee = requireEmployee(ctx);
    const body = await parseJsonBody(request, overtimeRequestUpdateSchema);
    const admin = createAdminClient();

    const { data: existing } = await admin
      .from("overtime_requests")
      .select("*")
      .eq("id", body.id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "OVERTIME_NOT_FOUND", "Không tìm thấy phiếu tăng ca.");
    }

    if (existing.employee_id !== employee.id) {
      throw new ApiError(403, "FORBIDDEN", "Bạn chỉ có thể sửa phiếu của chính mình.");
    }

    if (existing.status !== "pending") {
      throw new ApiError(
        409,
        "ALREADY_DECIDED",
        "Phiếu đã được HR/Admin xử lý nên không thể chỉnh sửa.",
      );
    }

    const { data: updated, error } = await admin
      .from("overtime_requests")
      .update({
        work_date: body.workDate,
        start_time: normalizeTime(body.startTime),
        end_time: normalizeTime(body.endTime),
        requested_hours: body.requestedHours,
        reason: body.reason,
      })
      .eq("id", existing.id)
      .eq("status", "pending")
      .select("*")
      .single();

    if (error || !updated) {
      throw new ApiError(
        500,
        "OVERTIME_UPDATE_FAILED",
        error?.message || "Không thể cập nhật phiếu tăng ca.",
      );
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: employee.primary_branch_id,
      action: "OVERTIME_REQUEST_UPDATE",
      entityType: "overtime_requests",
      entityId: updated.id,
      beforeData: existing,
      afterData: updated,
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return jsonError(err);
  }
}
