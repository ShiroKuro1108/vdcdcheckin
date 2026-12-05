import { createClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";

/**
 * Tạo Supabase Service Role client chỉ dùng phía Server (Route Handlers / Cron).
 * Tuyệt đối không import file này vào Client Component.
 */
export function createAdminClient() {
  const { supabaseUrl, supabaseServiceRoleKey, supabaseAdminConfigured } =
    getServerEnv();

  if (!supabaseAdminConfigured) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY chưa được cấu hình trên server.",
    );
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
