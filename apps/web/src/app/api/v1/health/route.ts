import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";

export async function GET() {
  const env = getServerEnv();

  return NextResponse.json(
    {
      ok: true,
      service: "chamcong-vdcd-api",
      apiVersion: "v1",
      locale: env.locale,
      timezone: env.timezone,
      currency: env.currency,
      geocodingProvider: env.geocodingProvider,
      supabaseConfigured: env.supabaseConfigured,
      supabaseAdminConfigured: env.supabaseAdminConfigured,
      webPushConfigured: env.webPushServerConfigured,
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}

