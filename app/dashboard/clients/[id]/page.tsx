import { notFound } from "next/navigation";
import { ArrowLeft, Building2, Calendar, Mail, Pencil } from "lucide-react";
import Link from "next/link";

import { DeleteClientForm } from "@/components/dashboard/delete-client-form";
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
import { deleteClientAction } from "@/lib/actions/clients";
import { requireUser } from "@/lib/auth/require-user";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ERROR_MESSAGES: Record<string, string> = {
  client_has_handovers:
    "This client cannot be deleted because handover sessions reference them. Keep the record for the audit trail.",
  delete_failed: "The client could not be deleted. Please try again.",
};

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { supabase } = await requireUser();
  const { id } = await params;
  const { error: errorParam } = await searchParams;

  const { data: client, error } = await supabase
    .from("clients")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !client) notFound();

  const { data: projects } = await supabase
    .from("projects")
    .select("id, name, website_url, status, hosting_provider, created_at")
    .eq("client_id", client.id)
    .order("created_at", { ascending: false });

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link href="/dashboard/clients">
          <ArrowLeft className="size-3.5" />
          Clients
        </Link>
      </Button>

      {errorParam ? (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>
            {ERROR_MESSAGES[errorParam] ?? "Something went wrong."}
          </AlertDescription>
        </Alert>
      ) : null}

      <PageHeader
        title={client.full_name}
        description={client.company ?? "Client record"}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/dashboard/clients/${client.id}/edit`}>
              <Pencil className="size-3.5" />
              Edit
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-sm">Client details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 size-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="break-all">{client.email}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Building2 className="mt-0.5 size-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Company</p>
                <p>{client.company ?? "—"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 size-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Added</p>
                <p>{formatDate(client.created_at)}</p>
              </div>
            </div>
            {client.notes ? (
              <div className="rounded-lg bg-muted/50 p-3">
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  Internal notes
                </p>
                <p className="whitespace-pre-wrap text-sm">{client.notes}</p>
              </div>
            ) : null}
            <div className="border-t border-border/70 pt-4">
              <DeleteClientForm
                action={deleteClientAction}
                clientId={client.id}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Projects</CardTitle>
            <CardDescription>
              Websites linked to this client. Handovers start from a project.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {(projects ?? []).length === 0 ? (
              <EmptyState
                title="No projects linked"
                description="Register a website and assign this client to prepare a handover."
                action={
                  <Button asChild size="sm">
                    <Link href="/dashboard/projects/new">Register a website</Link>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border/70">
                {(projects ?? []).map((project) => (
                  <Link
                    key={project.id}
                    href={`/dashboard/projects/${project.id}`}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{project.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {project.website_url}
                      </p>
                    </div>
                    <StatusBadge status={project.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
