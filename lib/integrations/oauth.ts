import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { IntegrationError } from "@/lib/integrations/base";
import { encryptSecret, sha256Hex } from "@/lib/security/crypto";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { ProviderKey } from "@/types/transfers";

const STATE_TTL_MINUTES = 10;

export function generatePkcePair() {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256")
    .update(verifier)
    .digest("base64url");
  return { verifier, challenge };
}

export async function createOAuthState(input: {
  developerId: string;
  provider: ProviderKey;
  codeVerifier?: string;
  redirectTo?: string;
}) {
  const admin = createAdminSupabaseClient();
  const state = randomBytes(32).toString("base64url");

  const { error } = await admin.from("oauth_states").insert({
    developer_id: input.developerId,
    provider: input.provider,
    state_hash: sha256Hex(state),
    encrypted_code_verifier: input.codeVerifier
      ? encryptSecret(input.codeVerifier)
      : null,
    redirect_to: input.redirectTo ?? null,
    expires_at: new Date(
      Date.now() + STATE_TTL_MINUTES * 60 * 1000,
    ).toISOString(),
  });

  if (error) {
    throw new IntegrationError(
      "Could not start the authorization flow.",
      "oauth_state_failed",
      false,
    );
  }

  return state;
}

export async function consumeOAuthState(input: {
  state: string;
  provider: ProviderKey;
  developerId: string;
}) {
  const admin = createAdminSupabaseClient();
  const now = new Date().toISOString();

  const { data, error } = await admin
    .from("oauth_states")
    .update({ used_at: now })
    .eq("state_hash", sha256Hex(input.state))
    .eq("provider", input.provider)
    .eq("developer_id", input.developerId)
    .is("used_at", null)
    .gt("expires_at", now)
    .select("encrypted_code_verifier, redirect_to")
    .maybeSingle();

  if (error || !data) {
    throw new IntegrationError(
      "This authorization request is invalid or has expired. Start again.",
      "oauth_state_invalid",
      false,
    );
  }

  return data;
}
