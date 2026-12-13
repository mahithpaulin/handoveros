import { Plug, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ProviderCapabilityCard } from "@/components/transfer/provider-capability-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { listAdapters } from "@/lib/integrations";
import { AUTOMATION_LABELS } from "@/lib/integrations/registry";
import { formatDateTime } from "@/lib/utils";
import type { IntegrationStatus } from "@/types/database";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<IntegrationStatus, string> = {
  connected: "bg-success/10 text-success dark:bg-success/15",
  disconnected: "bg-muted text-muted-foreground",
  needs_attention:
    "bg-warning/15 text-warning-foreground dark:text-warning",
  error: "bg-destructive/10 text-destructive",
};

export default async function IntegrationsPage() {
  const { supabase } = await requireUser();
  const adapters = listAdapters();

  const { data: integrations, error } = await supabase
    .from("integrations")
    .select(
      "id, provider, status, account_label, scopes, last_checked_at, created_at",
    );

  const integrationByProvider = new Map(
    (integrations ?? []).map((integration) => [integration.provider, integration]),
  );

  return (
    <>
      <PageHeader
        title="Integrations"
        description="Provider connections are owned by you, never by the client. Credentials stay server-side and encrypted."
      />

      <Alert variant="info" className="mb-6">
        <ShieldCheck />
        <AlertDescription>
          HandoverOS declares the exact automation level of every provider
          operation. Nothing in this deployment performs a transfer until the
          relevant authorization is configured and approved.
        </AlertDescription>
      </Alert>

      {error ? (
        <Alert variant="destructive" className="mb-6">
          <AlertDescription>
            Could not load integrations ({error.code ?? "database error"}).
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-4">
        {adapters.map((adapter) => {
          const integration = integrationByProvider.get(adapter.provider);
          const platformStatus = adapter.getPlatformStatus();
          const status: IntegrationStatus =
            integration?.status ?? "disconnected";

          return (
            <Card key={adapter.provider}>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Plug className="size-4" />
                  </span>
                  <div>
                    <CardTitle className="text-sm">
                      {adapter.capabilities.name}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {adapter.capabilities.authorization === "oauth"
                        ? "OAuth connection"
                        : adapter.capabilities.authorization === "api_token"
                          ? "Management API token"
                          : "Guided manual workflow"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    Platform: {platformStatus === "connected" ? "ready" : "not configured"}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_STYLES[status]}`}
                  >
                    {status.replaceAll("_", " ")}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground">Authorized account</p>
                    <p className="mt-0.5 font-medium">
                      {integration?.account_label ?? "Not connected"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Last checked</p>
                    <p className="mt-0.5 font-medium">
                      {integration?.last_checked_at
                        ? formatDateTime(integration.last_checked_at)
                        : "Never"}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-muted-foreground">
                      Required server environment
                    </p>
                    <p className="mt-0.5 font-mono text-[11px]">
                      {adapter.getRequiredEnv().length > 0
                        ? adapter.getRequiredEnv().join(", ")
                        : "None — manual workflow"}
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 rounded-lg bg-muted/30 p-3 sm:grid-cols-2">
                  {adapter.capabilities.operations.slice(0, 4).map((operation) => (
                    <div key={operation.id} className="text-xs">
                      <p className="font-medium">{operation.label}</p>
                      <p className="text-muted-foreground">
                        {AUTOMATION_LABELS[operation.mode]}
                      </p>
                    </div>
                  ))}
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  {platformStatus === "connected"
                    ? "Platform credentials are present. Per-developer authorization is verified when a handover begins."
                    : "No provider calls are made yet. Add the required environment variables and complete the documented authorization flow to enable this adapter."}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <h2 className="mt-10 mb-3 text-sm font-semibold">Full capability matrix</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {adapters.map((adapter) => (
          <ProviderCapabilityCard
            key={adapter.provider}
            capabilities={adapter.capabilities}
          />
        ))}
      </div>
    </>
  );
}
