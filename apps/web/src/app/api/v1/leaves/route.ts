import {
  calculateDeductedLeaveDays,
  computeSandwichSpans,
  leaveRequestCreateSchema,
} from "@chamcong/shared";
import { NextResponse } from "next/server";
import {
  getApproverUserIdsForEmployee,
  getCompanySettings,
} from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireEmployee } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { notifyUsers } from "@/lib/notifications/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();

    let query = admin
      .from("leave_requests")
      .select(
        "*, employees!inner(id, employee_code, full_name, primary_branch_id, department_id)",
      )
      .order("created_at", { ascending: false })
      .limit(200);

    if (ctx.profile.role === "employee" && ctx.employee) {
      query = query.eq("employee_id", ctx.employee.id);
    }

    const { data, error } = await query;
    if (error) {
      throw new ApiError(500, "LEAVE_QUERY_FAILED", error.message);
    }

    const items = (data ?? []).filter((row) => {
      if (ctx.profile.role === "superadmin" || ctx.profile.role === "employee") {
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
    const body = await parseJsonBody(request, leaveRequestCreateSchema);
    const admin = createAdminClient();
    const settings = await getCompanySettings();

    // 1. Kiểm tra trùng khoảng thời gian với đơn đang chờ hoặc đã duyệt
    const { data: overlaps } = await admin
      .from("leave_requests")
      .select("id, start_date, end_date, duration_type")
      .eq("employee_id", employee.id)
      .in("status", ["pending", "approved", "cancel_requested"])
      .lte("start_date", body.endDate)
      .gte("end_date", body.startDate);

    if (overlaps && overlaps.length > 0) {
      throw new ApiError(
        409,
        "LEAVE_OVERLAP",
        "Khoảng ngày nghỉ bị trùng với đơn nghỉ phép đã có.",
      );
    }

    // 2. Lấy ngày nghỉ lễ & tính số ngày công bị trừ
    const { data: holidayRows } = await admin
      .from("holidays")
      .select("holiday_date")
      .gte("holiday_date", body.startDate)
      .lte("holiday_date", body.endDate);

    const holidayDates = (holidayRows ?? []).map((h) => h.holiday_date as string);
    const deductedDays = calculateDeductedLeaveDays({
      startDate: body.startDate,
      endDate: body.endDate,
      durationType: body.durationType,
      weeklyOffDays: settings.weekly_off_days,
      holidayDates,
    });

    if (deductedDays <= 0) {
      throw new ApiError(
        400,
        "ZERO_WORKING_LEAVE_DAYS",
        "Khoảng thời gian chọn chỉ gồm ngày nghỉ tuần hoặc ngày lễ.",
      );
    }

    // 3. Kiểm tra số dư phép năm (trừ nghỉ không lương)
    const year = Number(body.startDate.slice(0, 4));
    let balanceRow: {
      id: string;
      entitled_days: number;
      carried_over_days: number;
      used_days: number;
      pending_days: number;
    } | null = null;

    if (body.leaveType !== "unpaid") {
      const { data: bal } = await admin
        .from("leave_balances")
        .select("*")
        .eq("employee_id", employee.id)
        .eq("year", year)
        .eq("leave_type", body.leaveType)
        .maybeSingle();

      balanceRow = bal;
      if (bal) {
        const remaining =
          Number(bal.entitled_days) +
          Number(bal.carried_over_days) -
          Number(bal.used_days) -
          Number(bal.pending_days);

        if (deductedDays > remaining) {
          throw new ApiError(
            422,
            "INSUFFICIENT_LEAVE_BALANCE",
            `Số dư phép còn lại (${remaining} ngày) không đủ cho đơn ${deductedDays} ngày.`,
          );
        }
      }
    }

    // 4. Tính trước cảnh báo Sandwich Rule nếu bật
    let sandwichPreview: ReturnType<typeof computeSandwichSpans> = [];
    if (settings.enable_sandwich_rule) {
      const { data: adjacent } = await admin
        .from("leave_requests")
        .select("start_date, end_date")
        .eq("employee_id", employee.id)
        .eq("status", "approved")
        .eq("is_system_generated", false);

      sandwichPreview = computeSandwichSpans({
        startDate: body.startDate,
        endDate: body.endDate,
        adjacentApprovedRanges: (adjacent ?? []).map((a) => ({
          startDate: a.start_date as string,
          endDate: a.end_date as string,
        })),
        weeklyOffDays: settings.weekly_off_days,
        holidayDates,
        enableSandwichRule: true,
      });
    }

    const { data: created, error: insertErr } = await admin
      .from("leave_requests")
      .insert({
        employee_id: employee.id,
        leave_type: body.leaveType,
        duration_type: body.durationType,
        start_date: body.startDate,
        end_date: body.endDate,
        deducted_days: deductedDays,
        reason: body.reason,
        status: "pending",
      })
      .select("*")
      .single();

    if (insertErr || !created) {
      throw new ApiError(500, "LEAVE_CREATE_FAILED", insertErr?.message || "Lỗi tạo đơn phép.");
    }

    if (balanceRow) {
      await admin
        .from("leave_balances")
        .update({
          pending_days: Number(balanceRow.pending_days) + deductedDays,
        })
        .eq("id", balanceRow.id);
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "LEAVE_REQUEST_CREATE",
      entityType: "leave_requests",
      entityId: created.id,
      afterData: created,
    });

    const approvers = await getApproverUserIdsForEmployee(employee.id);
    await notifyUsers({
      recipientUserIds: approvers,
      eventType: "LEAVE_REQUEST_PENDING",
      title: "Có đơn nghỉ phép mới cần duyệt",
      body: `${employee.full_name} xin nghỉ ${deductedDays} ngày (${body.startDate} - ${body.endDate}).`,
      targetUrl: "/admin",
      metadata: { leaveRequestId: created.id },
    });

    return NextResponse.json(
      { ok: true, item: created, sandwichPreview },
      { status: 201 },
    );
  } catch (err) {
    return jsonError(err);
  }
}
