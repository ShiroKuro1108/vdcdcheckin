import { reverseGeocodeRequestSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/context";
import { reverseGeocodeNominatim } from "@/lib/geocoding/nominatim";
import { jsonError, parseJsonBody } from "@/lib/http/responses";

export async function POST(request: Request) {
  try {
    await requireAuth(request);
    const parsed = await parseJsonBody(request, reverseGeocodeRequestSchema);

    const result = await reverseGeocodeNominatim(parsed.latitude, parsed.longitude);

    return NextResponse.json({
      ok: true,
      ...result,
      latitude: parsed.latitude,
      longitude: parsed.longitude,
    });
  } catch (err) {
    return jsonError(err);
  }
}
