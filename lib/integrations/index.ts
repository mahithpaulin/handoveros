import "server-only";

import type { IntegrationAdapter } from "@/lib/integrations/base";
import { domainAdapter } from "@/lib/integrations/domains/adapter";
import { githubAdapter } from "@/lib/integrations/github/adapter";
import { supabaseManagementAdapter } from "@/lib/integrations/supabase/adapter";
import { vercelAdapter } from "@/lib/integrations/vercel/adapter";
import type { ProviderKey } from "@/types/transfers";

const ADAPTERS: Record<ProviderKey, IntegrationAdapter> = {
  vercel: vercelAdapter,
  github: githubAdapter,
  supabase: supabaseManagementAdapter,
  domain: domainAdapter,
};

export function getAdapter(provider: ProviderKey) {
  return ADAPTERS[provider];
}

export function listAdapters() {
  return Object.values(ADAPTERS);
}
