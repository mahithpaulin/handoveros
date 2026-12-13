import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import type { VercelCredentials } from "@/lib/integrations/credentials";

const VERCEL_TOKEN_URL = "https://api.vercel.com/login/oauth/token";

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
  user_id?: string;
  error?: string;
  error_description?: string;
};

function requiredEnv() {
  const clientId = process.env.VERCEL_CLIENT_ID;
  const clientSecret = process.env.VERCEL_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new IntegrationError(
      "Vercel OAuth is not configured on this deployment.",
      "provider_not_configured",
      false,
    );
  }
  return { clientId, clientSecret };
}

export function vercelRedirectUri() {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return `${base.replace(/\/+$/, "")}/api/integrations/vercel/callback`;
}

export function vercelAuthorizeUrl(input: {
  state: string;
  codeChallenge: string;
}) {
  const { clientId } = requiredEnv();
  const url = new URL("https://vercel.com/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", vercelRedirectUri());
  url.searchParams.set("state", input.state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile offline_access");
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

function toCredentials(payload: TokenResponse): VercelCredentials {
  if (!payload.access_token) {
    throw new IntegrationError(
      payload.error_description ??
        "Vercel did not return an access token. Reconnect the integration.",
      "oauth_exchange_failed",
      false,
    );
  }

  const expiresIn = Number(payload.expires_in ?? 3600);
  return {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: Date.now() + Math.max(expiresIn - 60, 60) * 1000,
    token_type: payload.token_type,
    scope: payload.scope,
    user_id: payload.user_id,
  };
}

export async function exchangeVercelCode(input: {
  code: string;
  codeVerifier: string;
}) {
  const { clientId, clientSecret } = requiredEnv();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    code: input.code,
    redirect_uri: vercelRedirectUri(),
    code_verifier: input.codeVerifier,
  });

  const response = await fetch(VERCEL_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => ({}))) as TokenResponse;

  if (!response.ok) {
    throw new IntegrationError(
      payload.error_description ?? "Vercel authorization failed.",
      "oauth_exchange_failed",
      false,
    );
  }

  return toCredentials(payload);
}

export async function refreshVercelCredentials(
  credentials: VercelCredentials,
): Promise<VercelCredentials> {
  if (!credentials.refresh_token) {
    throw new IntegrationError(
      "Vercel authorization expired. Reconnect Vercel to continue.",
      "reauth_required",
      false,
    );
  }

  const { clientId, clientSecret } = requiredEnv();
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: credentials.refresh_token,
  });

  const response = await fetch(VERCEL_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => ({}))) as TokenResponse;

  if (!response.ok || !payload.access_token) {
    throw new IntegrationError(
      "Vercel authorization could not be refreshed. Reconnect Vercel.",
      "reauth_required",
      false,
    );
  }

  const refreshed = toCredentials({
    ...payload,
    refresh_token: payload.refresh_token ?? credentials.refresh_token,
    user_id: payload.user_id ?? credentials.user_id,
  });

  return refreshed;
}
