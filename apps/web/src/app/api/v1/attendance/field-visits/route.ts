import { detectTravelSpeedAnomaly, fieldVisitCreateSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { isOwnedEmployeePhotoPath, requireAuth, requireEmployee } from "@/lib/auth/context";
import { reverseGeocodeNominatim } from "@/lib/geocoding/nominatim";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const employee = requireEmployee(ctx);
    const body = await parseJsonBody(request, fieldVisitCreateSchema);
    const admin = createAdminClient();

    if (!isOwnedEmployeePhotoPath(body.photoPath, employee.id)) {
      throw new ApiError(403, "INVALID_PHOTO_OWNER", "Đường dẫn ảnh không hợp lệ.");
    }

    const { data: existingByKey } = await admin
      .from("field_visit_logs")
      .select("*")
      .eq("employee_id", employee.id)
      .eq("client_idempotency_key", body.clientIdempotencyKey)
      .maybeSingle();

    if (existingByKey) {
      return NextResponse.json({ ok: true, idempotent: true, visit: existingByKey });
    }

    const { data: openSession } = await admin
      .from("attendance_records")
      .select("id, check_in_mode, check_in_at, check_in_lat, check_in_lng")
      .eq("employee_id", employee.id)
      .is("check_out_at", null)
      .order("check_in_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!openSession) {
      throw new ApiError(
        400,
        "NO_ACTIVE_SESSION",
        "Bạn cần Check-in trước khi ghi nhận chặng hiện trường bổ sung.",
      );
    }

    const now = new Date();
    const anomaly = detectTravelSpeedAnomaly({
      previousLatitude: openSession.check_in_lat,
      previousLongitude: openSession.check_in_lng,
      previousAt: new Date(openSession.check_in_at),
      currentLatitude: body.latitude,
      currentLongitude: body.longitude,
      currentAt: now,
    });

    if (anomaly.isAnomalous) {
      throw new ApiError(
        403,
        "LOCATION_SPEED_ANOMALY",
        "Tốc độ di chuyển giữa hai điểm bất thường.",
      );
    }

    const geo = await reverseGeocodeNominatim(body.latitude, body.longitude);
    const address = body.resolvedAddress?.trim() || geo.address;

    const { data: visit, error } = await admin
      .from("field_visit_logs")
      .insert({
        attendance_record_id: openSession.id,
        employee_id: employee.id,
        visited_at: now.toISOString(),
        latitude: body.latitude,
        longitude: body.longitude,
        accuracy_meters: body.accuracyMeters ?? null,
        resolved_address: address,
        photo_path: body.photoPath,
        note: body.note,
        client_idempotency_key: body.clientIdempotencyKey,
      })
      .select("*")
      .single();

    if (error || !visit) {
      throw new ApiError(500, "FIELD_VISIT_FAILED", "Không thể ghi nhận chặng hiện trường.");
    }

    return NextResponse.json({ ok: true, visit }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
