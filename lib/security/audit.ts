import "server-only";

import type { Json } from "@/types/database";
import { createAdminSupabaseClient, hasAdminEnv } from "@/lib/supabase/admin";

type AuditInput = {
  actorId?: string | null;
  actorType?: "developer" | "client" | "system";
  action: string;
  resourceType?: string;
  resourceId?: string;
  metadata?: Json;
};

export async function writeAuditLog(input: AuditInput) {
  if (!hasAdminEnv()) return;

  try {
    const admin = createAdminSupabaseClient();
    await admin.from("audit_logs").insert({
      actor_id: input.actorId ?? null,
      actor_type: input.actorType ?? "system",
      action: input.action,
      resource_type: input.resourceType ?? null,
      resource_id: input.resourceId ?? null,
      metadata: input.metadata ?? {},
    });
  } catch (error) {
    console.error("[audit] failed to write audit log", {
      action: input.action,
      message: error instanceof Error ? error.message : "unknown",
    });
  }
}

export async function writeTransferEvent(input: {
  handoverSessionId?: string | null;
  projectId?: string | null;
  actorType?: "developer" | "client" | "system";
  actorId?: string | null;
  eventType: string;
  provider?: string | null;
  message: string;
  metadata?: Json;
}) {
  if (!hasAdminEnv()) return;

  try {
    const admin = createAdminSupabaseClient();
    await admin.from("transfer_events").insert({
      handover_session_id: input.handoverSessionId ?? null,
      project_id: input.projectId ?? null,
      actor_type: input.actorType ?? "system",
      actor_id: input.actorId ?? null,
      event_type: input.eventType,
      provider: input.provider ?? null,
      message: input.message,
      metadata: input.metadata ?? {},
    });
  } catch (error) {
    console.error("[audit] failed to write transfer event", {
      eventType: input.eventType,
      message: error instanceof Error ? error.message : "unknown",
    });
  }
}
