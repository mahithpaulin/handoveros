import "server-only";

import {
  type IntegrationAdapter,
  type IntegrationConnectionState,
} from "@/lib/integrations/base";
import { PROVIDERS } from "@/lib/integrations/registry";

const REQUIRED_ENV = ["SUPABASE_MANAGEMENT_API_TOKEN"];

export const supabaseManagementAdapter: IntegrationAdapter = {
  provider: "supabase",
  capabilities: PROVIDERS.supabase,
  getRequiredEnv: () => REQUIRED_ENV,
  getPlatformStatus(): IntegrationConnectionState {
    const missing = REQUIRED_ENV.some((key) => !process.env[key]);
    return missing ? "misconfigured" : "connected";
  },
};

// Phase 5 implements project inspection, destination validation, transfer
// preview and post-transfer verification through the documented Supabase
// Management API. Project ownership moves are only automated where a documented
// endpoint exists; otherwise the workflow is explicitly marked manual.
