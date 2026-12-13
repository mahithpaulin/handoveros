import assert from "node:assert/strict";
import test from "node:test";

import {
  buildHandoverReport,
  reportToLines,
  type HandoverReportInput,
} from "../lib/reports/handover-report";

function baseInput(): HandoverReportInput {
  return {
    generatedAt: "2026-12-13T00:00:00.000Z",
    session: {
      id: "11111111-1111-1111-1111-111111111111",
      project_id: "22222222-2222-2222-2222-222222222222",
      status: "completed",
      client_email: "client@example.com",
      created_at: "2026-12-01T00:00:00.000Z",
      client_verified_at: "2026-12-02T00:00:00.000Z",
      approved_at: "2026-12-03T00:00:00.000Z",
      completed_at: "2026-12-04T00:00:00.000Z",
      receipt_confirmed_at: "2026-12-04T00:00:00.000Z",
      cancelled_at: null,
    },
    project: {
      id: "22222222-2222-2222-2222-222222222222",
      name: "Example",
      website_url: "https://example.com",
      description: null,
      hosting_provider: "vercel",
      repository_provider: "github",
      database_provider: "supabase",
      domain_provider: "cloudflare",
      domain_name: "example.com",
      repo_full_name: "owner/example",
      vercel_project_id: "prj_test",
      supabase_project_ref: "abcdefghijklmnop",
    },
    client: {
      full_name: "Test Client",
      email: "client@example.com",
      company: null,
    },
    tasks: [
      {
        provider: "vercel",
        operation: "prepare_claim",
        status: "completed",
        attempt_count: 1,
        result: {},
        last_error: null,
        completed_at: "2026-12-03T01:00:00.000Z",
      },
      {
        provider: "vercel",
        operation: "verify_ownership",
        status: "completed",
        attempt_count: 2,
        result: {},
        last_error: null,
        completed_at: "2026-12-03T02:00:00.000Z",
      },
      {
        provider: "github",
        operation: "request_transfer",
        status: "completed",
        attempt_count: 1,
        result: {},
        last_error: null,
        completed_at: "2026-12-03T02:30:00.000Z",
      },
      {
        provider: "domain",
        operation: "verify_domain",
        status: "completed",
        attempt_count: 1,
        result: {},
        last_error: null,
        completed_at: "2026-12-03T03:00:00.000Z",
      },
    ],
    accounts: [
      {
        provider: "vercel",
        account_identifier: "client-team",
        account_label: null,
        verification_method: "source_access_revoked",
        verified_at: "2026-12-03T02:00:00.000Z",
      },
      {
        provider: "github",
        account_identifier: "client-gh",
        account_label: null,
        verification_method: "repository_owner_match",
        verified_at: "2026-12-03T03:00:00.000Z",
      },
      {
        provider: "supabase",
        account_identifier: "client-org",
        account_label: null,
        verification_method: "project_organization_match",
        verified_at: "2026-12-03T04:00:00.000Z",
      },
      {
        provider: "domain",
        account_identifier: "client-registrar",
        account_label: null,
        verification_method: "dns_txt",
        verified_at: "2026-12-03T05:00:00.000Z",
      },
    ],
    documents: [
      { file_name: "archive.zip", kind: "delivery_package", created_at: "2026-12-03T05:30:00.000Z" },
    ],
    events: [
      {
        actor_type: "system",
        event_type: "vercel.ownership_verified",
        provider: "vercel",
        message: "Verified.",
        created_at: "2026-12-03T02:00:00.000Z",
      },
    ],
  };
}

test("report marks a complete handover as passing", () => {
  const report = buildHandoverReport(baseInput());

  assert.equal(report.summary.status, "completed");
  assert.equal(report.summary.completed_tasks, 4);
  assert.equal(report.summary.outstanding_tasks, 0);
  assert.equal(report.summary.checks_failed, 0);
  assert.equal(report.summary.checks_warned, 0);
  assert.equal(report.checks.find((check) => check.id === "receipt")?.status, "pass");
});

test("report adds honest caveats for domain and Vercel", () => {
  const report = buildHandoverReport(baseInput());
  const caveats = report.caveats.join(" ");

  assert.match(caveats, /not a legal opinion/);
  assert.match(caveats, /Registrar-level registrant transfer is manual/);
  assert.match(caveats, /independently authenticate the destination Vercel/);
  assert.match(caveats, /requires the recipient to accept/);
});

test("report flags outstanding work and failed tasks", () => {
  const input = baseInput();
  input.session.status = "needs_attention";
  input.session.receipt_confirmed_at = null;
  input.accounts = input.accounts.filter((account) => account.provider !== "github");
  input.tasks.push({
    provider: "github",
    operation: "request_transfer",
    status: "needs_attention",
    attempt_count: 3,
    result: null,
    last_error: "Recipient has not accepted.",
    completed_at: null,
  });

  const report = buildHandoverReport(input);
  const taskCheck = report.checks.find((check) => check.id === "tasks");
  const accountCheck = report.checks.find(
    (check) => check.id === "destination_accounts",
  );

  assert.equal(taskCheck?.status, "fail");
  assert.equal(accountCheck?.status, "warn");
  assert.equal(report.summary.outstanding_tasks, 1);
  assert.ok(report.caveats.some((caveat) => caveat.includes("not confirmed receipt")));
});

test("report text includes checks, tasks and limitations", () => {
  const lines = reportToLines(buildHandoverReport(baseInput())).join("\n");

  assert.match(lines, /VERIFICATION CHECKS/i);
  assert.match(lines, /\[PASS\] Client identity verified/);
  assert.match(lines, /vercel \/ prepare_claim/);
  assert.match(lines, /Important limitations/);
});
