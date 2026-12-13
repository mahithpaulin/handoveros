import "server-only";

import type { Tables } from "@/types/database";

export type ReadinessCheck = {
  id: string;
  label: string;
  status: "passed" | "attention" | "pending";
  detail: string;
};

/**
 * Phase 1 readiness checks only evaluate data the platform can prove locally.
 * Provider ownership verification is implemented in the verification engine in
 * a later phase and is never inferred from a task request being sent.
 */
export function evaluateProjectReadiness(
  project: Tables<"projects">,
  client: Pick<Tables<"clients">, "id" | "email"> | null,
): ReadinessCheck[] {
  const checks: ReadinessCheck[] = [];

  checks.push(
    client
      ? {
          id: "client",
          label: "Client assigned",
          status: "passed",
          detail: `${client.email} is linked to this project.`,
        }
      : {
          id: "client",
          label: "Client assigned",
          status: "attention",
          detail: "Link a client before starting a handover.",
        },
  );

  checks.push(
    project.website_url.startsWith("https://")
      ? {
          id: "https",
          label: "Website uses HTTPS",
          status: "passed",
          detail: project.website_url,
        }
      : {
          id: "https",
          label: "Website uses HTTPS",
          status: "attention",
          detail: "Add TLS before handing over a production website.",
        },
  );

  if (project.hosting_provider === "vercel") {
    checks.push({
      id: "vercel",
      label: "Vercel project identified",
      status: project.vercel_project_id ? "passed" : "pending",
      detail: project.vercel_project_id
        ? `Project ID: ${project.vercel_project_id}`
        : "Add the Vercel project ID to enable claim preparation.",
    });
  }

  if (project.repository_provider === "github") {
    checks.push({
      id: "github",
      label: "GitHub repository identified",
      status: project.repo_full_name ? "passed" : "pending",
      detail: project.repo_full_name ?? "Add the repository in owner/repo format.",
    });
  }

  if (project.database_provider === "supabase") {
    checks.push({
      id: "supabase",
      label: "Supabase project identified",
      status: project.supabase_project_ref ? "passed" : "pending",
      detail:
        project.supabase_project_ref ??
        "Add the Supabase project reference. Destination organization requirements are confirmed during handover.",
    });
  }

  if (project.domain_provider !== "none") {
    checks.push({
      id: "domain",
      label: "Domain recorded",
      status: project.domain_name ? "passed" : "pending",
      detail: project.domain_name
        ? `${project.domain_name} via ${project.domain_provider}`
        : "Add the domain name and registrar.",
    });
  }

  return checks;
}

export async function checkWebsiteAvailability(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      cache: "no-store",
      headers: { "user-agent": "HandoverOS-Verification/0.1" },
    });

    return {
      reachable: response.ok,
      statusCode: response.status,
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return {
      reachable: false,
      statusCode: null,
      checkedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeout);
  }
}
