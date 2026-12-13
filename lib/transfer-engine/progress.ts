import "server-only";

import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { writeTransferEvent } from "@/lib/security/audit";
import { requiredFinalOperations } from "@/lib/transfer-engine/plans";
import type { HandoverSessionStatus, TransferState } from "@/types/transfers";

const BAD_TASK_STATES: TransferState[] = ["needs_attention", "failed"];

export async function refreshSessionProgress(sessionId: string) {
  const admin = createAdminSupabaseClient();

  const { data: session } = await admin
    .from("handover_sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();

  if (!session) return null;
  if (session.status === "completed" || session.status === "cancelled") {
    return session.status;
  }

  const [{ data: project }, { data: tasks }] = await Promise.all([
    admin.from("projects").select("*").eq("id", session.project_id).maybeSingle(),
    admin
      .from("transfer_tasks")
      .select("provider, operation, status")
      .eq("handover_session_id", sessionId),
  ]);

  if (!project) return session.status;

  const taskList = tasks ?? [];
  const hasProblem = taskList.some((task) =>
    BAD_TASK_STATES.includes(task.status as TransferState),
  );
  const required = requiredFinalOperations(project);
  const allComplete =
    taskList.length > 0 &&
    required.every((entry) =>
      taskList.some(
        (task) =>
          task.provider === entry.provider &&
          task.operation === entry.operation &&
          task.status === "completed",
      ),
    );

  let nextStatus: HandoverSessionStatus = session.status as HandoverSessionStatus;

  if (hasProblem) {
    nextStatus = "needs_attention";
  } else if (allComplete) {
    nextStatus = "verifying";
  } else if (
    session.status === "needs_attention" ||
    session.status === "approved" ||
    session.status === "verifying"
  ) {
    nextStatus = taskList.length > 0 ? "in_progress" : session.status;
  }

  if (nextStatus !== session.status) {
    await admin
      .from("handover_sessions")
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq("id", sessionId)
      .eq("status", session.status);

    await writeTransferEvent({
      handoverSessionId: sessionId,
      projectId: project.id,
      actorType: "system",
      eventType: `handover.${nextStatus}`,
      message:
        nextStatus === "verifying"
          ? "All required transfer steps are complete. Waiting for the client to confirm receipt."
          : nextStatus === "needs_attention"
            ? "One or more transfer steps need attention."
            : "Transfer steps are running.",
      metadata: { previous: session.status, next: nextStatus },
    });
  }

  return nextStatus;
}
