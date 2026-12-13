import "server-only";

import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { writeTransferEvent } from "@/lib/security/audit";
import { enqueueNextTask } from "@/lib/transfer-engine/plans";
import { refreshSessionProgress } from "@/lib/transfer-engine/progress";
import type { Json } from "@/types/database";

type Actor = { type: "developer" | "client"; id: string };

function mergeResult(result: Json | null, patch: Record<string, Json>) {
  const base =
    result && typeof result === "object" && !Array.isArray(result)
      ? result
      : {};
  return { ...base, ...patch } as Json;
}

export async function completeAwaitingTask(taskId: string, actor: Actor) {
  const admin = createAdminSupabaseClient();

  const { data: task, error } = await admin
    .from("transfer_tasks")
    .select("*")
    .eq("id", taskId)
    .maybeSingle();

  if (error || !task) {
    throw new Error("Transfer step not found.");
  }

  if (task.status !== "awaiting_client") {
    throw new Error("This transfer step is not waiting for confirmation.");
  }

  const { data: session } = await admin
    .from("handover_sessions")
    .select("*")
    .eq("id", task.handover_session_id)
    .maybeSingle();

  if (!session) throw new Error("Handover not found.");

  const authorized =
    (actor.type === "developer" && session.developer_id === actor.id) ||
    (actor.type === "client" && session.client_identity_id === actor.id);

  if (!authorized) throw new Error("Not authorized for this handover.");

  const result = mergeResult(task.result, {
    confirmed_at: new Date().toISOString(),
    confirmed_by: actor.type,
  });

  const { error: updateError } = await admin
    .from("transfer_tasks")
    .update({
      status: "completed",
      result,
      last_error: null,
      timeout_at: null,
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", task.id)
    .eq("status", "awaiting_client");

  if (updateError) {
    throw new Error("Could not confirm the transfer step.");
  }

  await enqueueNextTask(task);
  await refreshSessionProgress(session.id);

  await writeTransferEvent({
    handoverSessionId: session.id,
    projectId: session.project_id,
    actorType: actor.type,
    actorId: actor.id,
    eventType: "task.client_confirmed",
    provider: task.provider,
    message:
      actor.type === "client"
        ? "Client confirmed the external step was completed."
        : "Developer confirmed the external step was completed on the client's behalf.",
    metadata: { operation: task.operation },
  });

  return { sessionId: session.id };
}

export async function retryTransferTask(taskId: string, actor: Actor) {
  const admin = createAdminSupabaseClient();

  const { data: task } = await admin
    .from("transfer_tasks")
    .select("*")
    .eq("id", taskId)
    .maybeSingle();

  if (!task) throw new Error("Transfer step not found.");

  const { data: session } = await admin
    .from("handover_sessions")
    .select("*")
    .eq("id", task.handover_session_id)
    .maybeSingle();

  if (!session) throw new Error("Handover not found.");

  const authorized =
    (actor.type === "developer" && session.developer_id === actor.id) ||
    (actor.type === "client" && session.client_identity_id === actor.id);

  if (!authorized) throw new Error("Not authorized for this handover.");

  if (!["failed", "needs_attention", "awaiting_client"].includes(task.status)) {
    throw new Error("Only blocked or waiting steps can be retried.");
  }

  await admin
    .from("transfer_tasks")
    .update({
      status: "prepared",
      attempt_count: 0,
      last_error: null,
      started_at: null,
      timeout_at: null,
      scheduled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", task.id);

  await writeTransferEvent({
    handoverSessionId: session.id,
    projectId: session.project_id,
    actorType: actor.type,
    actorId: actor.id,
    eventType: "task.retry_requested",
    provider: task.provider,
    message: `Retry requested for ${task.operation}.`,
  });

  await refreshSessionProgress(session.id);
  return { sessionId: session.id };
}
