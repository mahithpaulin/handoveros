import "server-only";

import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Json, Tables } from "@/types/database";
import type { ProviderKey } from "@/types/transfers";

export async function enqueueTransferTask(input: {
  handoverSessionId: string;
  provider: ProviderKey | "system";
  operation: string;
  idempotencyKey: string;
  payload?: Json;
  maxAttempts?: number;
}) {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("transfer_tasks")
    .insert({
      handover_session_id: input.handoverSessionId,
      provider: input.provider,
      operation: input.operation,
      status: "prepared",
      idempotency_key: input.idempotencyKey,
      payload: input.payload ?? {},
      max_attempts: input.maxAttempts ?? 3,
      scheduled_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") return null;
    throw new Error(`Could not enqueue transfer task: ${error.message}`);
  }

  return data;
}

export async function getSessionTask(
  handoverSessionId: string,
  provider: ProviderKey | "system",
  operation: string,
) {
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("transfer_tasks")
    .select("*")
    .eq("handover_session_id", handoverSessionId)
    .eq("provider", provider)
    .eq("operation", operation)
    .maybeSingle();
  return data as Tables<"transfer_tasks"> | null;
}
