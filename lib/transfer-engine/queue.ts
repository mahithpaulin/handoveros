import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { safeErrorMessage } from "@/lib/security/redact";
import { nextRetryDelaySeconds } from "@/lib/transfer-engine/states";
import { enqueueNextTask } from "@/lib/transfer-engine/plans";
import { refreshSessionProgress } from "@/lib/transfer-engine/progress";
import { enqueueTransferTask } from "@/lib/transfer-engine/tasks";
import type { Json, Tables } from "@/types/database";
import type { ProviderKey } from "@/types/transfers";

export { enqueueTransferTask };

export type TaskOutcome =
  | { status: "completed"; result: Json }
  | {
      status: "awaiting_client";
      result: Json;
      instructions?: string;
    };

export type TaskHandler = (
  task: Tables<"transfer_tasks">,
) => Promise<TaskOutcome>;

const handlers = new Map<string, TaskHandler>();

export function registerTaskHandler(provider: ProviderKey | "system", operation: string, handler: TaskHandler) {
  handlers.set(`${provider}:${operation}`, handler);
}

export function hasTaskHandler(provider: ProviderKey | "system", operation: string) {
  return handlers.has(`${provider}:${operation}`);
}

export async function markTaskAwaitingClient(
  taskId: string,
  result: Json,
  clientInstructions?: string,
) {
  const admin = createAdminSupabaseClient();
  await admin
    .from("transfer_tasks")
    .update({
      status: "awaiting_client",
      result,
      last_error: null,
      timeout_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", taskId)
    .eq("status", "in_progress");

  if (clientInstructions) {
    const { data: task } = await admin
      .from("transfer_tasks")
      .select("handover_session_id, provider, operation")
      .eq("id", taskId)
      .maybeSingle();

    if (task) {
      await admin.from("transfer_events").insert({
        handover_session_id: task.handover_session_id,
        actor_type: "system",
        event_type: "task.awaiting_client",
        provider: task.provider,
        message: clientInstructions,
      });
    }
  }
}

export async function markTaskCompleted(taskId: string, result: Json) {
  const admin = createAdminSupabaseClient();
  await admin
    .from("transfer_tasks")
    .update({
      status: "completed",
      result,
      last_error: null,
      timeout_at: null,
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", taskId)
    .eq("status", "in_progress");
}

export async function markTaskFailed(
  taskId: string,
  error: unknown,
  retryable = true,
) {
  const admin = createAdminSupabaseClient();
  const { data: task } = await admin
    .from("transfer_tasks")
    .select("*")
    .eq("id", taskId)
    .maybeSingle();

  if (!task) return;

  const message = safeErrorMessage(error).slice(0, 2000);
  const attemptsLeft = task.attempt_count < task.max_attempts;
  const shouldRetry = retryable && attemptsLeft;
  const nextStatus = shouldRetry
    ? "prepared"
    : task.status === "in_progress" && !retryable
      ? "needs_attention"
      : "failed";

  await admin
    .from("transfer_tasks")
    .update({
      status: nextStatus,
      last_error: message,
      started_at: null,
      timeout_at: null,
      scheduled_at: shouldRetry
        ? new Date(
            Date.now() + nextRetryDelaySeconds(task.attempt_count) * 1000,
          ).toISOString()
        : task.scheduled_at,
      updated_at: new Date().toISOString(),
    })
    .eq("id", taskId);

  await admin.from("transfer_events").insert({
    handover_session_id: task.handover_session_id,
    actor_type: "system",
    event_type: shouldRetry ? "task.retry_scheduled" : "task.failed",
    provider: task.provider,
    message: shouldRetry
      ? `Retry ${task.attempt_count + 1} of ${task.max_attempts} scheduled for ${task.operation}.`
      : `Operation ${task.operation} failed: ${message}`,
    metadata: { attempts: task.attempt_count, retry: shouldRetry },
  });
}

export async function processClaimedTask(task: Tables<"transfer_tasks">) {
  const handler = handlers.get(`${task.provider}:${task.operation}`);

  if (!handler) {
    await markTaskFailed(
      task.id,
      new Error(
        `No registered handler for ${task.provider}.${task.operation}. The task remains in needs_attention.`,
      ),
      false,
    );
    await refreshSessionProgress(task.handover_session_id);
    return;
  }

  try {
    const outcome = await handler(task);

    if (outcome.status === "awaiting_client") {
      await markTaskAwaitingClient(
        task.id,
        outcome.result,
        outcome.instructions,
      );
    } else {
      await markTaskCompleted(task.id, outcome.result);
      await enqueueNextTask(task);
    }
  } catch (error) {
    const retryable =
      error instanceof IntegrationError ? error.retryable : true;
    await markTaskFailed(task.id, error, retryable);
  }

  await refreshSessionProgress(task.handover_session_id);
}

export async function claimAndProcessTasks(limit = 5) {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.rpc("claim_transfer_tasks", {
    p_limit: limit,
  });

  if (error) {
    throw new Error(`Could not claim transfer tasks: ${error.message}`);
  }

  const tasks = data ?? [];
  for (const task of tasks) {
    await processClaimedTask(task);
  }

  return { claimed: tasks.length };
}
