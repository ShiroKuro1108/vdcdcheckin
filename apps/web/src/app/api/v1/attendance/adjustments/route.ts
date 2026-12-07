import {
  attendanceAdjustmentCreateSchema,
  attendanceAdjustmentUpdateSchema,
} from "@chamcong/shared";
import { NextResponse } from "next/server";
import { getApproverUserIdsForEmployee } from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireEmployee } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { notifyUsers } from "@/lib/notifications/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();
    const isSelfScope = new URL(request.url).searchParams.get("scope") === "self";

    let query = admin
      .from("attendance_adjustments")
      .select("*, employees!inner(id, employee_code, full_name, primary_branch_id, department_id)")
      .order("created_at", { ascending: false })
      .limit(100);

    if (isSelfScope || ctx.profile.role === "employee") {
      if (!ctx.employee) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.eq("employee_id", ctx.employee.id);
    }

    const { data, error } = await query;
    if (error) {
      throw new ApiError(500, "QUERY_FAILED", error.message);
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
    const body = await parseJsonBody(request, attendanceAdjustmentCreateSchema);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("attendance_adjustments")
      .insert({
        employee_id: employee.id,
        attendance_record_id: body.attendanceRecordId ?? null,
        work_date: body.workDate,
        adjustment_type: body.adjustmentType,
        requested_check_in_at: body.requestedCheckInAt ?? null,
        requested_check_out_at: body.requestedCheckOutAt ?? null,
        reason: body.reason,
        status: "pending",
      })
      .select("*")
      .single();

    if (error || !created) {
      throw new ApiError(500, "CREATE_ADJUSTMENT_FAILED", error?.message || "Lỗi tạo giải trình.");
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "ATTENDANCE_ADJUSTMENT_CREATE",
      entityType: "attendance_adjustments",
      entityId: created.id,
      afterData: created,
    });

    const approvers = await getApproverUserIdsForEmployee(employee.id);
    await notifyUsers({
      recipientUserIds: approvers,
      eventType: "ATTENDANCE_ADJUSTMENT_PENDING",
      title: "Có đơn giải trình công mới",
      body: `${employee.full_name} gửi giải trình ngày ${body.workDate}.`,
      targetUrl: "/admin",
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
    const body = await parseJsonBody(request, attendanceAdjustmentUpdateSchema);
    const admin = createAdminClient();

    const { data: existing } = await admin
      .from("attendance_adjustments")
      .select("*")
      .eq("id", body.id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "ADJUSTMENT_NOT_FOUND", "Không tìm thấy đơn giải trình.");
    }

    if (existing.employee_id !== employee.id) {
      throw new ApiError(403, "FORBIDDEN", "Bạn chỉ có thể sửa giải trình của chính mình.");
    }

    if (existing.status !== "pending") {
      throw new ApiError(
        409,
        "ALREADY_DECIDED",
        "Đơn giải trình đã được HR/Admin xử lý nên không thể chỉnh sửa.",
      );
    }

    const { data: updated, error } = await admin
      .from("attendance_adjustments")
      .update({
        attendance_record_id: body.attendanceRecordId ?? existing.attendance_record_id,
        work_date: body.workDate,
        adjustment_type: body.adjustmentType,
        requested_check_in_at: body.requestedCheckInAt ?? null,
        requested_check_out_at: body.requestedCheckOutAt ?? null,
        reason: body.reason,
      })
      .eq("id", existing.id)
      .eq("status", "pending")
      .select("*")
      .single();

    if (error || !updated) {
      throw new ApiError(
        500,
        "ADJUSTMENT_UPDATE_FAILED",
        error?.message || "Không thể cập nhật đơn giải trình.",
      );
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: employee.primary_branch_id,
      action: "ATTENDANCE_ADJUSTMENT_UPDATE",
      entityType: "attendance_adjustments",
      entityId: updated.id,
      beforeData: existing,
      afterData: updated,
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return jsonError(err);
  }
}
