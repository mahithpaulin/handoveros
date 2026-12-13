import { NextResponse } from "next/server";

import { getAdapter } from "@/lib/integrations";
import { createOAuthState, generatePkcePair } from "@/lib/integrations/oauth";
import { githubAuthorizeUrl } from "@/lib/integrations/github/oauth";
import { vercelAuthorizeUrl } from "@/lib/integrations/vercel/oauth";
import {
  createServerSupabaseClient,
  hasSupabaseEnv,
} from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/utils";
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
  _request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider: rawProvider } = await context.params;
  const provider = rawProvider as ProviderKey;

  if (!OAUTH_PROVIDERS.has(provider)) {
    return NextResponse.redirect(integrationsUrl({ error: "unsupported_provider" }));
  }

  if (!hasSupabaseEnv() || getAdapter(provider).getPlatformStatus() !== "connected") {
    return NextResponse.redirect(
      integrationsUrl({ error: "provider_not_configured", provider }),
    );
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const loginUrl = new URL("/login", getSiteUrl());
    loginUrl.searchParams.set("next", "/dashboard/integrations");
    return NextResponse.redirect(loginUrl);
  }

  try {
    if (provider === "vercel") {
      const pkce = generatePkcePair();
      const state = await createOAuthState({
        developerId: user.id,
        provider,
        codeVerifier: pkce.verifier,
      });
      return NextResponse.redirect(
        vercelAuthorizeUrl({ state, codeChallenge: pkce.challenge }),
      );
    }

    const state = await createOAuthState({
      developerId: user.id,
      provider,
    });
    return NextResponse.redirect(githubAuthorizeUrl({ state }));
  } catch {
    return NextResponse.redirect(
      integrationsUrl({ error: "oauth_start_failed", provider }),
    );
  }
}
