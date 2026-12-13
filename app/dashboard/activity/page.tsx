import { Activity as ActivityIcon, ScrollText } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth/require-user";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const { supabase } = await requireUser();

  const [eventsResult, auditsResult, projectsResult] = await Promise.all([
    supabase
      .from("transfer_events")
      .select(
        "id, event_type, message, provider, metadata, project_id, handover_session_id, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("audit_logs")
      .select("id, action, resource_type, resource_id, metadata, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("projects").select("id, name"),
  ]);

  const projectNames = new Map(
    (projectsResult.data ?? []).map((project) => [project.id, project.name]),
  );

  const error = eventsResult.error ?? auditsResult.error;

  return (
    <>
      <PageHeader
        title="Activity"
        description="An append-only view of handover events and account actions. Provider tokens are never recorded here."
      />

      {error ? (
        <Alert variant="destructive" className="mb-6">
          <AlertDescription>
            Could not load activity ({error.code ?? "database error"}).
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ActivityIcon className="size-4 text-muted-foreground" />
              Transfer events
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(eventsResult.data ?? []).length === 0 ? (
              <EmptyState
                icon={<ActivityIcon />}
                title="No transfer events"
                description="Events are recorded when handovers are created and provider tasks run."
                className="border-0 bg-transparent py-8"
              />
            ) : (
              <ol className="space-y-4">
                {(eventsResult.data ?? []).map((event) => (
                  <li
                    key={event.id}
                    className="border-b border-border/60 pb-4 last:border-0 last:pb-0"
                  >
                    <p className="text-sm">{event.message}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {projectNames.get(event.project_id ?? "") ?? "Handover"}
                      {event.provider ? ` · ${event.provider}` : ""} ·{" "}
                      {formatDateTime(event.created_at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ScrollText className="size-4 text-muted-foreground" />
              Account audit log
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(auditsResult.data ?? []).length === 0 ? (
              <EmptyState
                icon={<ScrollText />}
                title="No account actions recorded"
                description="Client and project changes are written to the audit log automatically."
                className="border-0 bg-transparent py-8"
              />
            ) : (
              <ol className="space-y-3">
                {(auditsResult.data ?? []).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-3 border-b border-border/60 pb-3 text-sm last:border-0 last:pb-0"
                  >
                    <div>
                      <p className="font-medium">
                        {entry.action.replaceAll(".", " ")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {entry.resource_type ?? "account"}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(entry.created_at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
