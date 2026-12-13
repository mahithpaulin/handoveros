import "server-only";

import {
  type IntegrationAdapter,
  type IntegrationConnectionState,
} from "@/lib/integrations/base";
import { PROVIDERS } from "@/lib/integrations/registry";

export const domainAdapter: IntegrationAdapter = {
  provider: "domain",
  capabilities: PROVIDERS.domain,
  getRequiredEnv: () => [],
  getPlatformStatus(): IntegrationConnectionState {
    return "connected";
  },
};

// Phase 5 implements registrar-specific instructions and DNS verification.
// Registrar ownership transfer is manual by design.
