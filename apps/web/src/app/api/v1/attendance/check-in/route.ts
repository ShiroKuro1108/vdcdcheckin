import {
  type AttendanceApprovalStatus,
  type Branch,
  checkInRequestSchema,
  detectTravelSpeedAnomaly,
  evaluateCheckIn,
  getLocalDateTimeParts,
  isWithinGeofence,
} from "@chamcong/shared";
import { NextResponse } from "next/server";
import {
  getApproverUserIdsForEmployee,
  getCompanySettings,
  resolveShiftForEmployee,
} from "@/lib/attendance/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireEmployee } from "@/lib/auth/context";
import { reverseGeocodeNominatim } from "@/lib/geocoding/nominatim";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { notifyUsers } from "@/lib/notifications/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const employee = requireEmployee(ctx);
    const body = await parseJsonBody(request, checkInRequestSchema);
    const admin = createAdminClient();
    const settings = await getCompanySettings();

    // 1. Kiểm tra đường dẫn ảnh thuộc đúng chủ sở hữu
    if (!body.photoPath.startsWith(`${employee.id}/`)) {
      throw new ApiError(403, "INVALID_PHOTO_OWNER", "Đường dẫn ảnh không hợp lệ.");
    }

    // 2. Idempotency key: trả về bản ghi cũ nếu client gửi lại do rớt mạng
    const { data: existingByKey } = await admin
      .from("attendance_records")
      .select("*")
      .eq("employee_id", employee.id)
      .eq("client_idempotency_key", body.clientIdempotencyKey)
      .maybeSingle();

    if (existingByKey) {
      return NextResponse.json({ ok: true, idempotent: true, record: existingByKey });
    }

    // 3. Kiểm tra chính sách kênh Mobile Web
    if (body.channel === "mobile_web") {
      if (!settings.allow_mobile_web) {
        throw new ApiError(
          403,
          "MOBILE_WEB_DISABLED",
          "Doanh nghiệp hiện tắt tính năng chấm công qua trình duyệt Mobile Web.",
        );
      }
      if (settings.mobile_web_policy === "branch_only" && body.mode !== "branch") {
        throw new ApiError(
          403,
          "MOBILE_WEB_BRANCH_ONLY",
          "Chính sách hiện tại chỉ cho phép chấm công tại chi nhánh trên Mobile Web.",
        );
      }
    }

    const now = new Date();
    const checkInAt = body.isLateSync && body.capturedAt ? new Date(body.capturedAt) : now;
    const { workDate } = getLocalDateTimeParts(checkInAt, settings.timezone);

    // 4. Chặn chấm công trùng trong cùng ngày làm việc
    const { data: existingToday } = await admin
      .from("attendance_records")
      .select("id, check_in_at, check_out_at")
      .eq("employee_id", employee.id)
      .eq("work_date", workDate)
      .maybeSingle();

    if (existingToday) {
      throw new ApiError(
        409,
        "ALREADY_CHECKED_IN",
        "Bạn đã có bản ghi Check-in trong ngày hôm nay.",
      );
    }

    // 5. Chống giả mạo tốc độ di chuyển GPS bất thường
    const { data: recentRecord } = await admin
      .from("attendance_records")
      .select("check_in_at, check_in_lat, check_in_lng")
      .eq("employee_id", employee.id)
      .order("check_in_at", { ascending: false })
      .limit(1)
      .maybeSingle<{
        check_in_at: string;
        check_in_lat: number;
        check_in_lng: number;
      }>();

    if (recentRecord) {
      const anomaly = detectTravelSpeedAnomaly({
        previousLatitude: recentRecord.check_in_lat,
        previousLongitude: recentRecord.check_in_lng,
        previousAt: new Date(recentRecord.check_in_at),
        currentLatitude: body.latitude,
        currentLongitude: body.longitude,
        currentAt: checkInAt,
      });

      if (anomaly.isAnomalous) {
        await writeAuditLog({
          actorUserId: ctx.userId,
          actorRole: ctx.profile.role,
          action: "ATTENDANCE_SPOOFING_SUSPECTED",
          entityType: "attendance_records",
          entityId: employee.id,
          metadata: {
            mode: body.mode,
            distanceMeters: anomaly.distanceMeters,
            speedMps: anomaly.speedMps,
          },
        });
        throw new ApiError(
          403,
          "LOCATION_SPEED_ANOMALY",
          "Phát hiện tốc độ di chuyển GPS bất thường. Giao dịch bị từ chối.",
        );
      }
    }

    // 6. Xử lý 3 chế độ Check-in hợp lệ
    let matchedBranchId: string | null = null;
    let approvalStatus: AttendanceApprovalStatus = "auto_approved";

    if (body.mode === "branch") {
      let branchQuery = admin
        .from("branches")
        .select("*")
        .eq("is_active", true);

      if (ctx.profile.role !== "admin") {
        const { data: allowedRows } = await admin
          .from("employee_allowed_branches")
          .select("branch_id")
          .eq("employee_id", employee.id);

        const allowedIds = Array.from(
          new Set([
            employee.primary_branch_id,
            ...(allowedRows ?? []).map((r) => r.branch_id as string),
          ]),
        );
        branchQuery = branchQuery.in("id", allowedIds);
      }

      const { data: branches } = await branchQuery;

      const candidates = (branches ?? []) as Branch[];
      let bestMatch: { branch: Branch; distanceMeters: number } | null = null;

      for (const branch of candidates) {
        const check = isWithinGeofence(
          { latitude: body.latitude, longitude: body.longitude },
          { latitude: branch.latitude, longitude: branch.longitude },
          branch.geofence_radius_meters,
        );
        if (check.within && (!bestMatch || check.distanceMeters < bestMatch.distanceMeters)) {
          bestMatch = { branch, distanceMeters: check.distanceMeters };
        }
      }

      if (!bestMatch) {
        throw new ApiError(
          422,
          "OUTSIDE_BRANCH_GEOFENCE",
          "Vị trí hiện tại nằm ngoài bán kính chi nhánh được phép chấm công.",
        );
      }

      matchedBranchId = bestMatch.branch.id;
    } else if (body.mode === "field") {
      if (!employee.can_field_check_in) {
        throw new ApiError(
          403,
          "FIELD_CHECKIN_FORBIDDEN",
          "Tài khoản chưa được cấp quyền chấm công hiện trường.",
        );
      }

      const requireReviewForMobileWeb =
        body.channel === "mobile_web" &&
        settings.mobile_web_policy === "field_requires_review";

      approvalStatus =
        employee.field_auto_approve && !requireReviewForMobileWeb
          ? "auto_approved"
          : "pending_review";
    } else if (body.mode === "wfh") {
      if (!employee.can_wfh_check_in) {
        const { data: approvedWfh } = await admin
          .from("wfh_requests")
          .select("id")
          .eq("employee_id", employee.id)
          .eq("work_date", workDate)
          .eq("status", "approved")
          .maybeSingle();

        if (!approvedWfh) {
          throw new ApiError(
            403,
            "WFH_NOT_AUTHORIZED",
            "Bạn chưa được cấp quyền WFH hoặc chưa có đơn WFH được duyệt cho hôm nay.",
          );
        }
      }
    }

    // 7. Quy đổi địa chỉ máy chủ & tính đi muộn theo ca
    const geo = await reverseGeocodeNominatim(body.latitude, body.longitude);
    const serverAddress = body.resolvedAddress?.trim() || geo.address;
    const shift = await resolveShiftForEmployee(
      employee.id,
      employee.default_shift_id,
      workDate,
    );
    const evalIn = evaluateCheckIn({
      checkInAt,
      shift,
      timeZone: settings.timezone,
    });

    const { data: inserted, error: insertErr } = await admin
      .from("attendance_records")
      .insert({
        employee_id: employee.id,
        work_date: evalIn.workDate,
        shift_id: shift.id,
        branch_id: matchedBranchId,
        check_in_mode: body.mode,
        check_in_channel: body.channel,
        check_in_at: checkInAt.toISOString(),
        is_late_sync: Boolean(body.isLateSync),
        check_in_lat: body.latitude,
        check_in_lng: body.longitude,
        check_in_accuracy_meters: body.accuracyMeters ?? null,
        check_in_address: serverAddress,
        check_in_photo_path: body.photoPath,
        device_integrity: body.deviceIntegrity ?? {},
        field_note: body.fieldNote ?? null,
        approval_status: approvalStatus,
        late_minutes: evalIn.lateMinutes,
        day_status: evalIn.dayStatus,
        client_idempotency_key: body.clientIdempotencyKey,
      })
      .select("*")
      .single();

    if (insertErr || !inserted) {
      throw new ApiError(
        409,
        "CHECKIN_CONFLICT",
        insertErr?.message || "Không thể tạo bản ghi Check-in.",
      );
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      action: "ATTENDANCE_CHECK_IN",
      entityType: "attendance_records",
      entityId: inserted.id,
      afterData: {
        mode: body.mode,
        channel: body.channel,
        workDate: evalIn.workDate,
        approvalStatus,
      },
    });

    if (approvalStatus === "pending_review") {
      const approvers = await getApproverUserIdsForEmployee(employee.id);
      await notifyUsers({
        recipientUserIds: approvers,
        eventType: "FIELD_CHECKIN_PENDING",
        title: "Có bản ghi Check-in hiện trường cần rà soát",
        body: `${employee.full_name} (${employee.employee_code}) vừa Check-in hiện trường tại ${serverAddress}.`,
        targetUrl: "/admin",
        metadata: { attendanceRecordId: inserted.id },
      });
    }

    return NextResponse.json({ ok: true, record: inserted }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
