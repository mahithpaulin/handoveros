import {
  ArrowLeft,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  FileDown,
  FileText,
  Package,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StatusBadge } from "@/components/shared/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  confirmClientStepAction,
  confirmHandoverReceiptAction,
  recheckClientStepAction,
  saveDestinationAccountAction,
} from "@/lib/actions/portal";
import { requireClient } from "@/lib/auth/require-client";
import {
  taskOperationLabel,
  taskProviderLabel,
} from "@/lib/transfer-engine/labels";
import { formatDateTime } from "@/lib/utils";
import type { Json } from "@/types/database";

export const dynamic = "force-dynamic";

const ERROR_MESSAGES: Record<string, string> = {
  account_invalid: "Check the destination account details and try again.",
  account_save_failed: "Could not save the destination account.",
  provider_not_used: "That provider is not part of this handover.",
  step_failed: "Could not confirm that step. Try again or contact the sender.",
  receipt_failed: "Could not confirm receipt yet.",
  receipt_outstanding: "Some transfer steps are still open. Try again when all steps are complete.",
};

function resultString(result: Json | null, key: string) {
  if (
    result &&
    typeof result === "object" &&
    !Array.isArray(result) &&
    typeof result[key] === "string"
  ) {
    return result[key] as string;
  }
  return null;
}

const ACCOUNT_FIELDS: Array<{
  provider: "vercel" | "github" | "supabase" | "domain";
  label: string;
  identifierLabel: string;
  placeholder: string;
  hint: string;
}> = [
  {
    provider: "vercel",
    label: "Vercel",
    identifierLabel: "Vercel user or team",
    placeholder: "your-team",
    hint: "The Vercel username or team slug that should receive the project.",
  },
  {
    provider: "github",
    label: "GitHub",
    identifierLabel: "GitHub user or organization",
    placeholder: "your-username",
    hint: "The GitHub account that will own the repository.",
  },
  {
    provider: "supabase",
    label: "Supabase",
    identifierLabel: "Supabase organization slug",
    placeholder: "your-org",
    hint: "The organization that should receive the Supabase project.",
  },
  {
    provider: "domain",
    label: "Domain",
    identifierLabel: "Registrant reference",
    placeholder: "Registrant email or account name",
    hint: "Who will be recorded as the domain owner. Registrar transfers remain manual.",
  },
];

export default async function PortalSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, supabase } = await requireClient();
  const { id } = await params;
  const query = await searchParams;

  const { data: session } = await supabase
    .from("handover_sessions")
    .select("*")
    .eq("id", id)
    .eq("client_identity_id", user.id)
    .maybeSingle();

  if (!session) notFound();

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", session.project_id)
    .maybeSingle();

  if (!project) notFound();

  const [
    { data: tasks },
    { data: accounts },
    { data: events },
    { data: documents },
  ] = await Promise.all([
      supabase
        .from("transfer_tasks")
        .select("*")
        .eq("handover_session_id", session.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("handover_accounts")
        .select("*")
        .eq("handover_session_id", session.id),
      supabase
        .from("transfer_events")
        .select("id, actor_type, event_type, provider, message, created_at")
        .eq("handover_session_id", session.id)
        .order("created_at", { ascending: false })
        .limit(15),
      supabase
        .from("handover_documents")
        .select("id, file_name, kind, created_at")
        .eq("handover_session_id", session.id)
        .order("created_at", { ascending: false }),
    ]);

  const accountByProvider = new Map(
    (accounts ?? []).map((account) => [account.provider, account]),
  );

  const providers: Array<(typeof ACCOUNT_FIELDS)[number]> = [];
  for (const field of ACCOUNT_FIELDS) {
    const used =
      (field.provider === "vercel" && project.hosting_provider === "vercel") ||
      (field.provider === "github" && project.repository_provider === "github") ||
      (field.provider === "supabase" && project.database_provider === "supabase") ||
      (field.provider === "domain" && project.domain_provider !== "none");
    if (used) providers.push(field);
  }

  const awaitingTasks = (tasks ?? []).filter(
    (task) => task.status === "awaiting_client",
  );
  const errorKey = typeof query.error === "string" ? query.error : null;

  const statusAlert:
    | { variant: "info" | "success" | "warning" | "destructive"; message: string }
    | null =
    session.status === "completed"
      ? {
          variant: "success",
          message: `Handover complete. Receipt confirmed ${
            session.receipt_confirmed_at
              ? formatDateTime(session.receipt_confirmed_at)
              : "just now"
          }.`,
        }
      : session.status === "verifying"
        ? {
            variant: "info",
            message:
              "All transfer steps are verified. Review the result and confirm receipt.",
          }
        : session.status === "needs_attention"
          ? {
              variant: "warning",
              message:
                "One transfer step needs attention. The sender has been notified in their dashboard.",
            }
          : session.status === "client_verified"
            ? {
                variant: "info",
                message:
                  "Your identity is verified. The sender must approve the plan before transfers begin.",
              }
            : session.status === "cancelled"
              ? { variant: "destructive", message: "This handover was cancelled." }
              : null;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/portal">
          <ArrowLeft className="size-3.5" />
          All handovers
        </Link>
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{project.website_url}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={session.status} />
          <Button asChild variant="outline" size="sm">
            <a href={project.website_url} target="_blank" rel="noreferrer">
              <ExternalLink className="size-3.5" />
              Visit
            </a>
          </Button>
        </div>
      </div>

      {errorKey ? (
        <Alert variant="destructive">
          <AlertDescription>
            {ERROR_MESSAGES[errorKey] ?? "Something went wrong. Try again."}
          </AlertDescription>
        </Alert>
      ) : null}
      {typeof query.saved === "string" ? (
        <Alert variant="success">
          <AlertDescription>Destination account saved.</AlertDescription>
        </Alert>
      ) : null}
      {typeof query.step === "string" ? (
        <Alert variant="success">
          <AlertDescription>
            {query.step === "recheck"
              ? "DNS check queued. Refresh in a moment to see the result."
              : "Step confirmed. Verification will continue."}
          </AlertDescription>
        </Alert>
      ) : null}
      {statusAlert ? (
        <Alert variant={statusAlert.variant}>
          <AlertDescription>{statusAlert.message}</AlertDescription>
        </Alert>
      ) : null}

      {awaitingTasks.length > 0 ? (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle className="text-sm">Your action is needed</CardTitle>
            <CardDescription>
              Complete the step with the provider, then confirm here. HandoverOS
              verifies the result before the handover can complete.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {awaitingTasks.map((task) => {
              const instructions = resultString(task.result, "instructions");
              const link = resultString(task.result, "claim_url");
              return (
                <div
                  key={task.id}
                  className="space-y-3 rounded-lg border border-border/80 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">
                        {taskOperationLabel(task.operation)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {taskProviderLabel(task.provider)}
                      </p>
                    </div>
                    <StatusBadge status={task.status} />
                  </div>
                  {instructions ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {instructions}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {link ? (
                      <Button asChild size="sm" variant="outline">
                        <a href={link} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-3.5" />
                          Open provider
                        </a>
                      </Button>
                    ) : null}
                    {task.operation === "verify_domain" ? (
                      <form action={recheckClientStepAction}>
                        <input type="hidden" name="taskId" value={task.id} />
                        <Button type="submit" size="sm">
                          <RefreshCw className="size-3.5" />
                          Check DNS again
                        </Button>
                      </form>
                    ) : (
                      <form action={confirmClientStepAction}>
                        <input type="hidden" name="taskId" value={task.id} />
                        <Button type="submit" size="sm">
                          <CheckCircle2 className="size-3.5" />
                          I completed this step
                        </Button>
                      </form>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      {session.status === "verifying" ? (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="text-sm">Confirm receipt</CardTitle>
            <CardDescription>
              All required steps are verified. Confirming receipt marks the
              project as transferred and closes the handover.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={confirmHandoverReceiptAction}>
              <input type="hidden" name="sessionId" value={session.id} />
              <Button type="submit">
                <ShieldCheck className="size-4" />
                Confirm receipt and take ownership
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Destination accounts</CardTitle>
            <CardDescription>
              Add the accounts that should receive each service. These are used
              for verification, never for passwords.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {providers.map((field) => {
              const account = accountByProvider.get(field.provider);
              return (
                <div key={field.provider} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">{field.label}</p>
                    {account?.verified_at ? (
                      <span className="flex items-center gap-1 text-xs text-success">
                        <CheckCircle2 className="size-3.5" />
                        Verified
                      </span>
                    ) : account ? (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <CircleDashed className="size-3.5" />
                        Pending verification
                      </span>
                    ) : null}
                  </div>
                  {account ? (
                    <p className="rounded-md bg-muted/40 px-3 py-2 font-mono text-xs">
                      {account.account_identifier}
                    </p>
                  ) : null}
                  {!["completed", "cancelled"].includes(session.status) ? (
                    <form action={saveDestinationAccountAction} className="space-y-2">
                      <input type="hidden" name="sessionId" value={session.id} />
                      <input type="hidden" name="provider" value={field.provider} />
                      <Field
                        label={field.identifierLabel}
                        htmlFor={`${field.provider}-identifier`}
                        hint={field.hint}
                      >
                        <Input
                          id={`${field.provider}-identifier`}
                          name="accountIdentifier"
                          defaultValue={account?.account_identifier ?? ""}
                          placeholder={field.placeholder}
                          required
                        />
                      </Field>
                      <Button type="submit" size="sm" variant="outline">
                        {account ? "Update account" : "Save account"}
                      </Button>
                    </form>
                  ) : null}
                </div>
              );
            })}
            {providers.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No destination accounts are needed for this handover.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Transfer steps</CardTitle>
              <CardDescription>
                Provider operations run in a verified sequence.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(tasks ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Steps appear after the sender approves the handover.
                </p>
              ) : (
                <ul className="space-y-3">
                  {(tasks ?? []).map((task) => (
                    <li key={task.id} className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm">{taskOperationLabel(task.operation)}</p>
                        <p className="text-xs text-muted-foreground">
                          {taskProviderLabel(task.provider)}
                          {task.last_error ? ` · ${task.last_error}` : ""}
                        </p>
                      </div>
                      <StatusBadge status={task.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Reports & delivery</CardTitle>
              <CardDescription>
                Download the current handover record or a ZIP with the report and
                shared files.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button asChild size="sm" variant="outline">
                <a href={`/api/handovers/${session.id}/report?format=pdf`}>
                  <FileText className="size-3.5" />
                  Download PDF report
                </a>
              </Button>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/handovers/${session.id}/report?format=json`}>
                  <FileDown className="size-3.5" />
                  Download JSON report
                </a>
              </Button>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/handovers/${session.id}/package`}>
                  <Package className="size-3.5" />
                  Download delivery package
                </a>
              </Button>
            </CardContent>
          </Card>

          {(documents ?? []).length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Handover files</CardTitle>
                <CardDescription>
                  Private files shared by the sender. Links expire quickly.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {(documents ?? []).map((document) => (
                  <a
                    key={document.id}
                    href={`/api/documents/${document.id}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/70 px-3 py-2 text-xs hover:bg-muted/40"
                  >
                    <span className="truncate">{document.file_name}</span>
                    <FileDown className="size-3.5 shrink-0 text-muted-foreground" />
                  </a>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Recent activity</CardTitle>
            </CardHeader>
            <CardContent>
              {(events ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">No activity yet.</p>
              ) : (
                <ul className="space-y-3">
                  {(events ?? []).map((event) => (
                    <li key={event.id}>
                      <p className="text-xs">{event.message}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatDateTime(event.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Signed in as {user.email}. Handover reference {session.id.slice(0, 8)}.
      </p>
    </div>
  );
}
