import { reverseGeocodeRequestSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { reverseGeocodeNominatim } from "@/lib/geocoding/nominatim";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu JSON không hợp lệ." },
      { status: 400 },
    );
  }

  const parsed = reverseGeocodeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Tọa độ GPS không hợp lệ.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const result = await reverseGeocodeNominatim(
    parsed.data.latitude,
    parsed.data.longitude,
  );

  return NextResponse.json({
    ok: true,
    ...result,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
  });
}

