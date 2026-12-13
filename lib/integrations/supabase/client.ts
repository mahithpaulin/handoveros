import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import {
  getProviderCredentials,
  type SupabaseManagementCredentials,
} from "@/lib/integrations/credentials";
import type { Json } from "@/types/database";

const SUPABASE_API = "https://api.supabase.com";

export class SupabaseApiError extends IntegrationError {
  status: number;

  constructor(message: string, status: number, retryable: boolean) {
    super(message, "supabase_api_error", retryable);
    this.name = "SupabaseApiError";
    this.status = status;
  }
}

export type SupabaseOrganization = {
  id: string;
  slug: string;
  name?: string;
};

export type SupabaseProject = {
  id: string;
  ref?: string;
  name: string;
  organization_slug: string;
  region?: string;
  status?: string;
};

export type SupabaseTransferPreview = {
  valid?: boolean;
  warnings?: unknown[];
  errors?: unknown[];
  info?: unknown[];
};

function errorMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object") {
    for (const key of ["message", "error", "error_description"]) {
      const value = (payload as Record<string, unknown>)[key];
      if (typeof value === "string" && value) return value;
    }
  }
  return fallback;
}

async function supabaseRequest<T>(
  path: string,
  input: {
    token: string;
    method?: "GET" | "POST";
    body?: unknown;
  },
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const response = await fetch(`${SUPABASE_API}${path}`, {
      method: input.method ?? "GET",
      headers: {
        authorization: `Bearer ${input.token}`,
        ...(input.body !== undefined
          ? { "content-type": "application/json" }
          : {}),
      },
      body: input.body !== undefined ? JSON.stringify(input.body) : undefined,
      cache: "no-store",
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      throw new SupabaseApiError(
        errorMessage(
          payload,
          `Supabase Management API request failed (HTTP ${response.status}).`,
        ),
        response.status,
        response.status === 429 || response.status >= 500,
      );
    }

    return payload as T;
  } catch (error) {
    if (error instanceof SupabaseApiError) throw error;
    throw new SupabaseApiError(
      "Could not reach the Supabase Management API. Check the connection and retry.",
      0,
      true,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function getSupabaseManagementToken(developerId: string) {
  const credentials = await getProviderCredentials<SupabaseManagementCredentials>(
    developerId,
    "supabase",
  );
  return credentials.access_token;
}

export async function listSupabaseOrganizations(token: string) {
  const payload = await supabaseRequest<
    SupabaseOrganization[] | { organizations?: SupabaseOrganization[] }
  >("/v1/organizations", { token });

  if (Array.isArray(payload)) return payload;
  return Array.isArray(payload?.organizations) ? payload.organizations : [];
}

export async function getSupabaseProject(token: string, ref: string) {
  return supabaseRequest<SupabaseProject>(
    `/v1/projects/${encodeURIComponent(ref)}`,
    { token },
  );
}

function transferBody(targetOrganizationSlug: string) {
  return {
    data: {
      type: "project_transfer_input",
      attributes: {
        target_organization_slug: targetOrganizationSlug,
      },
    },
  };
}

export async function previewSupabaseTransfer(input: {
  token: string;
  projectRef: string;
  targetOrganizationSlug: string;
}) {
  const payload = await supabaseRequest<{
    data?: { attributes?: SupabaseTransferPreview };
  }>(`/v2/projects/${encodeURIComponent(input.projectRef)}/transfers/previews`, {
    token: input.token,
    method: "POST",
    body: transferBody(input.targetOrganizationSlug),
  });
  return payload.data?.attributes ?? {};
}

export async function transferSupabaseProject(input: {
  token: string;
  projectRef: string;
  targetOrganizationSlug: string;
}) {
  return supabaseRequest<Json>(
    `/v2/projects/${encodeURIComponent(input.projectRef)}/transfers`,
    {
      token: input.token,
      method: "POST",
      body: transferBody(input.targetOrganizationSlug),
    },
  );
}

export function summarizeSupabaseMessages(values: unknown[] | undefined) {
  return (values ?? [])
    .map((value) => {
      if (typeof value === "string") return value;
      if (value && typeof value === "object") {
        const record = value as Record<string, unknown>;
        for (const key of ["message", "detail", "description", "error"]) {
          if (typeof record[key] === "string") return record[key] as string;
        }
      }
      return null;
    })
    .filter((value): value is string => Boolean(value))
    .slice(0, 5);
}
