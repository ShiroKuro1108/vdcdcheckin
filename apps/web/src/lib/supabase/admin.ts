import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";

const globalForAdmin = globalThis as unknown as {
  __chamcongAdminClient?: { key: string; client: SupabaseClient };
};

/**
 * Tạo (hoặc tái sử dụng singleton) Supabase Service Role client phía Server.
 * Giúp giữ HTTP keep-alive và bộ nhớ đệm JWKS trong process, tuyệt đối không import vào Client Component.
 */
export function createAdminClient(): SupabaseClient {
  const { supabaseUrl, supabaseServiceRoleKey, supabaseAdminConfigured } =
    getServerEnv();

  if (!supabaseAdminConfigured) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY chưa được cấu hình trên server.",
    );
  }

  const cacheKey = `${supabaseUrl}|${supabaseServiceRoleKey}`;
  if (globalForAdmin.__chamcongAdminClient?.key === cacheKey) {
    return globalForAdmin.__chamcongAdminClient.client;
  }

  const client = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  globalForAdmin.__chamcongAdminClient = { key: cacheKey, client };
  return client;
}
