import { DEFAULT_CURRENCY, DEFAULT_LOCALE, DEFAULT_TIMEZONE } from "@chamcong/shared";

function isRealValue(value: string | undefined, placeholderPrefix: string): value is string {
  return Boolean(value && value.trim().length > 0 && !value.includes(placeholderPrefix));
}

export function getPublicEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  return {
    appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    supabaseUrl: supabaseUrl || "",
    supabaseAnonKey: supabaseAnonKey || "",
    supabaseConfigured:
      isRealValue(supabaseUrl, "your-project-ref") &&
      isRealValue(supabaseAnonKey, "your-supabase-anon-key"),
    vapidPublicKey: vapidPublicKey || "",
    webPushConfigured: isRealValue(vapidPublicKey, "your-vapid-public-key"),
    locale: DEFAULT_LOCALE,
    timezone: DEFAULT_TIMEZONE,
    currency: DEFAULT_CURRENCY,
  };
}

export function getServerEnv() {
  const pub = getPublicEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;

  return {
    ...pub,
    supabaseServiceRoleKey: serviceRoleKey || "",
    supabaseAdminConfigured:
      pub.supabaseConfigured &&
      isRealValue(serviceRoleKey, "your-supabase-service-role-key"),
    cronSecret: process.env.CRON_SECRET || "",
    vapidPrivateKey: vapidPrivateKey || "",
    vapidSubject: process.env.VAPID_SUBJECT || "mailto:admin@example.com",
    webPushServerConfigured:
      pub.webPushConfigured && isRealValue(vapidPrivateKey, "your-vapid-private-key"),
    geocodingProvider: process.env.GEOCODING_PROVIDER || "nominatim",
    nominatimBaseUrl:
      process.env.NOMINATIM_BASE_URL || "https://nominatim.openstreetmap.org",
    nominatimUserAgent:
      process.env.NOMINATIM_USER_AGENT ||
      "ChamCongDoanhNghiepDemo/1.0 (contact@example.com)",
  };
}
