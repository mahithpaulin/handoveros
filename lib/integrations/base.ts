import "server-only";

import type { ProviderCapabilities, ProviderKey } from "@/types/transfers";

export class IntegrationError extends Error {
  code: string;
  retryable: boolean;

  constructor(message: string, code = "integration_error", retryable = false) {
    super(message);
    this.name = "IntegrationError";
    this.code = code;
    this.retryable = retryable;
  }
}

export class IntegrationNotAuthorizedError extends IntegrationError {
  constructor(provider: string) {
    super(
      `${provider} is not connected. Authorize the provider before running this operation.`,
      "not_authorized",
      false,
    );
    this.name = "IntegrationNotAuthorizedError";
  }
}

export class IntegrationNotImplementedError extends IntegrationError {
  constructor(provider: string, operation: string) {
    super(
      `${provider}.${operation} is not implemented yet. This capability is declared but disabled until its documented API flow is verified.`,
      "not_implemented",
      false,
    );
    this.name = "IntegrationNotImplementedError";
  }
}

export type IntegrationConnectionState = "connected" | "not_connected" | "misconfigured";

export interface IntegrationAdapter {
  provider: ProviderKey;
  capabilities: ProviderCapabilities;
  /** Whether platform-level credentials exist. Per-developer authorization is checked separately. */
  getPlatformStatus(): IntegrationConnectionState;
  getRequiredEnv(): string[];
}
