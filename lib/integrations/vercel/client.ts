import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import {
  getProviderCredentials,
  updateStoredCredentials,
  type VercelCredentials,
} from "@/lib/integrations/credentials";
import { refreshVercelCredentials } from "@/lib/integrations/vercel/oauth";
import type { Json } from "@/types/database";

const VERCEL_API = "https://api.vercel.com";

export class VercelApiError extends IntegrationError {
  status: number;

  constructor(message: string, status: number, retryable: boolean) {
    super(message, "vercel_api_error", retryable);
    this.name = "VercelApiError";
    this.status = status;
  }
}

export type VercelUser = {
  id: string;
  username: string;
  email?: string | null;
  name?: string | null;
};

export type VercelTeam = {
  id: string;
  slug: string;
  name?: string;
};

export type VercelProject = {
  id: string;
  name: string;
  accountId?: string;
};

function errorMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object") {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === "string") return error;
    if (error && typeof error === "object") {
      const message = (error as { message?: unknown }).message;
      if (typeof message === "string") return message;
    }
    const message = (payload as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

async function vercelRequest<T>(
  path: string,
  input: {
    token: string;
    method?: "GET" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    teamId?: string | null;
  },
): Promise<T> {
  const url = new URL(path, VERCEL_API);
  if (input.teamId) url.searchParams.set("teamId", input.teamId);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    const response = await fetch(url, {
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
      const retryable = response.status === 429 || response.status >= 500;
      throw new VercelApiError(
        errorMessage(payload, `Vercel request failed (HTTP ${response.status}).`),
        response.status,
        retryable,
      );
    }

    return payload as T;
  } catch (error) {
    if (error instanceof VercelApiError) throw error;
    throw new VercelApiError(
      "Could not reach the Vercel API. Check the connection and retry.",
      0,
      true,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function getVercelAccessToken(developerId: string) {
  const credentials = await getProviderCredentials<VercelCredentials>(
    developerId,
    "vercel",
  );

  if (credentials.expires_at && credentials.expires_at <= Date.now() + 60_000) {
    const refreshed = await refreshVercelCredentials(credentials);
    await updateStoredCredentials(
      developerId,
      "vercel",
      refreshed as unknown as Json,
    );
    return refreshed.access_token;
  }

  return credentials.access_token;
}

export async function fetchVercelUser(accessToken: string) {
  const payload = await vercelRequest<{ user: VercelUser }>("/v2/user", {
    token: accessToken,
  });
  return payload.user;
}

export async function listVercelTeams(accessToken: string) {
  const payload = await vercelRequest<{ teams?: VercelTeam[] }>("/v2/teams", {
    token: accessToken,
  });
  return payload.teams ?? [];
}

export async function listVercelProjects(
  accessToken: string,
  teamId?: string | null,
) {
  const payload = await vercelRequest<VercelProject[] | { projects?: VercelProject[] }>(
    "/v10/projects?limit=100",
    { token: accessToken, teamId },
  );
  return Array.isArray(payload) ? payload : (payload.projects ?? []);
}

export async function hasVercelProjectAccess(
  accessToken: string,
  teams?: VercelTeam[],
) {
  const resolvedTeams =
    teams ?? (await listVercelTeams(accessToken).catch(() => []));
  const attempts = [
    listVercelProjects(accessToken),
    ...resolvedTeams
      .slice(0, 10)
      .map((team) => listVercelProjects(accessToken, team.id)),
  ];
  const results = await Promise.allSettled(attempts);
  return !results.every(
    (result) =>
      result.status === "rejected" &&
      result.reason instanceof VercelApiError &&
      [401, 403].includes(result.reason.status),
  );
}

export async function getVercelProject(
  accessToken: string,
  idOrName: string,
  teamId?: string | null,
) {
  return vercelRequest<VercelProject>(
    `/v9/projects/${encodeURIComponent(idOrName)}`,
    { token: accessToken, teamId },
  );
}

export function isVercelAccessLost(error: unknown) {
  return (
    error instanceof VercelApiError &&
    [401, 403, 404].includes(error.status)
  );
}

export async function resolveVercelProject(input: {
  accessToken: string;
  projectRef: string;
  teamId?: string | null;
}) {
  if (input.teamId) {
    try {
      const project = await getVercelProject(
        input.accessToken,
        input.projectRef,
        input.teamId,
      );
      return { project, teamId: input.teamId };
    } catch (error) {
      if (!isVercelAccessLost(error)) throw error;
    }
  }

  try {
    const project = await getVercelProject(
      input.accessToken,
      input.projectRef,
    );
    return { project, teamId: null };
  } catch (error) {
    if (!isVercelAccessLost(error)) throw error;
  }

  const teams = await listVercelTeams(input.accessToken);
  for (const team of teams) {
    try {
      const project = await getVercelProject(
        input.accessToken,
        input.projectRef,
        team.id,
      );
      return { project, teamId: team.id };
    } catch (error) {
      if (!isVercelAccessLost(error)) throw error;
    }
  }

  throw new IntegrationError(
    `Vercel project "${input.projectRef}" was not found in the connected account or its teams.`,
    "vercel_project_not_found",
    false,
  );
}

export async function createVercelTransferRequest(input: {
  accessToken: string;
  projectRef: string;
  teamId?: string | null;
}) {
  return vercelRequest<{ code: string }>(
    `/projects/${encodeURIComponent(input.projectRef)}/transfer-request`,
    {
      token: input.accessToken,
      method: "POST",
      teamId: input.teamId,
      body: {},
    },
  );
}

export function vercelClaimUrl(code: string, returnUrl?: string) {
  const url = new URL("https://vercel.com/claim-deployment");
  url.searchParams.set("code", code);
  if (returnUrl) url.searchParams.set("returnUrl", returnUrl);
  return url.toString();
}
