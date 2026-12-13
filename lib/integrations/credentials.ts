import "server-only";

import { IntegrationError, IntegrationNotAuthorizedError } from "@/lib/integrations/base";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";
import type { ProviderKey } from "@/types/transfers";

export type VercelCredentials = {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  token_type?: string;
  scope?: string;
  user_id?: string;
  username?: string;
  auth_method?: "oauth" | "access_token";
};

export type GithubCredentials = {
  access_token: string;
  token_type?: string;
  scope?: string;
  expires_at?: number;
  refresh_token?: string;
  login?: string;
};

export type SupabaseManagementCredentials = {
  access_token: string;
  organization_slug?: string;
};

export type StoredCredentials =
  | VercelCredentials
  | GithubCredentials
  | SupabaseManagementCredentials
  | Record<string, Json | undefined>;

type SaveInput = {
  developerId: string;
  provider: ProviderKey;
  credentials: Json;
  accountLabel?: string | null;
  scopes?: string[] | null;
  metadata?: Json;
};

export async function saveIntegrationCredentials(input: SaveInput) {
  const admin = createAdminSupabaseClient();
  const now = new Date().toISOString();

  const { data: integration, error } = await admin
    .from("integrations")
    .upsert(
      {
        developer_id: input.developerId,
        provider: input.provider,
        status: "connected",
        account_label: input.accountLabel ?? null,
        scopes: input.scopes ?? null,
        metadata: input.metadata ?? {},
        last_checked_at: now,
        updated_at: now,
      },
      { onConflict: "developer_id,provider" },
    )
    .select("id")
    .single();

  if (error || !integration) {
    throw new IntegrationError(
      "Could not save the provider connection.",
      "credential_save_failed",
      false,
    );
  }

  const { error: secretError } = await admin
    .from("integration_secrets")
    .upsert(
      {
        integration_id: integration.id,
        encrypted_credentials: encryptSecret(JSON.stringify(input.credentials)),
        updated_at: now,
      },
      { onConflict: "integration_id" },
    );

  if (secretError) {
    throw new IntegrationError(
      "Could not store the provider credentials securely.",
      "credential_save_failed",
      false,
    );
  }

  return integration.id;
}

export async function updateStoredCredentials(
  developerId: string,
  provider: ProviderKey,
  credentials: Json,
) {
  const admin = createAdminSupabaseClient();
  const { data: integration } = await admin
    .from("integrations")
    .select("id")
    .eq("developer_id", developerId)
    .eq("provider", provider)
    .maybeSingle();

  if (!integration) {
    throw new IntegrationNotAuthorizedError(provider);
  }

  const { error } = await admin
    .from("integration_secrets")
    .update({
      encrypted_credentials: encryptSecret(JSON.stringify(credentials)),
      updated_at: new Date().toISOString(),
    })
    .eq("integration_id", integration.id);

  if (error) {
    throw new IntegrationError(
      "Could not refresh the provider connection.",
      "credential_save_failed",
      true,
    );
  }
}

export async function getIntegrationWithCredentials(
  developerId: string,
  provider: ProviderKey,
) {
  const admin = createAdminSupabaseClient();
  const { data: integration } = await admin
    .from("integrations")
    .select("*")
    .eq("developer_id", developerId)
    .eq("provider", provider)
    .maybeSingle();

  if (!integration) return null;

  const { data: secret } = await admin
    .from("integration_secrets")
    .select("encrypted_credentials")
    .eq("integration_id", integration.id)
    .maybeSingle();

  if (!secret) return { integration, credentials: null };

  try {
    const credentials = JSON.parse(
      decryptSecret(secret.encrypted_credentials),
    ) as StoredCredentials;
    return { integration, credentials };
  } catch {
    throw new IntegrationError(
      `${provider} credentials are unreadable. Reconnect the integration.`,
      "credentials_unreadable",
      false,
    );
  }
}

export async function getProviderCredentials<T extends StoredCredentials>(
  developerId: string,
  provider: ProviderKey,
): Promise<T> {
  const result = await getIntegrationWithCredentials(developerId, provider);
  if (!result || !result.credentials) {
    throw new IntegrationNotAuthorizedError(provider);
  }
  return result.credentials as T;
}

export async function disconnectIntegration(
  developerId: string,
  provider: ProviderKey,
) {
  const admin = createAdminSupabaseClient();
  await admin
    .from("integrations")
    .delete()
    .eq("developer_id", developerId)
    .eq("provider", provider);
}
