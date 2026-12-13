import "server-only";

import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { writeTransferEvent } from "@/lib/security/audit";
import { enqueueTransferTask } from "@/lib/transfer-engine/tasks";
import type { Tables } from "@/types/database";
import type { ProviderKey } from "@/types/transfers";

export type TaskProvider = ProviderKey | "system";

export const PROVIDER_OPERATION_PLANS: Record<TaskProvider, string[]> = {
  system: ["verify_site_availability"],
  vercel: ["prepare_claim", "verify_ownership"],
  github: ["verify_permissions", "request_transfer", "verify_ownership"],
  supabase: [
    "validate_destination",
    "preview_transfer",
    "transfer_project",
    "verify_ownership",
  ],
  domain: ["verify_domain"],
};

function maxAttemptsFor(operation: string) {
  if (operation === "transfer_project") return 1;
  if (operation.startsWith("verify_")) return 8;
  if (operation === "prepare_claim" || operation === "request_transfer") return 2;
  return 3;
}

export function nextOperation(
  provider: TaskProvider,
  operation: string,
): string | null {
  const plan = PROVIDER_OPERATION_PLANS[provider] ?? [];
  const index = plan.indexOf(operation);
  if (index === -1) return null;
  return plan[index + 1] ?? null;
}

export function requiredProviders(
  project: Pick<
    Tables<"projects">,
    | "hosting_provider"
    | "repository_provider"
    | "database_provider"
    | "domain_provider"
  >,
): TaskProvider[] {
  const providers: TaskProvider[] = ["system"];
  if (project.hosting_provider === "vercel") providers.push("vercel");
  if (project.repository_provider === "github") providers.push("github");
  if (project.database_provider === "supabase") providers.push("supabase");
  if (project.domain_provider !== "none") providers.push("domain");
  return providers;
}

export function finalOperationFor(provider: TaskProvider) {
  const plan = PROVIDER_OPERATION_PLANS[provider];
  return plan[plan.length - 1];
}

export function requiredFinalOperations(
  project: Pick<
    Tables<"projects">,
    | "hosting_provider"
    | "repository_provider"
    | "database_provider"
    | "domain_provider"
  >,
) {
  return requiredProviders(project).map((provider) => ({
    provider,
    operation: finalOperationFor(provider),
  }));
}

export function taskIdempotencyKey(
  sessionId: string,
  provider: TaskProvider,
  operation: string,
) {
  return `handover:${sessionId}:${provider}:${operation}`;
}

export async function enqueueNextTask(
  task: Pick<
    Tables<"transfer_tasks">,
    "handover_session_id" | "provider" | "operation" | "payload"
  >,
) {
  const next = nextOperation(task.provider as TaskProvider, task.operation);
  if (!next) return null;

  return enqueueTransferTask({
    handoverSessionId: task.handover_session_id,
    provider: task.provider as TaskProvider,
    operation: next,
    idempotencyKey: taskIdempotencyKey(
      task.handover_session_id,
      task.provider as TaskProvider,
      next,
    ),
    payload: task.payload,
    maxAttempts: maxAttemptsFor(next),
  });
}

export async function startHandover(sessionId: string) {
  const admin = createAdminSupabaseClient();

  const { data: session, error: sessionError } = await admin
    .from("handover_sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();

  if (sessionError || !session) {
    throw new Error("Handover session not found.");
  }

  if (!["approved", "in_progress", "needs_attention"].includes(session.status)) {
    throw new Error("The handover must be approved before it can start.");
  }

  const { data: project, error: projectError } = await admin
    .from("projects")
    .select("*")
    .eq("id", session.project_id)
    .maybeSingle();

  if (projectError || !project) {
    throw new Error("Project not found.");
  }

  const payload = {
    handoverSessionId: session.id,
    projectId: project.id,
  };

  let enqueued = 0;
  for (const provider of requiredProviders(project)) {
    const operation = PROVIDER_OPERATION_PLANS[provider][0];
    const task = await enqueueTransferTask({
      handoverSessionId: session.id,
      provider,
      operation,
      idempotencyKey: taskIdempotencyKey(session.id, provider, operation),
      payload,
      maxAttempts: maxAttemptsFor(operation),
    });
    if (task) enqueued += 1;
  }

  if (session.status === "approved") {
    await admin
      .from("handover_sessions")
      .update({
        status: "in_progress",
        updated_at: new Date().toISOString(),
      })
      .eq("id", session.id)
      .eq("status", "approved");

    await writeTransferEvent({
      handoverSessionId: session.id,
      projectId: project.id,
      actorType: "system",
      eventType: "handover.started",
      message: `Handover started across ${requiredProviders(project).length} provider lanes.`,
      metadata: { enqueued },
    });
  }

  return { enqueued };
}
