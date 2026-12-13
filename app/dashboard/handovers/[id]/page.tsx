import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  FileArchive,
  FileDown,
  FileText,
  Package,
  Play,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { RotateInvitationForm } from "@/components/handover/rotate-invitation-form";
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
import {
  approveHandoverAction,
  cancelHandoverAction,
  confirmStepAction,
  createSourceArchiveAction,
  retryTaskAction,
  startHandoverAction,
} from "@/lib/actions/handovers";
import { requireUser } from "@/lib/auth/require-user";
import {
  taskOperationLabel,
  taskProviderLabel,
} from "@/lib/transfer-engine/labels";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { Json } from "@/types/database";

export const dynamic = "force-dynamic";

const ERROR_MESSAGES: Record<string, string> = {
  approve_failed: "Could not approve the handover. The client may not be verified yet.",
  start_failed: "The handover was approved but the task plan could not be started.",
  not_approved: "Approve the handover before starting it.",
  step_failed: "Could not confirm that step.",
  retry_failed: "Could not retry that step.",
  archive_unavailable: "A source archive is only available for configured GitHub repositories.",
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

export default async function HandoverDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, supabase } = await requireUser();
  const { id } = await params;
  const query = await searchParams;

  const { data: session } = await supabase
    .from("handover_sessions")
    .select("*")
    .eq("id", id)
    .eq("developer_id", user.id)
    .maybeSingle();

  if (!session) notFound();

  const [
    { data: project },
    { data: client },
    { data: tasks },
    { data: accounts },
    { data: events },
    { data: documents },
  ] = await Promise.all([
      supabase.from("projects").select("*").eq("id", session.project_id).maybeSingle(),
      supabase.from("clients").select("*").eq("id", session.client_id).maybeSingle(),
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
        .limit(30),
      supabase
        .from("handover_documents")
        .select("id, file_name, kind, created_at")
        .eq("handover_session_id", session.id)
        .order("created_at", { ascending: false }),
    ]);

  if (!project) notFound();

  const accountByProvider = new Map(
    (accounts ?? []).map((account) => [account.provider, account]),
  );
  const errorKey = typeof query.error === "string" ? query.error : null;
  const canRotate = ["draft", "invited"].includes(session.status);
  const isClosed = ["completed", "cancelled"].includes(session.status);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/dashboard/handovers">
          <ArrowLeft className="size-3.5" />
          Handovers
        </Link>
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {project.name} handover
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <Link
              href={`/dashboard/projects/${project.id}`}
              className="hover:underline"
            >
              {project.website_url}
            </Link>
            {client ? ` · ${client.full_name} (${client.email})` : ""}
          </p>
        </div>
        <StatusBadge status={session.status} />
      </div>

      {errorKey ? (
        <Alert variant="destructive">
          <AlertDescription>
            {ERROR_MESSAGES[errorKey] ?? "Something went wrong. Try again."}
          </AlertDescription>
        </Alert>
      ) : null}

      {session.status === "client_verified" ? (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="text-sm">Client verified</CardTitle>
            <CardDescription>
              The client confirmed ownership of {session.client_email}. Approving
              starts the provider task plan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={approveHandoverAction}>
              <input type="hidden" name="sessionId" value={session.id} />
              <Button type="submit">
                <ShieldCheck className="size-4" />
                Approve and start handover
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {["approved", "needs_attention"].includes(session.status) ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              {session.status === "approved" ? "Ready to start" : "Resume handover"}
            </CardTitle>
            <CardDescription>
              Enqueue any missing provider steps. Existing steps are not
              duplicated.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={startHandoverAction}>
              <input type="hidden" name="sessionId" value={session.id} />
              <Button type="submit" variant="outline">
                <Play className="size-4" />
                {session.status === "approved" ? "Start transfer steps" : "Requeue missing steps"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {session.status === "verifying" ? (
        <Alert variant="info">
          <AlertDescription>
            All required transfer steps are verified. Waiting for the client to
            confirm receipt in the portal.
          </AlertDescription>
        </Alert>
      ) : null}

      {session.status === "completed" ? (
        <Alert variant="success">
          <AlertDescription>
            Handover complete. Receipt confirmed{" "}
            {formatDateTime(session.receipt_confirmed_at)}. The project is marked
            as transferred.
          </AlertDescription>
        </Alert>
      ) : null}

      {query.archive === "queued" ? (
        <Alert variant="info">
          <AlertDescription>
            The repository archive was queued. It will appear under documents
            when the worker finishes.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Invitation</CardTitle>
              <CardDescription>
                The raw link is only available when created or rotated.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1 text-xs text-muted-foreground">
                <p>Invited email: {session.client_email}</p>
                <p>Link expires: {formatDate(session.token_expires_at)}</p>
                <p>
                  Client verified:{" "}
                  {session.client_verified_at
                    ? formatDateTime(session.client_verified_at)
                    : "Not yet"}
                </p>
              </div>
              <RotateInvitationForm sessionId={session.id} canRotate={canRotate} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Destination accounts</CardTitle>
              <CardDescription>
                Submitted by the client. Verification results appear on tasks.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {accountByProvider.size === 0 ? (
                <p className="text-xs text-muted-foreground">
                  The client has not added destination accounts yet.
                </p>
              ) : (
                Array.from(accountByProvider.values()).map((account) => (
                  <div key={account.id}>
                    <p className="text-xs capitalize text-muted-foreground">
                      {account.provider}
                    </p>
                    <p className="font-mono text-xs">{account.account_identifier}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {account.verified_at
                        ? `Verified ${formatDateTime(account.verified_at)}`
                        : "Pending verification"}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {project.repository_provider === "github" &&
          project.repo_full_name &&
          !isClosed ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Source archive fallback</CardTitle>
                <CardDescription>
                  Download a ZIP snapshot of {project.repo_full_name} without
                  changing repository ownership. The source repository is never
                  deleted.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={createSourceArchiveAction}>
                  <input type="hidden" name="sessionId" value={session.id} />
                  <Button type="submit" size="sm" variant="outline">
                    <FileArchive className="size-3.5" />
                    Create repository archive
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Reports & delivery</CardTitle>
              <CardDescription>
                Generated from current handover records. PDF includes every
                verification check and limitation.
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
                <CardTitle className="text-sm">Documents</CardTitle>
                <CardDescription>
                  Private handover files, delivered through short-lived links.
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

          {!isClosed ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Cancel handover</CardTitle>
                <CardDescription>
                  Cancelling keeps all records but stops the transfer.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={cancelHandoverAction}>
                  <input type="hidden" name="sessionId" value={session.id} />
                  <Button type="submit" variant="outline" size="sm">
                    <Ban className="size-3.5" />
                    Cancel handover
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Transfer steps</CardTitle>
              <CardDescription>
                A step waiting on the client can be confirmed by either party
                once the external action is done.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(tasks ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Steps appear when the handover is approved.
                </p>
              ) : (
                <ul className="space-y-4">
                  {(tasks ?? []).map((task) => {
                    const instructions = resultString(task.result, "instructions");
                    const link = resultString(task.result, "claim_url");
                    return (
                      <li
                        key={task.id}
                        className="rounded-lg border border-border/80 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium">
                              {taskOperationLabel(task.operation)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {taskProviderLabel(task.provider)} · attempt{" "}
                              {task.attempt_count}/{task.max_attempts}
                            </p>
                          </div>
                          <StatusBadge status={task.status} />
                        </div>
                        {instructions ? (
                          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            {instructions}
                          </p>
                        ) : null}
                        {task.last_error ? (
                          <p className="mt-2 text-xs text-destructive">
                            {task.last_error}
                          </p>
                        ) : null}
                        <div className="mt-3 flex flex-wrap gap-2">
                          {link ? (
                            <Button asChild size="sm" variant="outline">
                              <a href={link} target="_blank" rel="noreferrer">
                                Open claim link
                              </a>
                            </Button>
                          ) : null}
                          {task.status === "awaiting_client" && !isClosed ? (
                            <form
                              action={
                                task.operation === "verify_domain"
                                  ? retryTaskAction
                                  : confirmStepAction
                              }
                            >
                              <input type="hidden" name="taskId" value={task.id} />
                              <Button type="submit" size="sm">
                                {task.operation === "verify_domain" ? (
                                  <RefreshCw className="size-3.5" />
                                ) : (
                                  <CheckCircle2 className="size-3.5" />
                                )}
                                {task.operation === "verify_domain"
                                  ? "Check DNS again"
                                  : "Mark external step complete"}
                              </Button>
                            </form>
                          ) : null}
                          {["failed", "needs_attention"].includes(task.status) &&
                          !isClosed ? (
                            <form action={retryTaskAction}>
                              <input type="hidden" name="taskId" value={task.id} />
                              <Button type="submit" size="sm" variant="outline">
                                <RefreshCw className="size-3.5" />
                                Retry step
                              </Button>
                            </form>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {(events ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">No events yet.</p>
              ) : (
                <ul className="space-y-3">
                  {(events ?? []).map((event) => (
                    <li key={event.id} className="flex items-start gap-3">
                      <Clock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                      <div>
                        <p className="text-xs">{event.message}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {event.actor_type} · {formatDateTime(event.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
