import { ArrowLeftRight, Plus } from "lucide-react";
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
import { formatDate, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HandoversPage() {
  const { supabase } = await requireUser();

  const { data: sessions, error } = await supabase
    .from("handover_sessions")
    .select(
      "id, project_id, client_id, status, client_email, token_expires_at, created_at",
    )
    .order("created_at", { ascending: false });

  const projectIds = [
    ...new Set((sessions ?? []).map((session) => session.project_id)),
  ];
  const clientIds = [
    ...new Set((sessions ?? []).map((session) => session.client_id)),
  ];

  const [{ data: projects }, { data: clients }] = await Promise.all([
    projectIds.length
      ? supabase.from("projects").select("id, name").in("id", projectIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    clientIds.length
      ? supabase
          .from("clients")
          .select("id, full_name")
          .in("id", clientIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
  ]);

  const projectNames = new Map(
    (projects ?? []).map((project) => [project.id, project.name]),
  );
  const clientNames = new Map(
    (clients ?? []).map((client) => [client.id, client.full_name]),
  );

  return (
    <>
      <PageHeader
        title="Handovers"
        description="Every transfer session, its client, and where each provider stands."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/dashboard/projects">
              <Plus className="size-3.5" />
              Choose a project
            </Link>
          </Button>
        }
      />

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>
            Could not load handovers ({error.code ?? "database error"}).
          </AlertDescription>
        </Alert>
      ) : (sessions ?? []).length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight />}
          title="No handovers yet"
          description="A handover begins from a registered project with a linked client. Secure client invitations will appear here as soon as the first session is created."
          action={
            <Button asChild size="sm">
              <Link href="/dashboard/projects">Open projects</Link>
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Project</TableHead>
                <TableHead className="hidden sm:table-cell">Client</TableHead>
                <TableHead className="hidden lg:table-cell">Invitation</TableHead>
                <TableHead className="hidden md:table-cell">Created</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(sessions ?? []).map((session) => (
                <TableRow key={session.id}>
                  <TableCell>
                    <Link
                      href={`/dashboard/projects/${session.project_id}`}
                      className="text-sm font-medium hover:underline"
                    >
                      {projectNames.get(session.project_id) ?? "Project"}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {session.client_email}
                    </p>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                    {clientNames.get(session.client_id) ?? "—"}
                  </TableCell>
                  <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                    Expires {formatDate(session.token_expires_at)}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {formatDateTime(session.created_at)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={session.status} />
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
