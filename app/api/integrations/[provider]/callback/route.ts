import { NextResponse } from "next/server";

import { IntegrationError } from "@/lib/integrations/base";
import { saveIntegrationCredentials } from "@/lib/integrations/credentials";
import {
  exchangeGithubCode,
  getGithubViewer,
} from "@/lib/integrations/github/oauth";
import { consumeOAuthState } from "@/lib/integrations/oauth";
import {
  fetchVercelUser,
  hasVercelProjectAccess,
} from "@/lib/integrations/vercel/client";
import { exchangeVercelCode } from "@/lib/integrations/vercel/oauth";
import { decryptSecret } from "@/lib/security/crypto";
import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/utils";
import type { Json } from "@/types/database";
import type { ProviderKey } from "@/types/transfers";

export const dynamic = "force-dynamic";

const OAUTH_PROVIDERS = new Set<ProviderKey>(["vercel", "github"]);

function integrationsUrl(params: Record<string, string>) {
  const url = new URL("/dashboard/integrations", getSiteUrl());
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider: rawProvider } = await context.params;
  const provider = rawProvider as ProviderKey;
  const { searchParams } = new URL(request.url);

  if (!OAUTH_PROVIDERS.has(provider)) {
    return NextResponse.redirect(integrationsUrl({ error: "unsupported_provider" }));
  }

  const oauthError = searchParams.get("error");
  if (oauthError) {
    return NextResponse.redirect(
      integrationsUrl({ error: "oauth_denied", provider }),
    );
  }

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (!code || !state) {
    return NextResponse.redirect(
      integrationsUrl({ error: "oauth_invalid_callback", provider }),
    );
  }

  if (!hasSupabaseEnv()) {
    return NextResponse.redirect(new URL("/setup", getSiteUrl()));
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(
      integrationsUrl({ error: "oauth_session_lost", provider }),
    );
  }

  try {
    const stored = await consumeOAuthState({
      state,
      provider,
      developerId: user.id,
    });

    if (provider === "vercel") {
      if (!stored.encrypted_code_verifier) {
        throw new Error("Missing PKCE verifier.");
      }
      const credentials = await exchangeVercelCode({
        code,
        codeVerifier: decryptSecret(stored.encrypted_code_verifier),
      });
      const viewer = await fetchVercelUser(credentials.access_token);

      if (!(await hasVercelProjectAccess(credentials.access_token))) {
        throw new IntegrationError(
          "Vercel authorized sign-in but withheld project permissions. Use an access token connection instead.",
          "vercel_permissions_missing",
          false,
        );
      }

      await saveIntegrationCredentials({
        developerId: user.id,
        provider,
        credentials: {
          ...credentials,
          username: viewer.username,
          auth_method: "oauth",
        } as unknown as Json,
        accountLabel: viewer.username ?? viewer.email ?? viewer.id,
        scopes: credentials.scope
          ? credentials.scope.split(/[ ,]+/).filter(Boolean)
          : ["openid", "email", "profile", "offline_access"],
        metadata: {
          user_id: viewer.id,
          username: viewer.username,
          email: viewer.email ?? null,
        },
      });

      return NextResponse.redirect(
        integrationsUrl({ connected: "vercel" }),
      );
    }

    const credentials = await exchangeGithubCode(code);
    const viewer = await getGithubViewer(credentials.access_token);

    await saveIntegrationCredentials({
      developerId: user.id,
      provider,
      credentials: {
        ...credentials,
        login: viewer.login,
      } as unknown as Json,
      accountLabel: viewer.login,
      scopes: credentials.scope
        ? credentials.scope.split(/[ ,]+/).filter(Boolean)
        : [],
      metadata: {
        login: viewer.login,
        github_id: viewer.id,
        name: viewer.name ?? null,
      },
    });

    return NextResponse.redirect(integrationsUrl({ connected: "github" }));
  } catch (error) {
    return NextResponse.redirect(
      integrationsUrl({
        error:
          error instanceof IntegrationError &&
          error.code === "vercel_permissions_missing"
            ? "vercel_permissions"
            : "oauth_exchange_failed",
        provider,
      }),
    );
  }
}
