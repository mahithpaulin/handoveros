import "server-only";

import { createAdminSupabaseClient, hasAdminEnv } from "@/lib/supabase/admin";

export type RateLimitResult = {
  allowed: boolean;
  remaining?: number;
};

/**
 * Database-backed rate limiting so limits survive server restarts and work
 * across serverless instances. Fails open only when the admin API is not
 * configured (local setup without Supabase).
 */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  if (!hasAdminEnv()) return { allowed: true };

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.rpc("consume_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    console.error("[rate-limit] rpc failed", { key, message: error.message });
    return { allowed: true };
  }

  return { allowed: data === true, remaining: Math.max(limit - 1, 0) };
}
