import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import {
  domainChallengeName,
  domainChallengeValue,
  hasDomainChallenge,
} from "@/lib/integrations/domains/verification";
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

  const { data: account } = await admin
    .from("handover_accounts")
    .select("*")
    .eq("handover_session_id", session.id)
    .eq("provider", "domain")
    .maybeSingle();

  return { admin, session, project, account };
}

registerTaskHandler("domain", "verify_domain", async (task) => {
  const { admin, session, project, account } = await loadContext(task);

  if (project.domain_provider === "none" || !project.domain_name) {
    throw new IntegrationError(
      "Add the domain name and registrar before verifying the domain.",
      "domain_missing",
      false,
    );
  }

  const recordName = domainChallengeName(project.domain_name);
  const recordValue = domainChallengeValue(session.id);

  let lookup: { found: boolean; values: string[] };
  try {
    lookup = await hasDomainChallenge({
      domain: project.domain_name,
      sessionId: session.id,
    });
  } catch {
    throw new IntegrationError(
      "Could not reach DNS to verify the domain. This is usually temporary.",
      "domain_lookup_failed",
      true,
    );
  }

  if (!lookup.found) {
    return {
      status: "awaiting_client",
      result: {
        domain: project.domain_name,
        registrar: project.domain_provider,
        record_name: recordName,
        record_value: recordValue,
        instructions: `Add a DNS TXT record at ${recordName} with the value ${recordValue}, then choose "Check DNS again". DNS propagation can take a few minutes. Registrar ownership transfer itself is completed separately at the registrar.`,
      },
      instructions: `Add a DNS TXT record at ${recordName} with the value ${recordValue}, then check again.`,
    };
  }

  if (account) {
    await admin
      .from("handover_accounts")
      .update({
        verification_method: "dns_txt",
        verified_at: new Date().toISOString(),
        metadata: {
          domain: project.domain_name,
          record_name: recordName,
          verified_record: recordValue,
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id);
  }

  await admin.from("transfer_events").insert({
    handover_session_id: session.id,
    project_id: project.id,
    actor_type: "system",
    event_type: "domain.dns_verified",
    provider: "domain",
    message: `DNS control of ${project.domain_name} was verified. Registrar ownership transfer remains a separate manual step.`,
  });

  return {
    status: "completed",
    result: {
      domain: project.domain_name,
      registrar: project.domain_provider,
      record_name: recordName,
      dns_verified: true,
      registrant_transfer_verified: false,
      checked_at: new Date().toISOString(),
    },
  };
});
