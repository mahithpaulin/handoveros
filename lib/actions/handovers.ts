"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { writeAuditLog, writeTransferEvent } from "@/lib/security/audit";
import { createInvitationToken } from "@/lib/security/invitation";
import { startHandover } from "@/lib/transfer-engine/plans";
import { enqueueTransferTask } from "@/lib/transfer-engine/tasks";
import {
  completeAwaitingTask,
  retryTransferTask,
} from "@/lib/transfer-engine/resume";
import { getSiteUrl } from "@/lib/utils";

export type HandoverActionState = {
  error?: string;
  inviteUrl?: string;
  sessionId?: string;
} | null;

const idSchema = z.string().uuid("Invalid handover id.");
const projectIdSchema = z.string().uuid("Invalid project id.");

function inviteUrlFor(token: string) {
  return `${getSiteUrl()}/claim/${token}`;
}

export async function createHandoverAction(
  _previous: HandoverActionState,
  formData: FormData,
): Promise<HandoverActionState> {
  const { user, supabase } = await requireUser();

  const projectId = projectIdSchema.safeParse(formData.get("projectId"));
  if (!projectId.success) return { error: "Invalid project." };

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId.data)
    .eq("developer_id", user.id)
    .maybeSingle();

  if (!project) return { error: "Project not found." };
  if (project.status === "transferred" || project.status === "archived") {
    return { error: "This project is not accepting new handovers." };
  }
  if (!project.client_id) {
    return { error: "Link a client to the project before starting a handover." };
  }

  const { data: client } = await supabase
    .from("clients")
    .select("*")
    .eq("id", project.client_id)
    .eq("developer_id", user.id)
    .maybeSingle();

  if (!client) return { error: "The linked client was not found." };

  const { data: active } = await supabase
    .from("handover_sessions")
    .select("id")
    .eq("project_id", project.id)
    .not("status", "in", "(completed,cancelled)")
    .maybeSingle();

  if (active) {
    return {
      error: "An active handover already exists for this project.",
      sessionId: active.id,
    };
  }

  const sessionId = randomUUID();
  const invitation = createInvitationToken(sessionId);

  const { error } = await supabase.from("handover_sessions").insert({
    id: sessionId,
    project_id: project.id,
    developer_id: user.id,
    client_id: client.id,
    client_email: client.email,
    status: "invited",
    token_hash: invitation.tokenHash,
    token_expires_at: invitation.expiresAt.toISOString(),
  });

  if (error) {
    return {
      error:
        error.code === "23505"
          ? "An active handover already exists for this project."
          : "Could not create the handover. Please try again.",
    };
  }

  if (project.status !== "in_handover") {
    await supabase
      .from("projects")
      .update({ status: "in_handover", updated_at: new Date().toISOString() })
      .eq("id", project.id)
      .eq("developer_id", user.id);
  }

  await Promise.all([
    writeAuditLog({
      actorId: user.id,
      actorType: "developer",
      action: "handover.created",
      resourceType: "handover_session",
      resourceId: sessionId,
      metadata: { projectId: project.id, clientId: client.id },
    }),
    writeTransferEvent({
      handoverSessionId: sessionId,
      projectId: project.id,
      actorType: "developer",
      actorId: user.id,
      eventType: "handover.invited",
      message: `Invitation created for ${client.email}.`,
    }),
  ]);

  revalidatePath(`/dashboard/projects/${project.id}`);
  revalidatePath("/dashboard/handovers");

  return {
    inviteUrl: inviteUrlFor(invitation.token),
    sessionId,
  };
}

export async function rotateInvitationAction(
  _previous: HandoverActionState,
  formData: FormData,
): Promise<HandoverActionState> {
  const { user, supabase } = await requireUser();
  const id = idSchema.safeParse(formData.get("sessionId"));
  if (!id.success) return { error: "Invalid handover." };

  const { data: session } = await supabase
    .from("handover_sessions")
    .select("*")
    .eq("id", id.data)
    .eq("developer_id", user.id)
    .maybeSingle();

  if (!session) return { error: "Handover not found." };
  if (!["draft", "invited"].includes(session.status)) {
    return {
      error:
        "The client has already verified. Send them to the portal login instead of rotating the invitation.",
    };
  }

  const invitation = createInvitationToken(session.id);

  const { error } = await supabase
    .from("handover_sessions")
    .update({
      status: "invited",
      token_hash: invitation.tokenHash,
      token_expires_at: invitation.expiresAt.toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", session.id)
    .eq("developer_id", user.id);

  if (error) return { error: "Could not rotate the invitation." };

  await writeTransferEvent({
    handoverSessionId: session.id,
    projectId: session.project_id,
    actorType: "developer",
    actorId: user.id,
    eventType: "handover.invitation_rotated",
    message: "A new invitation link was generated. The previous link is invalid.",
  });

  revalidatePath(`/dashboard/handovers/${session.id}`);
  revalidatePath(`/dashboard/projects/${session.project_id}`);

  return {
    inviteUrl: inviteUrlFor(invitation.token),
    sessionId: session.id,
  };
}

export async function approveHandoverAction(formData: FormData) {
  const { user, supabase } = await requireUser();
  const id = idSchema.safeParse(formData.get("sessionId"));
  if (!id.success) redirect("/dashboard/handovers");

  const { error } = await supabase.rpc("approve_handover", {
    p_session_id: id.data,
  });

  if (error) {
    redirect(`/dashboard/handovers/${id.data}?error=approve_failed`);
  }

  try {
    await startHandover(id.data);
  } catch {
    redirect(`/dashboard/handovers/${id.data}?error=start_failed`);
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "handover.approved",
    resourceType: "handover_session",
    resourceId: id.data,
  });

  revalidatePath(`/dashboard/handovers/${id.data}`);
  revalidatePath("/dashboard/handovers");
  redirect(`/dashboard/handovers/${id.data}`);
}

export async function startHandoverAction(formData: FormData) {
  const { user, supabase } = await requireUser();
  const id = idSchema.safeParse(formData.get("sessionId"));
  if (!id.success) redirect("/dashboard/handovers");

  const { data: session } = await supabase
    .from("handover_sessions")
    .select("id, status")
    .eq("id", id.data)
    .eq("developer_id", user.id)
    .maybeSingle();

  if (!session) redirect("/dashboard/handovers");

  if (!["approved", "in_progress", "needs_attention"].includes(session.status)) {
    redirect(`/dashboard/handovers/${id.data}?error=not_approved`);
  }

  try {
    await startHandover(id.data);
  } catch {
    redirect(`/dashboard/handovers/${id.data}?error=start_failed`);
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "developer",
    action: "handover.started",
    resourceType: "handover_session",
    resourceId: id.data,
  });

  revalidatePath(`/dashboard/handovers/${id.data}`);
  redirect(`/dashboard/handovers/${id.data}`);
}

export async function cancelHandoverAction(formData: FormData) {
  const { user, supabase } = await requireUser();
  const id = idSchema.safeParse(formData.get("sessionId"));
  if (!id.success) redirect("/dashboard/handovers");

  const { data: session } = await supabase
    .from("handover_sessions")
    .select("*")
    .eq("id", id.data)
    .eq("developer_id", user.id)
    .maybeSingle();

  if (!session) redirect("/dashboard/handovers");

  if (session.status === "completed" || session.status === "cancelled") {
    redirect(`/dashboard/handovers/${id.data}`);
  }

  await supabase
    .from("handover_sessions")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", session.id)
    .eq("developer_id", user.id);

  await supabase
    .from("projects")
    .update({ status: "draft", updated_at: new Date().toISOString() })
    .eq("id", session.project_id)
    .eq("developer_id", user.id)
    .eq("status", "in_handover");

  await Promise.all([
    writeAuditLog({
      actorId: user.id,
      actorType: "developer",
      action: "handover.cancelled",
      resourceType: "handover_session",
      resourceId: session.id,
    }),
    writeTransferEvent({
      handoverSessionId: session.id,
      projectId: session.project_id,
      actorType: "developer",
      actorId: user.id,
      eventType: "handover.cancelled",
      message: "The developer cancelled this handover.",
    }),
  ]);

  revalidatePath("/dashboard/handovers");
  revalidatePath(`/dashboard/projects/${session.project_id}`);
  redirect("/dashboard/handovers");
}

export async function confirmStepAction(formData: FormData) {
  const { user, supabase } = await requireUser();
  const id = z.string().uuid().safeParse(formData.get("taskId"));
  if (!id.success) redirect("/dashboard/handovers");

  const { data: task } = await supabase
    .from("transfer_tasks")
    .select("id, handover_session_id")
    .eq("id", id.data)
    .maybeSingle();

  if (!task) redirect("/dashboard/handovers");

  try {
    await completeAwaitingTask(task.id, { type: "developer", id: user.id });
  } catch {
    redirect(
      `/dashboard/handovers/${task.handover_session_id}?error=step_failed`,
    );
  }

  revalidatePath(`/dashboard/handovers/${task.handover_session_id}`);
  redirect(`/dashboard/handovers/${task.handover_session_id}`);
}

export async function retryTaskAction(formData: FormData) {
  const { user, supabase } = await requireUser();
  const id = z.string().uuid().safeParse(formData.get("taskId"));
  if (!id.success) redirect("/dashboard/handovers");

  const { data: task } = await supabase
    .from("transfer_tasks")
    .select("id, handover_session_id")
    .eq("id", id.data)
    .maybeSingle();

  if (!task) redirect("/dashboard/handovers");

  try {
    await retryTransferTask(task.id, { type: "developer", id: user.id });
  } catch {
    redirect(
      `/dashboard/handovers/${task.handover_session_id}?error=retry_failed`,
    );
  }

  revalidatePath(`/dashboard/handovers/${task.handover_session_id}`);
  redirect(`/dashboard/handovers/${task.handover_session_id}`);
}


export async function createSourceArchiveAction(formData: FormData) {
  const { user, supabase } = await requireUser();
  const id = idSchema.safeParse(formData.get("sessionId"));
  if (!id.success) redirect("/dashboard/handovers");

  const { data: session } = await supabase
    .from("handover_sessions")
    .select("*")
    .eq("id", id.data)
    .eq("developer_id", user.id)
    .maybeSingle();

  if (!session) redirect("/dashboard/handovers");

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", session.project_id)
    .maybeSingle();

  if (
    !project ||
    project.repository_provider !== "github" ||
    !project.repo_full_name
  ) {
    redirect(`/dashboard/handovers/${id.data}?error=archive_unavailable`);
  }

  await enqueueTransferTask({
    handoverSessionId: session.id,
    provider: "github",
    operation: "archive_fallback",
    idempotencyKey: `handover:${session.id}:github:archive:${Date.now()}`,
    payload: { handoverSessionId: session.id, projectId: project.id },
    maxAttempts: 2,
  });

  await Promise.all([
    writeAuditLog({
      actorId: user.id,
      actorType: "developer",
      action: "github.archive_requested",
      resourceType: "handover_session",
      resourceId: session.id,
    }),
    writeTransferEvent({
      handoverSessionId: session.id,
      projectId: project.id,
      actorType: "developer",
      actorId: user.id,
      eventType: "github.archive_requested",
      provider: "github",
      message: "Developer requested a source repository archive.",
    }),
  ]);

  revalidatePath(`/dashboard/handovers/${session.id}`);
  redirect(`/dashboard/handovers/${session.id}?archive=queued`);
}
