import { FolderKanban, Plus } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireUser } from "@/lib/auth/require-user";
import { cn, formatDate } from "@/lib/utils";
import type { ProjectStatus } from "@/types/database";

export const dynamic = "force-dynamic";

const FILTERS: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "in_handover", label: "In handover" },
  { value: "transferred", label: "Transferred" },
  { value: "archived", label: "Archived" },
];

const VALID_STATUSES: ProjectStatus[] = [
  "draft",
  "in_handover",
  "transferred",
  "archived",
];

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { supabase } = await requireUser();
  const params = await searchParams;
  const status = VALID_STATUSES.includes(params.status as ProjectStatus)
    ? (params.status as ProjectStatus)
    : null;

  let request = supabase
    .from("projects")
    .select(
      "id, name, website_url, status, client_id, hosting_provider, repository_provider, database_provider, created_at",
    )
    .order("created_at", { ascending: false });

  if (status) request = request.eq("status", status);

  const { data: projects, error } = await request;

  const clientIds = [
    ...new Set(
      (projects ?? [])
        .map((project) => project.client_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const { data: clients } = clientIds.length
    ? await supabase.from("clients").select("id, full_name").in("id", clientIds)
    : { data: [] };

  const clientNames = new Map(
    (clients ?? []).map((client) => [client.id, client.full_name]),
  );

  return (
    <>
      <PageHeader
        title="Projects"
        description="Every website you manage. Register provider details once, then hand it over when the client is ready."
        actions={
          <Button asChild size="sm">
            <Link href="/dashboard/projects/new">
              <Plus className="size-3.5" />
              New project
            </Link>
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-1.5">
        {FILTERS.map((filter) => {
          const active = filter.value === "all" ? !status : status === filter.value;
          return (
            <Link
              key={filter.value}
              href={
                filter.value === "all"
                  ? "/dashboard/projects"
                  : `/dashboard/projects?status=${filter.value}`
              }
              className={cn(
                "rounded-full border border-transparent px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted",
                active && "border-border bg-card text-foreground shadow-xs",
              )}
            >
              {filter.label}
            </Link>
          );
        })}
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>
            Could not load projects ({error.code ?? "database error"}). Confirm
            the migrations have been applied.
          </AlertDescription>
        </Alert>
      ) : (projects ?? []).length === 0 ? (
        <EmptyState
          icon={<FolderKanban />}
          title={status ? "No projects in this state" : "No projects yet"}
          description={
            status
              ? "Try another filter or register a new project."
              : "Register a website with its hosting, repository, database and domain details."
          }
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
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Project</TableHead>
                <TableHead className="hidden md:table-cell">Client</TableHead>
                <TableHead className="hidden lg:table-cell">Stack</TableHead>
                <TableHead className="hidden sm:table-cell">Created</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(projects ?? []).map((project) => (
                <TableRow key={project.id}>
                  <TableCell>
                    <Link href={`/dashboard/projects/${project.id}`}>
                      <span className="block text-sm font-medium">
                        {project.name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {project.website_url}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {clientNames.get(project.client_id ?? "") ?? "Unassigned"}
                  </TableCell>
                  <TableCell className="hidden text-xs text-muted-foreground capitalize lg:table-cell">
                    {[
                      project.hosting_provider !== "none"
                        ? project.hosting_provider
                        : null,
                      project.repository_provider !== "none"
                        ? project.repository_provider
                        : null,
                      project.database_provider !== "none"
                        ? project.database_provider
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                    {formatDate(project.created_at)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={project.status} />
                  </TableCell>
                  <TableCell>
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/dashboard/projects/${project.id}`}>View</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
