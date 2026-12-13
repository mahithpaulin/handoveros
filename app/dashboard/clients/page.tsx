import { Plus, Search, Users } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireUser } from "@/lib/auth/require-user";
import { formatDate, initials } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { supabase } = await requireUser();
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[%,()]/g, "");

  let request = supabase
    .from("clients")
    .select("id, full_name, email, company, created_at")
    .order("created_at", { ascending: false });

  if (query) {
    request = request.or(
      `full_name.ilike.%${query}%,email.ilike.%${query}%,company.ilike.%${query}%`,
    );
  }

  const { data: clients, error } = await request;

  const { data: projectRows } = await supabase
    .from("projects")
    .select("client_id");

  const projectCounts = new Map<string, number>();
  for (const project of projectRows ?? []) {
    if (!project.client_id) continue;
    projectCounts.set(
      project.client_id,
      (projectCounts.get(project.client_id) ?? 0) + 1,
    );
  }

  return (
    <>
      <PageHeader
        title="Clients"
        description="The people receiving website ownership. Their verified email controls access to the handover portal."
        actions={
          <Button asChild size="sm">
            <Link href="/dashboard/clients/new">
              <Plus className="size-3.5" />
              New client
            </Link>
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form className="relative w-full sm:max-w-xs" action="/dashboard/clients">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search clients…"
            className="pl-9"
            aria-label="Search clients"
          />
        </form>
        <p className="text-xs text-muted-foreground">
          {clients?.length ?? 0} {clients?.length === 1 ? "client" : "clients"}
        </p>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>
            Could not load clients ({error.code ?? "database error"}). Confirm
            the migrations have been applied.
          </AlertDescription>
        </Alert>
      ) : (clients ?? []).length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={query ? "No matching clients" : "No clients yet"}
          description={
            query
              ? "Try a different name, email or company."
              : "Add the client who will receive website ownership. You can create the project first and link a client later."
          }
          action={
            query ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard/clients">Clear search</Link>
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link href="/dashboard/clients/new">
                  <Plus className="size-3.5" />
                  Add your first client
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Client</TableHead>
                <TableHead className="hidden md:table-cell">Company</TableHead>
                <TableHead className="hidden sm:table-cell">Projects</TableHead>
                <TableHead className="hidden lg:table-cell">Added</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(clients ?? []).map((client) => (
                <TableRow key={client.id}>
                  <TableCell>
                    <Link
                      href={`/dashboard/clients/${client.id}`}
                      className="flex items-center gap-3"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
                        {initials(client.full_name, client.email)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {client.full_name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {client.email}
                        </span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {client.company ?? "—"}
                  </TableCell>
                  <TableCell className="hidden text-sm sm:table-cell">
                    {projectCounts.get(client.id) ?? 0}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                    {formatDate(client.created_at)}
                  </TableCell>
                  <TableCell>
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/dashboard/clients/${client.id}`}>View</Link>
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
