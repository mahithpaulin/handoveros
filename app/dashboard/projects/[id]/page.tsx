import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Pencil,
  Play,
  Archive,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";

import { StartHandoverForm } from "@/components/handover/start-handover-form";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { ProviderCapabilityCard } from "@/components/transfer/provider-capability-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { setProjectStatusAction } from "@/lib/actions/projects";
import { requireUser } from "@/lib/auth/require-user";
import { PROVIDERS } from "@/lib/integrations/registry";
import { evaluateProjectReadiness } from "@/lib/verification/readiness";
import { formatDate } from "@/lib/utils";
import type { ProviderKey } from "@/types/transfers";

export const dynamic = "force-dynamic";

const PROVIDER_LABELS: Record<string, string> = {
  vercel: "Vercel",
  github: "GitHub",
  supabase: "Supabase",
  cloudflare: "Cloudflare Registrar",
  namecheap: "Namecheap",
  godaddy: "GoDaddy",
  google_domains: "Google Domains / Squarespace",
  other: "Other",
  none: "None",
};

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase } = await requireUser();
  const { id } = await params;

  const { data: project, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !project) notFound();

  const { data: client } = project.client_id
    ? await supabase
        .from("clients")
        .select("*")
        .eq("id", project.client_id)
        .maybeSingle()
    : { data: null };

  const { data: handovers } = await supabase
    .from("handover_sessions")
    .select("id, status, created_at, token_expires_at")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false });

  const readiness = evaluateProjectReadiness(project, client ?? null);
  const attention = readiness.filter((check) => check.status !== "passed");
  const activeHandover = (handovers ?? []).find(
    (handover) => !["completed", "cancelled"].includes(handover.status),
  );
  const handoverDisabledReason =
    project.status === "archived"
      ? "Restore the project before starting a handover."
      : project.status === "transferred"
        ? "This project has already been transferred."
        : !client
          ? "Link a client to the project first."
          : undefined;

  const providers: ProviderKey[] = [];
  if (project.hosting_provider === "vercel") providers.push("vercel");
  if (project.repository_provider === "github") providers.push("github");
  if (project.database_provider === "supabase") providers.push("supabase");
  if (project.domain_provider !== "none") providers.push("domain");

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link href="/dashboard/projects">
          <ArrowLeft className="size-3.5" />
          Projects
        </Link>
      </Button>

      <PageHeader
        title={project.name}
        description={project.website_url}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={project.website_url} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                Visit
              </a>
            </Button>
            <Button asChild size="sm">
              <Link href={`/dashboard/projects/${project.id}/edit`}>
                <Pencil className="size-3.5" />
                Edit
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <StatusBadge status={project.status} />
        <span className="text-xs text-muted-foreground">
          Registered {formatDate(project.created_at)}
        </span>
        {project.status === "archived" ? (
          <form action={setProjectStatusAction}>
            <input type="hidden" name="id" value={project.id} />
            <input type="hidden" name="status" value="draft" />
            <Button type="submit" variant="ghost" size="sm">
              <RotateCcw className="size-3.5" />
              Restore
            </Button>
          </form>
        ) : (
          <form action={setProjectStatusAction}>
            <input type="hidden" name="id" value={project.id} />
            <input type="hidden" name="status" value="archived" />
            <Button type="submit" variant="ghost" size="sm">
              <Archive className="size-3.5" />
              Archive
            </Button>
          </form>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Ownership map</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Client</p>
                {client ? (
                  <Link
                    href={`/dashboard/clients/${client.id}`}
                    className="font-medium hover:underline"
                  >
                    {client.full_name}{" "}
                    <span className="font-normal text-muted-foreground">
                      ({client.email})
                    </span>
                  </Link>
                ) : (
                  <p className="text-muted-foreground">Not assigned</p>
                )}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Hosting</p>
                <p>
                  {PROVIDER_LABELS[project.hosting_provider] ??
                    project.hosting_provider}
                  {project.vercel_project_id
                    ? ` · ${project.vercel_project_id}`
                    : ""}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Repository</p>
                <p>
                  {PROVIDER_LABELS[project.repository_provider] ??
                    project.repository_provider}
                  {project.repo_full_name ? ` · ${project.repo_full_name}` : ""}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Database</p>
                <p>
                  {PROVIDER_LABELS[project.database_provider] ??
                    project.database_provider}
                  {project.supabase_project_ref
                    ? ` · ${project.supabase_project_ref}`
                    : ""}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Domain</p>
                <p>
                  {project.domain_name ?? "No custom domain"}
                  {project.domain_provider !== "none"
                    ? ` · ${PROVIDER_LABELS[project.domain_provider] ?? project.domain_provider}`
                    : ""}
                </p>
              </div>
              {project.description ? (
                <div className="border-t border-border/70 pt-3">
                  <p className="text-xs text-muted-foreground">Description</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">
                    {project.description}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Handovers</CardTitle>
              <CardDescription>
                {handovers?.length
                  ? `${handovers.length} session${handovers.length === 1 ? "" : "s"}`
                  : "No handover started"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {activeHandover ? (
                <div className="space-y-2 rounded-lg border border-border/80 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium">Active handover</p>
                    <StatusBadge status={activeHandover.status} />
                  </div>
                  <Button asChild size="sm" variant="outline" className="w-full">
                    <Link href={`/dashboard/handovers/${activeHandover.id}`}>
                      Open handover
                    </Link>
                  </Button>
                </div>
              ) : (
                <StartHandoverForm
                  projectId={project.id}
                  disabledReason={handoverDisabledReason}
                />
              )}

              {(handovers ?? []).length > 0 ? (
                <ul className="space-y-2 border-t border-border/70 pt-3">
                  {(handovers ?? []).map((handover) => (
                    <li
                      key={handover.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <Link
                        href={`/dashboard/handovers/${handover.id}`}
                        className="text-xs hover:underline"
                      >
                        {formatDate(handover.created_at)}
                      </Link>
                      <StatusBadge status={handover.status} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Handover readiness</CardTitle>
              <CardDescription>
                Locally verifiable checks. Provider ownership is verified again
                after each transfer.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {readiness.map((check) => (
                  <li key={check.id} className="flex items-start gap-3">
                    {check.status === "passed" ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                    ) : check.status === "attention" ? (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                    ) : (
                      <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    )}
                    <div>
                      <p className="text-sm font-medium">{check.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {check.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              {attention.length > 0 ? (
                <Alert variant="warning" className="mt-5">
                  <AlertDescription>
                    {attention.length} item
                    {attention.length === 1 ? "" : "s"} need attention before a
                    clean handover. You can still invite the client; missing
                    provider configuration becomes a blocked transfer step.
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert variant="success" className="mt-5">
                  <AlertDescription>
                    All locally verifiable checks pass. Provider ownership will
                    still be verified independently during handover.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          <div>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Play className="size-4 text-muted-foreground" />
              Provider playbook
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {providers.map((provider) => (
                <ProviderCapabilityCard
                  key={provider}
                  capabilities={PROVIDERS[provider]}
                />
              ))}
              {providers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
                  No provider-backed services are configured for this project.
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
