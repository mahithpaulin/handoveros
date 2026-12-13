export type ReportSession = {
  id: string;
  project_id: string;
  status: string;
  client_email: string;
  created_at: string;
  client_verified_at: string | null;
  approved_at: string | null;
  completed_at: string | null;
  receipt_confirmed_at: string | null;
  cancelled_at: string | null;
};

export type ReportProject = {
  id: string;
  name: string;
  website_url: string;
  description: string | null;
  hosting_provider: string;
  repository_provider: string;
  database_provider: string;
  domain_provider: string;
  domain_name: string | null;
  repo_full_name: string | null;
  vercel_project_id: string | null;
  supabase_project_ref: string | null;
};

export type ReportClient = {
  full_name: string;
  email: string;
  company: string | null;
} | null;

export type ReportTask = {
  provider: string;
  operation: string;
  status: string;
  attempt_count: number;
  result: unknown;
  last_error: string | null;
  completed_at: string | null;
};

export type ReportAccount = {
  provider: string;
  account_identifier: string;
  account_label: string | null;
  verification_method: string | null;
  verified_at: string | null;
};

export type ReportDocument = {
  file_name: string;
  kind: string;
  created_at: string;
};

export type ReportEvent = {
  actor_type: string;
  event_type: string;
  provider: string | null;
  message: string;
  created_at: string;
};

export type HandoverReportInput = {
  generatedAt: string;
  session: ReportSession;
  project: ReportProject;
  client: ReportClient;
  tasks: ReportTask[];
  accounts: ReportAccount[];
  documents: ReportDocument[];
  events: ReportEvent[];
};

export type ReportCheck = {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
};

export type HandoverReport = {
  report_version: "1.0";
  generated_at: string;
  summary: {
    status: string;
    total_tasks: number;
    completed_tasks: number;
    outstanding_tasks: number;
    verified_accounts: number;
    recorded_accounts: number;
    checks_passed: number;
    checks_warned: number;
    checks_failed: number;
  };
  handover: ReportSession;
  project: ReportProject;
  client: ReportClient;
  checks: ReportCheck[];
  accounts: Array<ReportAccount & { expected: boolean }>;
  tasks: Array<
    ReportTask & {
      automation:
        | "automated"
        | "approval_required"
        | "manual"
        | "unclassified";
    }
  >;
  documents: ReportDocument[];
  activity: ReportEvent[];
  caveats: string[];
};

const OPERATION_MODES: Record<
  string,
  "automated" | "approval_required" | "manual"
> = {
  verify_site_availability: "automated",
  prepare_claim: "approval_required",
  verify_permissions: "automated",
  request_transfer: "approval_required",
  validate_destination: "automated",
  preview_transfer: "automated",
  transfer_project: "automated",
  verify_ownership: "automated",
  verify_domain: "automated",
  archive_fallback: "automated",
};

function expectedProviders(project: ReportProject) {
  const providers: Array<{ provider: string; label: string; identifier: string }> = [];

  if (project.hosting_provider === "vercel") {
    providers.push({
      provider: "vercel",
      label: "Vercel",
      identifier: project.vercel_project_id ?? "not recorded",
    });
  }
  if (project.repository_provider === "github") {
    providers.push({
      provider: "github",
      label: "GitHub",
      identifier: project.repo_full_name ?? "not recorded",
    });
  }
  if (project.database_provider === "supabase") {
    providers.push({
      provider: "supabase",
      label: "Supabase",
      identifier: project.supabase_project_ref ?? "not recorded",
    });
  }
  if (project.domain_provider !== "none") {
    providers.push({
      provider: "domain",
      label: "Domain",
      identifier: project.domain_name ?? "not recorded",
    });
  }

  return providers;
}

export function buildHandoverReport(input: HandoverReportInput): HandoverReport {
  const completedTasks = input.tasks.filter(
    (task) => task.status === "completed",
  ).length;
  const outstandingTasks = input.tasks.filter(
    (task) => !["completed", "cancelled"].includes(task.status),
  ).length;
  const expected = expectedProviders(input.project);
  const expectedNames = new Set(expected.map((entry) => entry.provider));
  const accountsByProvider = new Map(
    input.accounts.map((account) => [account.provider, account]),
  );

  const checks: ReportCheck[] = [];

  checks.push({
    id: "client_identity",
    label: "Client identity verified",
    status: input.session.client_verified_at ? "pass" : "fail",
    detail: input.session.client_verified_at
      ? `Verified ${input.session.client_verified_at}.`
      : "The client has not completed email verification.",
  });

  checks.push({
    id: "approval",
    label: "Handover approved",
    status: input.session.approved_at ? "pass" : "warn",
    detail: input.session.approved_at
      ? `Approved ${input.session.approved_at}.`
      : "The developer has not approved the transfer plan.",
  });

  const failedTasks = input.tasks.filter((task) =>
    ["failed", "needs_attention"].includes(task.status),
  );
  checks.push({
    id: "tasks",
    label: "Transfer steps complete",
    status:
      input.tasks.length > 0 && failedTasks.length === 0 && outstandingTasks === 0
        ? "pass"
        : failedTasks.length > 0
          ? "fail"
          : "warn",
    detail:
      failedTasks.length > 0
        ? `${failedTasks.length} step(s) failed or need attention.`
        : outstandingTasks > 0
          ? `${outstandingTasks} step(s) are still outstanding.`
          : `${completedTasks} of ${input.tasks.length} steps completed.`,
  });

  const missingAccounts = expected.filter(
    (entry) => !accountsByProvider.get(entry.provider)?.verified_at,
  );
  checks.push({
    id: "destination_accounts",
    label: "Destination accounts verified",
    status: missingAccounts.length === 0 ? "pass" : "warn",
    detail:
      missingAccounts.length === 0
        ? "Every required destination account has verification evidence."
        : `Missing verified destination account for: ${missingAccounts
            .map((entry) => entry.label)
            .join(", ")}.`,
  });

  const ownershipTasks = input.tasks.filter(
    (task) =>
      ["verify_ownership", "verify_domain"].includes(task.operation) &&
      task.status === "completed",
  );
  checks.push({
    id: "ownership_evidence",
    label: "Post-transfer ownership evidence",
    status: ownershipTasks.length > 0 || expected.length === 0 ? "pass" : "warn",
    detail:
      ownershipTasks.length > 0
        ? `${ownershipTasks.length} ownership verification step(s) completed.`
        : "No ownership verification step has completed yet.",
  });

  checks.push({
    id: "receipt",
    label: "Client receipt confirmed",
    status: input.session.receipt_confirmed_at ? "pass" : "warn",
    detail: input.session.receipt_confirmed_at
      ? `Receipt confirmed ${input.session.receipt_confirmed_at}.`
      : "The client has not confirmed receipt of the handover.",
  });

  const caveats: string[] = [
    "This report records technical evidence observed by HandoverOS. It is not a legal opinion or proof of contractual, trademark or copyright ownership.",
  ];

  if (expectedNames.has("vercel")) {
    const vercelAccount = accountsByProvider.get("vercel");
    caveats.push(
      vercelAccount?.verification_method === "source_access_revoked"
        ? "Vercel completion is evidenced by the client claim plus loss of source-account access. HandoverOS did not independently authenticate the destination Vercel account."
        : "Vercel ownership is verified by loss of source access and by the client's confirmation, not by signing in to the destination account.",
    );
  }

  if (
    input.tasks.some(
      (task) =>
        task.provider === "github" && task.operation === "request_transfer",
    )
  ) {
    caveats.push(
      "GitHub repository transfer requires the recipient to accept. HandoverOS verifies the repository owner after acceptance; the original owner may remain a collaborator.",
    );
  }

  if (input.tasks.some((task) => task.operation === "archive_fallback")) {
    caveats.push(
      "A repository archive is a delivery fallback. It does not transfer GitHub repository ownership.",
    );
  }

  if (expectedNames.has("supabase")) {
    caveats.push(
      "A Supabase project transfer moves project ownership. Billing, paid add-ons and organization-level settings may require separate action.",
    );
  }

  if (expectedNames.has("domain")) {
    caveats.push(
      "Domain verification proves DNS control through a TXT record. Registrar-level registrant transfer is manual and is not verified by DNS alone.",
    );
  }

  if (!input.session.receipt_confirmed_at) {
    caveats.push(
      "The handover is not closed because the client has not confirmed receipt.",
    );
  }

  const passes = checks.filter((check) => check.status === "pass").length;
  const warns = checks.filter((check) => check.status === "warn").length;
  const failures = checks.filter((check) => check.status === "fail").length;

  return {
    report_version: "1.0",
    generated_at: input.generatedAt,
    summary: {
      status: input.session.status,
      total_tasks: input.tasks.length,
      completed_tasks: completedTasks,
      outstanding_tasks: outstandingTasks,
      verified_accounts: input.accounts.filter((account) => account.verified_at)
        .length,
      recorded_accounts: input.accounts.length,
      checks_passed: passes,
      checks_warned: warns,
      checks_failed: failures,
    },
    handover: input.session,
    project: input.project,
    client: input.client,
    checks,
    accounts: input.accounts.map((account) => ({
      ...account,
      expected: expectedNames.has(account.provider),
    })),
    tasks: input.tasks.map((task) => ({
      ...task,
      automation: OPERATION_MODES[task.operation] ?? "unclassified",
    })),
    documents: input.documents,
    activity: input.events.slice(0, 30),
    caveats,
  };
}

export function reportToLines(report: HandoverReport) {
  const lines: string[] = [
    `Generated: ${report.generated_at}`,
    `Handover: ${report.handover.id}`,
    `Status: ${report.summary.status}`,
    `Project: ${report.project.name}`,
    `Website: ${report.project.website_url}`,
  ];

  if (report.client) {
    lines.push(
      `Client: ${report.client.full_name} <${report.client.email}>${
        report.client.company ? ` (${report.client.company})` : ""
      }`,
    );
  } else {
    lines.push("Client: not recorded");
  }

  lines.push(
    `Providers: hosting=${report.project.hosting_provider}, repository=${report.project.repository_provider}, database=${report.project.database_provider}, domain=${report.project.domain_provider}`,
    "",
    "Verification checks",
  );

  for (const check of report.checks) {
    lines.push(`[${check.status.toUpperCase()}] ${check.label}: ${check.detail}`);
  }

  lines.push("", "Transfer steps");
  if (report.tasks.length === 0) {
    lines.push("No transfer steps recorded.");
  }
  for (const task of report.tasks) {
    lines.push(
      `[${task.status}] ${task.provider} / ${task.operation} (${task.automation}) attempts=${task.attempt_count}${task.last_error ? ` error=${task.last_error}` : ""}`,
    );
  }

  lines.push("", "Destination accounts");
  if (report.accounts.length === 0) {
    lines.push("No destination accounts recorded.");
  }
  for (const account of report.accounts) {
    lines.push(
      `${account.provider}: ${account.account_identifier} verified=${account.verified_at ?? "no"} method=${account.verification_method ?? "none"}`,
    );
  }

  lines.push("", "Documents");
  if (report.documents.length === 0) {
    lines.push("No documents recorded.");
  }
  for (const document of report.documents) {
    lines.push(`${document.kind}: ${document.file_name} (${document.created_at})`);
  }

  lines.push("", "Important limitations");
  for (const caveat of report.caveats) {
    lines.push(`- ${caveat}`);
  }

  lines.push("", "Recent activity");
  for (const event of report.activity) {
    lines.push(
      `${event.created_at} [${event.actor_type}] ${event.message}`,
    );
  }

  return lines;
}
