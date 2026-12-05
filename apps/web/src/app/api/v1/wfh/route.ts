import { wfhRequestCreateSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { getApproverUserIdsForEmployee } from "@/lib/attendance/helpers";
import { requireAuth, requireEmployee } from "@/lib/auth/context";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { notifyUsers } from "@/lib/notifications/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();

    let query = admin
      .from("wfh_requests")
      .select("*, employees!inner(id, employee_code, full_name)")
      .order("work_date", { ascending: false })
      .limit(100);

    if (ctx.profile.role === "employee" && ctx.employee) {
      query = query.eq("employee_id", ctx.employee.id);
    }

    const { data, error } = await query;
    if (error) throw new ApiError(500, "WFH_QUERY_FAILED", error.message);

    return NextResponse.json({ ok: true, items: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const employee = requireEmployee(ctx);
    const body = await parseJsonBody(request, wfhRequestCreateSchema);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("wfh_requests")
      .insert({
        employee_id: employee.id,
        work_date: body.workDate,
        reason: body.reason,
        status: "pending",
      })
      .select("*")
      .single();

    if (error || !created) {
      throw new ApiError(409, "WFH_CREATE_FAILED", "Đã có đơn WFH trong ngày này hoặc dữ liệu không hợp lệ.");
    }

    const approvers = await getApproverUserIdsForEmployee(employee.id);
    await notifyUsers({
      recipientUserIds: approvers,
      eventType: "WFH_REQUEST_PENDING",
      title: "Có đăng ký làm việc từ xa (WFH)",
      body: `${employee.full_name} đăng ký WFH ngày ${body.workDate}.`,
      targetUrl: "/admin",
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
