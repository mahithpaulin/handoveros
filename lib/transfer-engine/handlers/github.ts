import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import {
  downloadGithubArchive,
  getGithubAccessToken,
  getGithubAccountType,
  getGithubRepository,
  requestGithubTransfer,
} from "@/lib/integrations/github/client";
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

async function githubDestination(sessionId: string) {
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("handover_accounts")
    .select("*")
    .eq("handover_session_id", sessionId)
    .eq("provider", "github")
    .maybeSingle();
  return data;
}

registerTaskHandler("github", "verify_permissions", async (task) => {
  const { session, project } = await loadContext(task);

  if (!project.repo_full_name) {
    throw new IntegrationError(
      "Add the GitHub repository in owner/repo format before transferring.",
      "github_repo_missing",
      false,
    );
  }

  const token = await getGithubAccessToken(session.developer_id);
  const repository = await getGithubRepository(token, project.repo_full_name);

  if (!repository.permissions?.admin) {
    throw new IntegrationError(
      `The connected GitHub account does not have admin permission on ${repository.full_name}. Transfer requires repository admin access.`,
      "github_not_admin",
      false,
    );
  }

  return {
    status: "completed",
    result: {
      repository: repository.full_name,
      private: repository.private,
      default_branch: repository.default_branch,
      owner: repository.owner.login,
      admin: true,
      checked_at: new Date().toISOString(),
    },
  };
});

registerTaskHandler("github", "request_transfer", async (task) => {
  const { admin, session, project } = await loadContext(task);

  if (!project.repo_full_name) {
    throw new IntegrationError(
      "Add the GitHub repository in owner/repo format before transferring.",
      "github_repo_missing",
      false,
    );
  }

  const destination = await githubDestination(session.id);
  if (!destination) {
    throw new IntegrationError(
      "The client must add their GitHub destination account in the portal before the transfer can be requested.",
      "github_destination_missing",
      false,
    );
  }

  const token = await getGithubAccessToken(session.developer_id);
  const repository = await getGithubRepository(token, project.repo_full_name);
  const destinationAccount = await getGithubAccountType(
    token,
    destination.account_identifier,
  );

  if (!destinationAccount) {
    throw new IntegrationError(
      `GitHub account "${destination.account_identifier}" was not found. Ask the client to correct their destination account.`,
      "github_destination_not_found",
      false,
    );
  }

  if (
    repository.owner.login.toLowerCase() ===
    destinationAccount.login.toLowerCase()
  ) {
    throw new IntegrationError(
      "The repository already belongs to the destination account.",
      "github_already_transferred",
      false,
    );
  }

  await requestGithubTransfer({
    token,
    repository: repository.full_name,
    newOwner: destinationAccount.login,
  });

  await admin
    .from("handover_accounts")
    .update({
      account_identifier: destinationAccount.login,
      account_label: destinationAccount.type,
      updated_at: new Date().toISOString(),
    })
    .eq("id", destination.id);

  return {
    status: "awaiting_client",
    result: {
      repository: repository.full_name,
      destination: destinationAccount.login,
      destination_type: destinationAccount.type,
      requested_at: new Date().toISOString(),
    },
    instructions:
      destinationAccount.type === "Organization"
        ? `GitHub may complete the transfer to ${destinationAccount.login} immediately. Sign in to GitHub, confirm the repository is listed under the organization, then confirm this step.`
        : `GitHub sent a transfer acceptance email to ${destinationAccount.login}. The recipient must accept it within 1 day. After accepting, confirm this step.`,
  };
});

registerTaskHandler("github", "verify_ownership", async (task) => {
  const { admin, session, project } = await loadContext(task);

  if (!project.repo_full_name) {
    throw new IntegrationError(
      "Add the GitHub repository in owner/repo format.",
      "github_repo_missing",
      false,
    );
  }

  const destination = await githubDestination(session.id);
  if (!destination) {
    throw new IntegrationError(
      "The client's GitHub destination account is missing.",
      "github_destination_missing",
      false,
    );
  }

  const token = await getGithubAccessToken(session.developer_id);
  const repository = await getGithubRepository(token, project.repo_full_name);

  if (
    repository.owner.login.toLowerCase() !==
    destination.account_identifier.toLowerCase()
  ) {
    throw new IntegrationError(
      `The repository is still owned by ${repository.owner.login}. Waiting for the destination account ${destination.account_identifier} to receive ownership.`,
      "github_transfer_pending",
      true,
    );
  }

  await admin
    .from("handover_accounts")
    .update({
      verification_method: "repository_owner_match",
      verified_at: new Date().toISOString(),
      metadata: {
        repository: repository.full_name,
        owner: repository.owner.login,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", destination.id);

  return {
    status: "completed",
    result: {
      repository: repository.full_name,
      owner: repository.owner.login,
      destination: destination.account_identifier,
      verified: true,
      checked_at: new Date().toISOString(),
    },
  };
});

registerTaskHandler("github", "archive_fallback", async (task) => {
  const { admin, session, project } = await loadContext(task);

  if (!project.repo_full_name) {
    throw new IntegrationError(
      "Add the GitHub repository in owner/repo format before creating an archive.",
      "github_repo_missing",
      false,
    );
  }

  const token = await getGithubAccessToken(session.developer_id);
  const archive = await downloadGithubArchive({
    token,
    repository: project.repo_full_name,
  });

  const safeName = project.repo_full_name.replace("/", "-");
  const fileName = `${safeName}-${new Date().toISOString().slice(0, 10)}.zip`;
  const storagePath = `${session.developer_id}/${session.id}/${Date.now()}-${safeName}.zip`;

  const { error: uploadError } = await admin.storage
    .from("handover-documents")
    .upload(storagePath, archive.buffer, {
      contentType: "application/zip",
      upsert: false,
    });

  if (uploadError) {
    throw new IntegrationError(
      "Could not store the repository archive. Try again.",
      "archive_upload_failed",
      true,
    );
  }

  const { error: documentError } = await admin
    .from("handover_documents")
    .insert({
      handover_session_id: session.id,
      kind: "delivery_package",
      file_name: fileName,
      mime_type: "application/zip",
      storage_path: storagePath,
    });

  if (documentError) {
    throw new IntegrationError(
      "The archive was stored but its document record could not be saved.",
      "archive_record_failed",
      true,
    );
  }

  await admin.from("transfer_events").insert({
    handover_session_id: session.id,
    project_id: project.id,
    actor_type: "system",
    event_type: "github.archive_created",
    provider: "github",
    message: `Repository archive created (${Math.round(archive.bytes / 1024)} KB).`,
  });

  return {
    status: "completed",
    result: {
      storage_path: storagePath,
      file_name: fileName,
      bytes: archive.bytes,
      created_at: new Date().toISOString(),
    },
  };
});
