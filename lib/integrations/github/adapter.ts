import "server-only";

import {
  type IntegrationAdapter,
  type IntegrationConnectionState,
} from "@/lib/integrations/base";
import { PROVIDERS } from "@/lib/integrations/registry";

const REQUIRED_ENV = [
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
  "PROVIDER_TOKEN_ENCRYPTION_KEY",
];

export const githubAdapter: IntegrationAdapter = {
  provider: "github",
  capabilities: PROVIDERS.github,
  getRequiredEnv: () => REQUIRED_ENV,
  getPlatformStatus(): IntegrationConnectionState {
    const missing = REQUIRED_ENV.some((key) => !process.env[key]);
    return missing ? "misconfigured" : "connected";
  },
};

// Phase 4 implements repository discovery, permission validation, transfer
// requests, destination verification and ZIP archive fallback using documented
// GitHub REST endpoints. No call is made while authorization is absent.
