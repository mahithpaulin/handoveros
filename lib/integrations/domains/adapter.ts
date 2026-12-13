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

// DNS control verification is implemented. Registrar ownership transfer is
// manual by design.
