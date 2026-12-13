import "server-only";

import {
  type IntegrationAdapter,
  type IntegrationConnectionState,
} from "@/lib/integrations/base";
import { PROVIDERS } from "@/lib/integrations/registry";

const REQUIRED_ENV = ["PROVIDER_TOKEN_ENCRYPTION_KEY"];

export const supabaseManagementAdapter: IntegrationAdapter = {
  provider: "supabase",
  capabilities: PROVIDERS.supabase,
  getRequiredEnv: () => REQUIRED_ENV,
  getPlatformStatus(): IntegrationConnectionState {
    const missing = REQUIRED_ENV.some((key) => !process.env[key]);
    return missing ? "misconfigured" : "connected";
  },
};

// Project inspection, destination validation, transfer preview, transfer and
// post-transfer verification use the documented Supabase Management API.
