import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import {
  getSupabaseManagementToken,
  listSupabaseOrganizations,
  previewSupabaseTransfer,
  summarizeSupabaseMessages,
  transferSupabaseProject,
  getSupabaseProject,
} from "@/lib/integrations/supabase/client";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { registerTaskHandler } from "@/lib/transfer-engine/queue";

async function loadContext(task: { handover_session_id: string }) {
  const admin = createAdminSupabaseClient();

  const { data: session } = await admin
    .from("handover_sessions")
    .select("*")
    .eq("id", task.handover_session_id)
    .maybeSingle();

  if (!session) {
    throw new IntegrationError("Handover session not found.", "not_found", false);
  }

  const { data: project } = await admin
    .from("projects")
    .select("*")
    .eq("id", session.project_id)
    .maybeSingle();

  if (!project) {
    throw new IntegrationError("Project not found.", "not_found", false);
  }

  return { admin, session, project };
}

async function supabaseDestination(sessionId: string) {
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("handover_accounts")
    .select("*")
    .eq("handover_session_id", sessionId)
    .eq("provider", "supabase")
    .maybeSingle();
  return data;
}

registerTaskHandler("supabase", "validate_destination", async (task) => {
  const { session, project } = await loadContext(task);

  if (!project.supabase_project_ref) {
    throw new IntegrationError(
      "Add the Supabase project reference before transferring.",
      "supabase_project_missing",
      false,
    );
  }

  const destination = await supabaseDestination(session.id);
  if (!destination) {
    throw new IntegrationError(
      "The client must add the destination Supabase organization in the portal.",
      "supabase_destination_missing",
      false,
    );
  }

  const token = await getSupabaseManagementToken(session.developer_id);
  const organizations = await listSupabaseOrganizations(token);
  const target = organizations.find(
    (organization) =>
      organization.slug.toLowerCase() ===
      destination.account_identifier.toLowerCase(),
  );

  if (!target) {
    throw new IntegrationError(
      `Organization "${destination.account_identifier}" was not found for this Management API token. The token must have access to both organizations.`,
      "supabase_destination_not_found",
      false,
    );
  }

  return {
    status: "completed",
    result: {
      target_organization_slug: target.slug,
      target_organization_id: target.id,
      source_project_ref: project.supabase_project_ref,
      checked_at: new Date().toISOString(),
    },
  };
});

registerTaskHandler("supabase", "preview_transfer", async (task) => {
  const { admin, session, project } = await loadContext(task);

  if (!project.supabase_project_ref) {
    throw new IntegrationError(
      "Add the Supabase project reference before transferring.",
      "supabase_project_missing",
      false,
    );
  }

  const destination = await supabaseDestination(session.id);
  if (!destination) {
    throw new IntegrationError(
      "The client's Supabase destination organization is missing.",
      "supabase_destination_missing",
      false,
    );
  }

  const token = await getSupabaseManagementToken(session.developer_id);
  const preview = await previewSupabaseTransfer({
    token,
    projectRef: project.supabase_project_ref,
    targetOrganizationSlug: destination.account_identifier,
  });

  const errors = summarizeSupabaseMessages(preview.errors);
  const warnings = summarizeSupabaseMessages(preview.warnings);
  const info = summarizeSupabaseMessages(preview.info);

  if (errors.length > 0) {
    throw new IntegrationError(
      `Supabase blocked the transfer preview: ${errors.join(" ")}`,
      "supabase_transfer_blocked",
      false,
    );
  }

  await admin.from("transfer_events").insert({
    handover_session_id: session.id,
    project_id: project.id,
    actor_type: "system",
    event_type: "supabase.transfer_previewed",
    provider: "supabase",
    message:
      warnings.length > 0
        ? `Supabase transfer preview completed with ${warnings.length} warning(s).`
        : "Supabase transfer preview completed with no blocking errors.",
    metadata: { warnings, info, valid: preview.valid ?? true },
  });

  return {
    status: "completed",
    result: {
      valid: preview.valid ?? true,
      warnings,
      info,
      checked_at: new Date().toISOString(),
    },
  };
});

registerTaskHandler("supabase", "transfer_project", async (task) => {
  const { admin, session, project } = await loadContext(task);

  if (!project.supabase_project_ref) {
    throw new IntegrationError(
      "Add the Supabase project reference before transferring.",
      "supabase_project_missing",
      false,
    );
  }

  if (!session.approved_at) {
    throw new IntegrationError(
      "The handover must be approved before the Supabase project can move.",
      "approval_missing",
      false,
    );
  }

  const destination = await supabaseDestination(session.id);
  if (!destination) {
    throw new IntegrationError(
      "The client's Supabase destination organization is missing.",
      "supabase_destination_missing",
      false,
    );
  }

  const token = await getSupabaseManagementToken(session.developer_id);
  await transferSupabaseProject({
    token,
    projectRef: project.supabase_project_ref,
    targetOrganizationSlug: destination.account_identifier,
  });

  await admin.from("transfer_events").insert({
    handover_session_id: session.id,
    project_id: project.id,
    actor_type: "system",
    event_type: "supabase.transfer_requested",
    provider: "supabase",
    message: `Supabase project transfer to ${destination.account_identifier} was accepted.`,
  });

  return {
    status: "completed",
    result: {
      project_ref: project.supabase_project_ref,
      target_organization_slug: destination.account_identifier,
      requested_at: new Date().toISOString(),
    },
  };
});

registerTaskHandler("supabase", "verify_ownership", async (task) => {
  const { admin, session, project } = await loadContext(task);

  if (!project.supabase_project_ref) {
    throw new IntegrationError(
      "Add the Supabase project reference.",
      "supabase_project_missing",
      false,
    );
  }

  const destination = await supabaseDestination(session.id);
  if (!destination) {
    throw new IntegrationError(
      "The client's Supabase destination organization is missing.",
      "supabase_destination_missing",
      false,
    );
  }

  const token = await getSupabaseManagementToken(session.developer_id);
  const remote = await getSupabaseProject(token, project.supabase_project_ref);

  if (
    remote.organization_slug.toLowerCase() !==
    destination.account_identifier.toLowerCase()
  ) {
    throw new IntegrationError(
      `The Supabase project is still owned by organization ${remote.organization_slug}. Waiting for the transfer to ${destination.account_identifier}.`,
      "supabase_transfer_pending",
      true,
    );
  }

  await admin
    .from("handover_accounts")
    .update({
      verification_method: "project_organization_match",
      verified_at: new Date().toISOString(),
      metadata: {
        organization_slug: remote.organization_slug,
        project_ref: project.supabase_project_ref,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", destination.id);

  return {
    status: "completed",
    result: {
      project_ref: project.supabase_project_ref,
      organization_slug: remote.organization_slug,
      verified: true,
      checked_at: new Date().toISOString(),
    },
  };
});
