import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import {
  createVercelTransferRequest,
  fetchVercelUser,
  getVercelAccessToken,
  getVercelProject,
  isVercelAccessLost,
  resolveVercelProject,
  vercelClaimUrl,
} from "@/lib/integrations/vercel/client";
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

registerTaskHandler("vercel", "prepare_claim", async (task) => {
  const { admin, session, project } = await loadContext(task);

  if (!project.vercel_project_id) {
    throw new IntegrationError(
      "Add the Vercel project ID or name before preparing a claim.",
      "vercel_project_missing",
      false,
    );
  }

  const accessToken = await getVercelAccessToken(session.developer_id);
  const resolved = await resolveVercelProject({
    accessToken,
    projectRef: project.vercel_project_id,
    teamId: project.vercel_team_id,
  });

  if (resolved.teamId !== project.vercel_team_id) {
    await admin
      .from("projects")
      .update({
        vercel_team_id: resolved.teamId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", project.id);
  }

  const transferRequest = await createVercelTransferRequest({
    accessToken,
    projectRef: resolved.project.id,
    teamId: resolved.teamId,
  });

  if (!transferRequest.code) {
    throw new IntegrationError(
      "Vercel did not return a claim code. Try again.",
      "vercel_claim_failed",
      true,
    );
  }

  const claimUrl = vercelClaimUrl(transferRequest.code, project.website_url);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  return {
    status: "awaiting_client",
    result: {
      claim_url: claimUrl,
      expires_at: expiresAt,
      project_name: resolved.project.name,
      source_team_id: resolved.teamId,
    },
    instructions:
      "Sign in to Vercel with the destination account and open the claim link. Claim links expire after 24 hours. After accepting, return here and confirm the step.",
  };
});

registerTaskHandler("vercel", "verify_ownership", async (task) => {
  const { admin, session, project } = await loadContext(task);

  if (!project.vercel_project_id) {
    throw new IntegrationError(
      "The Vercel project reference is missing.",
      "vercel_project_missing",
      false,
    );
  }

  const accessToken = await getVercelAccessToken(session.developer_id);

  await fetchVercelUser(accessToken);

  let sourceStillHasAccess = false;

  try {
    await getVercelProject(
      accessToken,
      project.vercel_project_id,
      project.vercel_team_id,
    );
    sourceStillHasAccess = true;
  } catch (error) {
    if (!isVercelAccessLost(error)) throw error;
  }

  if (sourceStillHasAccess) {
    throw new IntegrationError(
      "The Vercel project is still accessible to the source account. The client has not completed the claim yet.",
      "vercel_claim_not_completed",
      false,
    );
  }

  await admin
    .from("handover_accounts")
    .update({
      verification_method: "source_access_revoked",
      verified_at: new Date().toISOString(),
      metadata: {
        note: "The source account lost access after the claim. The client attests ownership in the portal.",
        verified_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq("handover_session_id", session.id)
    .eq("provider", "vercel");

  return {
    status: "completed",
    result: {
      source_access_revoked: true,
      destination_verified: false,
      verification_method: "source_access_revoked",
      checked_at: new Date().toISOString(),
    },
  };
});
