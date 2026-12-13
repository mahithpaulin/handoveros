import {
  ArrowLeftRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Circle,
  FolderKanban,
  Plug,
  Plus,
  Users,
} from "lucide-react";
import Link from "next/link";

import { StatCard } from "@/components/dashboard/stat-card";
import { PageHeader } from "@/components/shared/page-header";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { requireUser } from "@/lib/auth/require-user";
import { formatDate, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardOverviewPage() {
  const { user, profile, supabase } = await requireUser();

  const [
    clientsResult,
    projectsResult,
    activeHandoversResult,
    completedHandoversResult,
    integrationsResult,
    recentProjectsResult,
    recentEventsResult,
  ] = await Promise.all([
    supabase.from("clients").select("id", { count: "exact", head: true }),
    supabase.from("projects").select("id", { count: "exact", head: true }),
    supabase
      .from("handover_sessions")
      .select("id", { count: "exact", head: true })
      .in("status", ["invited", "client_verified", "approved", "in_progress"]),
    supabase
      .from("handover_sessions")
      .select("id", { count: "exact", head: true })
      .eq("status", "completed"),
    supabase
      .from("integrations")
      .select("id", { count: "exact", head: true })
      .eq("status", "connected"),
    supabase
      .from("projects")
      .select("id, name, website_url, status, client_id, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("transfer_events")
      .select("id, event_type, message, provider, created_at, project_id")
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  const queryError =
    clientsResult.error ??
    projectsResult.error ??
    activeHandoversResult.error ??
    completedHandoversResult.error ??
    integrationsResult.error ??
    recentProjectsResult.error ??
    recentEventsResult.error;

  if (queryError) {
    return (
      <>
        <PageHeader
          title="Overview"
          description="Your handover workspace at a glance."
        />
        <Alert variant="destructive">
          <AlertDescription>
            The database is not ready ({queryError.code ?? "unknown error"}).
            Apply the SQL migrations in{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              supabase/migrations
            </code>{" "}
            to your Supabase project, then reload this page.
          </AlertDescription>
        </Alert>
      </>
    );
  }

  const clientsCount = clientsResult.count ?? 0;
  const projectsCount = projectsResult.count ?? 0;
  const activeHandovers = activeHandoversResult.count ?? 0;
  const completedHandovers = completedHandoversResult.count ?? 0;
  const connectedIntegrations = integrationsResult.count ?? 0;

  const recentProjects = recentProjectsResult.data ?? [];
  const recentEvents = recentEventsResult.data ?? [];

  const clientIds = [
    ...new Set(
      recentProjects
        .map((project) => project.client_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const { data: clientRows } = clientIds.length
    ? await supabase
        .from("clients")
        .select("id, full_name")
        .in("id", clientIds)
    : { data: [] };

  const clientNames = new Map(
    (clientRows ?? []).map((client) => [client.id, client.full_name]),
  );

  const projectIds = [
    ...new Set(
      recentEvents
        .map((event) => event.project_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const { data: eventProjects } = projectIds.length
    ? await supabase.from("projects").select("id, name").in("id", projectIds)
    : { data: [] };

  const projectNames = new Map(
    (eventProjects ?? []).map((project) => [project.id, project.name]),
  );

  const steps = [
    {
      label: "Create your developer account",
      complete: true,
      href: "/dashboard/settings",
    },
    {
      label: "Add your first client",
      complete: clientsCount > 0,
      href: "/dashboard/clients/new",
    },
    {
      label: "Register a website",
      complete: projectsCount > 0,
      href: "/dashboard/projects/new",
    },
    {
      label: "Connect a provider account",
      complete: connectedIntegrations > 0,
      href: "/dashboard/integrations",
    },
  ];
  const completedSteps = steps.filter((step) => step.complete).length;
  const showChecklist = completedSteps < steps.length;

  const firstName = profile?.full_name?.split(" ")[0] ?? null;

  return (
    <>
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        description={`Signed in as ${user.email ?? "your account"}.`}
        actions={
          <Button asChild size="sm">
            <Link href="/dashboard/projects/new">
              <Plus className="size-3.5" />
              New project
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Clients"
          value={clientsCount}
          hint="People you are handing over to"
          icon={<Users />}
        />
        <StatCard
          label="Projects"
          value={projectsCount}
          hint="Registered websites"
          icon={<FolderKanban />}
        />
        <StatCard
          label="Active handovers"
          value={activeHandovers}
          hint="In progress or awaiting a client"
          icon={<ArrowLeftRight />}
        />
        <StatCard
          label="Completed"
          value={completedHandovers}
          hint="Ownership handovers finished"
          icon={<BadgeCheck />}
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Recent projects</CardTitle>
                <CardDescription>Your latest registered websites.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/dashboard/projects">
                  View all
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {recentProjects.length === 0 ? (
                <EmptyState
                  icon={<FolderKanban />}
                  title="No projects yet"
                  description="Register the first website you want to hand over. You can add provider details now and invite the client when you are ready."
                  action={
                    <Button asChild size="sm">
                      <Link href="/dashboard/projects/new">
                        <Plus className="size-3.5" />
                        Register a website
                      </Link>
                    </Button>
                  }
                />
              ) : (
                <div className="divide-y divide-border/70">
                  {recentProjects.map((project) => (
                    <Link
                      key={project.id}
                      href={`/dashboard/projects/${project.id}`}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {project.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {clientNames.get(project.client_id ?? "") ??
                            "No client assigned"}{" "}
                          · {formatDate(project.created_at)}
                        </p>
                      </div>
                      <StatusBadge status={project.status} />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Latest activity</CardTitle>
              <CardDescription>
                Transfer events and system decisions for your projects.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {recentEvents.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Activity appears here when a handover starts.
                </p>
              ) : (
                <ol className="relative space-y-4 border-l border-border pl-5">
                  {recentEvents.map((event) => (
                    <li key={event.id} className="relative">
                      <span className="absolute top-1.5 -left-[23px] size-2 rounded-full bg-border ring-4 ring-card" />
                      <p className="text-sm">{event.message}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {projectNames.get(event.project_id ?? "") ??
                          event.event_type}
                        {event.provider ? ` · ${event.provider}` : ""} ·{" "}
                        {formatDateTime(event.created_at)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {showChecklist ? (
            <Card>
              <CardHeader>
                <CardTitle>Get handover-ready</CardTitle>
                <CardDescription>
                  {completedSteps} of {steps.length} steps complete.
                </CardDescription>
                <Progress
                  value={(completedSteps / steps.length) * 100}
                  className="mt-3"
                />
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {steps.map((step) => (
                    <li key={step.label}>
                      <Link
                        href={step.href}
                        className="flex items-center gap-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {step.complete ? (
                          <span className="flex size-5 items-center justify-center rounded-full bg-success/15 text-success">
                            <Check className="size-3" />
                          </span>
                        ) : (
                          <Circle className="size-5 text-border" />
                        )}
                        <span className={step.complete ? "line-through" : ""}>
                          {step.label}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Provider connections</CardTitle>
              <CardDescription>
                {connectedIntegrations} connected. Provider handover flows are
                enabled as each integration is authorized.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button asChild variant="outline" size="sm" className="w-full justify-start">
                <Link href="/dashboard/integrations">
                  <Plug className="size-4" />
                  Manage integrations
                </Link>
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                HandoverOS only marks a service complete after ownership
                verification, never when a transfer is merely requested.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
