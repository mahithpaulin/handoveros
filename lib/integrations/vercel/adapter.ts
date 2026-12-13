import "server-only";

import {
  type IntegrationAdapter,
  type IntegrationConnectionState,
} from "@/lib/integrations/base";
import { PROVIDERS } from "@/lib/integrations/registry";

const REQUIRED_ENV = [
  "VERCEL_CLIENT_ID",
  "VERCEL_CLIENT_SECRET",
  "PROVIDER_TOKEN_ENCRYPTION_KEY",
];

export const vercelAdapter: IntegrationAdapter = {
  provider: "vercel",
  capabilities: PROVIDERS.vercel,
  getRequiredEnv: () => REQUIRED_ENV,
  getPlatformStatus(): IntegrationConnectionState {
    const missing = REQUIRED_ENV.some((key) => !process.env[key]);
    return missing ? "misconfigured" : "connected";
  },
};

// Phase 3 implements project listing, transfer claim preparation and ownership
// verification using documented Vercel REST endpoints. No call is made while
// authorization is absent.
