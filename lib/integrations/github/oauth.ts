import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import type { GithubCredentials } from "@/lib/integrations/credentials";

const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";

type GithubTokenResponse = {
  access_token?: string;
  token_type?: string;
  scope?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
};

function requiredEnv() {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new IntegrationError(
      "GitHub OAuth is not configured on this deployment.",
      "provider_not_configured",
      false,
    );
  }
  return { clientId, clientSecret };
}

export function githubRedirectUri() {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return `${base.replace(/\/+$/, "")}/api/integrations/github/callback`;
}

export function githubAuthorizeUrl(input: { state: string }) {
  const { clientId } = requiredEnv();
  const url = new URL(GITHUB_AUTHORIZE_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", githubRedirectUri());
  url.searchParams.set("scope", "repo read:org read:user user:email");
  url.searchParams.set("state", input.state);
  url.searchParams.set("allow_signup", "false");
  return url.toString();
}

export async function exchangeGithubCode(code: string): Promise<GithubCredentials> {
  const { clientId, clientSecret } = requiredEnv();

  const response = await fetch(GITHUB_TOKEN_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: githubRedirectUri(),
    }),
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => ({}))) as GithubTokenResponse;

  if (!response.ok || !payload.access_token) {
    throw new IntegrationError(
      payload.error_description ??
        "GitHub did not return an access token. Try connecting again.",
      "oauth_exchange_failed",
      false,
    );
  }

  return {
    access_token: payload.access_token,
    token_type: payload.token_type,
    scope: payload.scope,
    expires_at: payload.expires_in
      ? Date.now() + payload.expires_in * 1000
      : undefined,
    refresh_token: payload.refresh_token,
  };
}

export type GithubViewer = {
  id: number;
  login: string;
  name?: string | null;
  email?: string | null;
};

export async function getGithubViewer(accessToken: string) {
  const response = await fetch("https://api.github.com/user", {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${accessToken}`,
      "x-github-api-version": "2022-11-28",
      "user-agent": "HandoverOS/0.1",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new IntegrationError(
      "Could not read the GitHub account for this authorization.",
      "github_user_failed",
      false,
    );
  }

  return (await response.json()) as GithubViewer;
}
