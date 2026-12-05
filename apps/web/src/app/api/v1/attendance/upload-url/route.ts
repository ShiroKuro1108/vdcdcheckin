import { formatWorkDate, uploadPhotoUrlRequestSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { requireAuth, requireEmployee } from "@/lib/auth/context";
import { getCompanySettings } from "@/lib/attendance/helpers";
import { ApiError, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const employee = requireEmployee(ctx);
    const body = await parseJsonBody(request, uploadPhotoUrlRequestSchema);
    const settings = await getCompanySettings();

    const workDate = formatWorkDate(new Date(), settings.timezone);
    const ext = EXT_BY_MIME[body.contentType] ?? "jpg";
    const storagePath = `${employee.id}/${workDate}/${body.kind}-${crypto.randomUUID()}.${ext}`;

    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from("attendance-photos")
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      throw new ApiError(
        500,
        "UPLOAD_URL_FAILED",
        "Không thể tạo liên kết tải ảnh lên kho lưu trữ.",
      );
    }

    return NextResponse.json({
      ok: true,
      bucket: "attendance-photos",
      path: data.path,
      token: data.token,
      signedUrl: data.signedUrl,
    });
  } catch (err) {
    return jsonError(err);
  }
}
