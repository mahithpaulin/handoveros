import { Link2, Plug, ShieldCheck, Unplug } from "lucide-react";
import Link from "next/link";

import { SupabaseTokenForm } from "@/components/integrations/supabase-token-form";
import { VercelTokenForm } from "@/components/integrations/vercel-token-form";
import { PageHeader } from "@/components/shared/page-header";
import { ProviderCapabilityCard } from "@/components/transfer/provider-capability-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { disconnectIntegrationAction } from "@/lib/actions/integrations";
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

const PAGE_MESSAGES: Record<string, { variant: "success" | "destructive"; text: string }> = {
  oauth_start_failed: { variant: "destructive", text: "Could not start the authorization flow." },
  oauth_exchange_failed: { variant: "destructive", text: "The provider rejected the authorization. Try connecting again." },
  oauth_denied: { variant: "destructive", text: "Authorization was cancelled or denied." },
  oauth_invalid_callback: { variant: "destructive", text: "The provider returned an incomplete authorization response." },
  oauth_session_lost: { variant: "destructive", text: "Your session expired during authorization. Sign in and reconnect." },
  vercel_permissions: { variant: "destructive", text: "Vercel authorized sign-in but withheld project permissions because that feature is still private beta. Connect with an access token instead." },
  provider_not_configured: { variant: "destructive", text: "Provider credentials are not configured on this deployment." },
  disconnected: { variant: "success", text: "Integration disconnected and stored credentials deleted." },
  connected: { variant: "success", text: "Integration connected. Credentials are encrypted server-side." },
};

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireUser();
  const query = await searchParams;
  const adapters = listAdapters();

  const { data: integrations, error } = await supabase
    .from("integrations")
    .select(
      "id, provider, status, account_label, scopes, metadata, last_checked_at, created_at",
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

      {typeof query.connected === "string" ? (
        <Alert variant="success" className="mb-4">
          <AlertDescription>
            {PAGE_MESSAGES.connected.text}
          </AlertDescription>
        </Alert>
      ) : null}
      {typeof query.disconnected === "string" ? (
        <Alert variant="success" className="mb-4">
          <AlertDescription>
            {PAGE_MESSAGES.disconnected.text}
          </AlertDescription>
        </Alert>
      ) : null}
      {typeof query.error === "string" ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            {PAGE_MESSAGES[query.error]?.text ?? "Provider authorization failed."}
          </AlertDescription>
        </Alert>
      ) : null}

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
          const metadata =
            integration?.metadata &&
            typeof integration.metadata === "object" &&
            !Array.isArray(integration.metadata)
              ? (integration.metadata as Record<string, unknown>)
              : {};
          const connectionMethod =
            status !== "connected"
              ? null
              : metadata.auth_method === "access_token"
                ? "Access token"
                : metadata.auth_method === "oauth" ||
                    adapter.capabilities.authorization === "oauth"
                  ? "OAuth"
                  : adapter.capabilities.authorization === "api_token"
                    ? "Management API token"
                    : "Guided workflow";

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
                      {adapter.provider === "vercel"
                        ? "OAuth or access token"
                        : adapter.capabilities.authorization === "oauth"
                          ? "OAuth connection"
                          : adapter.capabilities.authorization === "api_token"
                            ? "Management API token"
                            : "Guided manual workflow"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    Platform: {platformStatus === "connected" ? "ready" : "not configured"}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_STYLES[status]}`}
                  >
                    {status.replaceAll("_", " ")}
                  </span>
                  {adapter.provider === "vercel" &&
                  status === "connected" &&
                  platformStatus !== "connected" ? (
                    <form action={disconnectIntegrationAction}>
                      <input type="hidden" name="provider" value={adapter.provider} />
                      <Button type="submit" size="sm" variant="ghost">
                        <Unplug className="size-3.5" />
                        Remove token
                      </Button>
                    </form>
                  ) : null}
                  {adapter.capabilities.authorization === "api_token" &&
                  status === "connected" ? (
                    <form action={disconnectIntegrationAction}>
                      <input type="hidden" name="provider" value={adapter.provider} />
                      <Button type="submit" size="sm" variant="ghost">
                        <Unplug className="size-3.5" />
                        Remove token
                      </Button>
                    </form>
                  ) : null}
                  {adapter.capabilities.authorization === "oauth" &&
                  platformStatus === "connected" ? (
                    status === "connected" ? (
                      <>
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/api/integrations/${adapter.provider}/start`}>
                            <Link2 className="size-3.5" />
                            Reconnect
                          </Link>
                        </Button>
                        <form action={disconnectIntegrationAction}>
                          <input
                            type="hidden"
                            name="provider"
                            value={adapter.provider}
                          />
                          <Button type="submit" size="sm" variant="ghost">
                            <Unplug className="size-3.5" />
                            Disconnect
                          </Button>
                        </form>
                      </>
                    ) : (
                      <Button asChild size="sm">
                        <Link href={`/api/integrations/${adapter.provider}/start`}>
                          <Link2 className="size-3.5" />
                          Connect
                        </Link>
                      </Button>
                    )
                  ) : null}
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
                  {connectionMethod ? (
                    <div>
                      <p className="text-muted-foreground">Connection method</p>
                      <p className="mt-0.5 font-medium">{connectionMethod}</p>
                    </div>
                  ) : null}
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

                {adapter.provider === "supabase" ? (
                  <SupabaseTokenForm connected={status === "connected"} />
                ) : null}
                {adapter.provider === "vercel" ? (
                  <VercelTokenForm connected={status === "connected"} />
                ) : null}

                <p className="text-xs leading-relaxed text-muted-foreground">
                  {adapter.provider === "vercel"
                    ? "Vercel OAuth project permissions are still private beta. Use an access token if OAuth cannot access projects; the client always accepts the claim in Vercel."
                    : adapter.capabilities.authorization === "api_token"
                      ? "Supabase project transfers use the documented Management API. The token must see both the source and destination organization; transfers still require handover approval first."
                      : adapter.capabilities.authorization === "manual"
                        ? "Registrar actions stay manual. HandoverOS only records instructions and verifies DNS evidence."
                        : platformStatus === "connected"
                          ? "OAuth connects your account. Tokens are encrypted at rest and refreshed server-side; password and MFA are handled only by the provider."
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
