import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { registerTaskHandler } from "@/lib/transfer-engine/queue";
import { checkWebsiteAvailability } from "@/lib/verification/readiness";

registerTaskHandler("system", "verify_site_availability", async (task) => {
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
    .select("id, website_url")
    .eq("id", session.project_id)
    .maybeSingle();

  if (!project) {
    throw new IntegrationError("Project not found.", "not_found", false);
  }

  const result = await checkWebsiteAvailability(project.website_url);

  if (!result.reachable) {
    throw new IntegrationError(
      `The website did not respond successfully during verification${
        result.statusCode ? ` (HTTP ${result.statusCode})` : ""
      }.`,
      "site_unreachable",
      true,
    );
  }

  return {
    status: "completed",
    result: {
      reachable: result.reachable,
      status_code: result.statusCode,
      checked_at: result.checkedAt,
      url: project.website_url,
    },
  };
});
