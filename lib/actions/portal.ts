"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { writeAuditLog, writeTransferEvent } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/crypto";
import {
  hashInvitationToken,
  verifyInvitationToken,
} from "@/lib/security/invitation";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";
import {
  completeAwaitingTask,
  retryTransferTask,
} from "@/lib/transfer-engine/resume";
import { getSiteUrl } from "@/lib/utils";

export type PortalActionState = {
  error?: string;
  notice?: string;
} | null;

const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254);

const PROVIDERS = ["vercel", "github", "supabase", "domain"] as const;
type DestinationProvider = (typeof PROVIDERS)[number];

async function getClientUser() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

async function loadInvitation(token: string) {
  const verified = verifyInvitationToken(token);
  if (!verified) return null;

  const admin = createAdminSupabaseClient();
  const { data: session } = await admin
    .from("handover_sessions")
    .select("*")
    .eq("id", verified.sessionId)
    .eq("token_hash", hashInvitationToken(token))
    .maybeSingle();

  if (!session) return null;
  if (new Date(session.token_expires_at).getTime() <= Date.now()) return null;
  if (session.status === "cancelled" || session.status === "completed") {
    return null;
  }

  return session;
}

export async function sendClaimSignInAction(
  _previous: PortalActionState,
  formData: FormData,
): Promise<PortalActionState> {
  const token = z.string().min(10).safeParse(formData.get("token"));
  if (!token.success) return { error: "This invitation link is invalid." };

  const session = await loadInvitation(token.data);
  if (!session) {
    return {
      error:
        "This invitation is invalid or has expired. Ask the sender for a new link.",
    };
  }

  if (!hasSupabaseEnv()) {
    return { error: "Sign-in is not configured on this deployment." };
  }

  const limit = await consumeRateLimit(
    `claim-link:${session.id}`,
    5,
    15 * 60,
  );
  if (!limit.allowed) {
    return { error: "Too many emails requested. Try again in a few minutes." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: session.client_email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${getSiteUrl()}/auth/callback?next=${encodeURIComponent(
        `/claim/${token.data}`,
      )}`,
    },
  });

  if (error) {
    return { error: "Could not send the sign-in email. Please try again." };
  }

  return {
    notice: `A secure sign-in link was sent to ${session.client_email}. Open it on this device to continue.`,
  };
}

export async function claimHandoverAction(
  _previous: PortalActionState,
  formData: FormData,
): Promise<PortalActionState> {
  const token = z.string().min(10).safeParse(formData.get("token"));
  if (!token.success) return { error: "This invitation link is invalid." };

  const session = await loadInvitation(token.data);
  if (!session) {
    return {
      error:
        "This invitation is invalid or has expired. Ask the sender for a new link.",
    };
  }

  if (!hasSupabaseEnv()) {
    return { error: "Sign-in is not configured on this deployment." };
  }

  const { user } = await getClientUser();
  if (!user) {
    return {
      error: "Sign in with the secure email link before confirming your identity.",
    };
  }

  if (!user.email || user.email.toLowerCase() !== session.client_email.toLowerCase()) {
    return {
      error:
        "You are signed in with a different email address than the one invited. Use the invited address.",
    };
  }

  if (session.client_identity_id && session.client_identity_id !== user.id) {
    return {
      error: "This invitation has already been verified by another account.",
    };
  }

  const admin = createAdminSupabaseClient();
  const nextStatus = ["draft", "invited"].includes(session.status)
    ? "client_verified"
    : session.status;

  const { error } = await admin
    .from("handover_sessions")
    .update({
      client_identity_id: user.id,
      client_verified_at:
        session.client_verified_at ?? new Date().toISOString(),
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", session.id);

  if (error) {
    return { error: "Could not verify your identity. Please try again." };
  }

  await Promise.all([
    writeAuditLog({
      actorId: user.id,
      actorType: "client",
      action: "handover.client_verified",
      resourceType: "handover_session",
      resourceId: session.id,
    }),
    writeTransferEvent({
      handoverSessionId: session.id,
      projectId: session.project_id,
      actorType: "client",
      actorId: user.id,
      eventType: "handover.client_verified",
      message: "Client verified ownership of the invited email address.",
    }),
  ]);

  redirect(`/portal/${session.id}`);
}

export async function sendPortalLoginAction(
  _previous: PortalActionState,
  formData: FormData,
): Promise<PortalActionState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) {
    return { error: email.error.issues[0]?.message ?? "Invalid email." };
  }

  if (!hasSupabaseEnv()) {
    return { error: "Sign-in is not configured on this deployment." };
  }

  const limit = await consumeRateLimit(
    `portal-login:${sha256Hex(email.data.toLowerCase())}`,
    5,
    15 * 60,
  );
  if (!limit.allowed) {
    return { error: "Too many sign-in attempts. Try again in a few minutes." };
  }

  const supabase = await createServerSupabaseClient();
  await supabase.auth.signInWithOtp({
    email: email.data,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${getSiteUrl()}/auth/callback?next=/portal`,
    },
  });

  return {
    notice:
      "If this email belongs to a verified handover, a sign-in link is on its way.",
  };
}

export async function saveDestinationAccountAction(formData: FormData) {
  const { supabase, user } = await getClientUser();
  if (!user) redirect("/portal/login");

  const input = z
    .object({
      sessionId: z.string().uuid(),
      provider: z.enum(PROVIDERS),
      accountIdentifier: z.string().trim().min(1).max(300),
      accountLabel: z.string().trim().max(200).optional(),
    })
    .safeParse({
      sessionId: formData.get("sessionId"),
      provider: formData.get("provider"),
      accountIdentifier: formData.get("accountIdentifier"),
      accountLabel: formData.get("accountLabel") || undefined,
    });

  if (!input.success) {
    redirect("/portal?error=account_invalid");
  }

  const { data: session } = await supabase
    .from("handover_sessions")
    .select("*")
    .eq("id", input.data.sessionId)
    .eq("client_identity_id", user.id)
    .maybeSingle();

  if (!session) redirect("/portal");

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", session.project_id)
    .maybeSingle();

  if (!project) redirect("/portal");

  const allowed =
    (input.data.provider === "vercel" &&
      project.hosting_provider === "vercel") ||
    (input.data.provider === "github" &&
      project.repository_provider === "github") ||
    (input.data.provider === "supabase" &&
      project.database_provider === "supabase") ||
    (input.data.provider === "domain" && project.domain_provider !== "none");

  if (!allowed) {
    redirect(`/portal/${session.id}?error=provider_not_used`);
  }

  const identifier = input.data.accountIdentifier
    .replace(/^https?:\/\/[^/]+\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "")
    .trim();

  const { error } = await supabase.from("handover_accounts").upsert(
    {
      handover_session_id: session.id,
      provider: input.data.provider as DestinationProvider,
      account_identifier: identifier,
      account_label: input.data.accountLabel ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "handover_session_id,provider" },
  );

  if (error) {
    redirect(`/portal/${session.id}?error=account_save_failed`);
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "client",
    action: "handover.destination_account_saved",
    resourceType: "handover_session",
    resourceId: session.id,
    metadata: { provider: input.data.provider },
  });

  revalidatePath(`/portal/${session.id}`);
  redirect(`/portal/${session.id}?saved=${input.data.provider}`);
}

export async function confirmClientStepAction(formData: FormData) {
  const { supabase, user } = await getClientUser();
  if (!user) redirect("/portal/login");

  const taskId = z.string().uuid().safeParse(formData.get("taskId"));
  if (!taskId.success) redirect("/portal");

  const { data: task } = await supabase
    .from("transfer_tasks")
    .select("id, handover_session_id")
    .eq("id", taskId.data)
    .maybeSingle();

  if (!task) redirect("/portal");

  try {
    await completeAwaitingTask(task.id, { type: "client", id: user.id });
  } catch {
    redirect(`/portal/${task.handover_session_id}?error=step_failed`);
  }

  revalidatePath(`/portal/${task.handover_session_id}`);
  redirect(`/portal/${task.handover_session_id}?step=confirmed`);
}

export async function recheckClientStepAction(formData: FormData) {
  const { supabase, user } = await getClientUser();
  if (!user) redirect("/portal/login");

  const taskId = z.string().uuid().safeParse(formData.get("taskId"));
  if (!taskId.success) redirect("/portal");

  const { data: task } = await supabase
    .from("transfer_tasks")
    .select("id, handover_session_id")
    .eq("id", taskId.data)
    .maybeSingle();

  if (!task) redirect("/portal");

  try {
    await retryTransferTask(task.id, { type: "client", id: user.id });
  } catch {
    redirect(`/portal/${task.handover_session_id}?error=step_failed`);
  }

  revalidatePath(`/portal/${task.handover_session_id}`);
  redirect(`/portal/${task.handover_session_id}?step=recheck`);
}

export async function confirmHandoverReceiptAction(formData: FormData) {
  const { supabase, user } = await getClientUser();
  if (!user) redirect("/portal/login");

  const sessionId = z
    .string()
    .uuid()
    .safeParse(formData.get("sessionId"));
  if (!sessionId.success) redirect("/portal");

  const { error } = await supabase.rpc("confirm_handover_receipt", {
    p_session_id: sessionId.data,
  });

  if (error) {
    redirect(
      `/portal/${sessionId.data}?error=${
        error.message.includes("Outstanding") ? "receipt_outstanding" : "receipt_failed"
      }`,
    );
  }

  await writeAuditLog({
    actorId: user.id,
    actorType: "client",
    action: "handover.receipt_confirmed",
    resourceType: "handover_session",
    resourceId: sessionId.data,
  });

  revalidatePath("/portal");
  revalidatePath(`/portal/${sessionId.data}`);
  revalidatePath("/dashboard/handovers");
  redirect(`/portal/${sessionId.data}?confirmed=1`);
}

export async function portalSignOutAction() {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/portal/login");
}

export async function claimSignOutAction(formData: FormData) {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  const token = formData.get("token");
  redirect(
    typeof token === "string" && token.length > 10
      ? `/claim/${token}`
      : "/portal/login",
  );
}
