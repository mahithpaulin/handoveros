import { ArrowRight, ArrowLeftRight, LogOut } from "lucide-react";
import Link from "next/link";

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
import { portalSignOutAction } from "@/lib/actions/portal";
import { requireClient } from "@/lib/auth/require-client";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PortalHomePage() {
  const { user, supabase } = await requireClient();

  const { data: sessions, error } = await supabase
    .from("handover_sessions")
    .select(
      "id, project_id, status, created_at, updated_at, completed_at, client_email",
    )
    .eq("client_identity_id", user.id)
    .order("created_at", { ascending: false });

  const projectIds = [
    ...new Set((sessions ?? []).map((session) => session.project_id)),
  ];
  const { data: projects } = projectIds.length
    ? await supabase.from("projects").select("id, name, website_url").in("id", projectIds)
    : { data: [] as { id: string; name: string; website_url: string }[] };

  const projectById = new Map(
    (projects ?? []).map((project) => [project.id, project]),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Your handovers</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Signed in as {user.email ?? "your verified email"}.
          </p>
        </div>
        <form action={portalSignOutAction}>
          <Button type="submit" variant="outline" size="sm">
            <LogOut className="size-3.5" />
            Sign out
          </Button>
        </form>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>
            Could not load your handovers ({error.code ?? "database error"}).
          </AlertDescription>
        </Alert>
      ) : (sessions ?? []).length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight />}
          title="No handovers linked yet"
          description="Open the invitation link sent by the developer and confirm your identity. It will appear here once linked."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {(sessions ?? []).map((session) => {
            const project = projectById.get(session.project_id);
            return (
              <Card key={session.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle>{project?.name ?? "Handover"}</CardTitle>
                      <CardDescription className="mt-1">
                        {project?.website_url ?? session.client_email}
                      </CardDescription>
                    </div>
                    <StatusBadge status={session.status} />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Updated {formatDateTime(session.updated_at)}
                  </p>
                  <Button asChild size="sm" className="w-full">
                    <Link href={`/portal/${session.id}`}>
                      Open handover
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
