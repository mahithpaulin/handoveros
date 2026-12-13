import "server-only";

import { IntegrationError } from "@/lib/integrations/base";
import {
  getProviderCredentials,
  type GithubCredentials,
} from "@/lib/integrations/credentials";
import type { Json } from "@/types/database";

const GITHUB_API = "https://api.github.com";

export class GithubApiError extends IntegrationError {
  status: number;

  constructor(message: string, status: number, retryable: boolean) {
    super(message, "github_api_error", retryable);
    this.name = "GithubApiError";
    this.status = status;
  }
}

export type GithubRepository = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  archived: boolean;
  default_branch: string;
  owner: { login: string; type?: string };
  permissions?: { admin?: boolean; maintain?: boolean; push?: boolean };
};

function githubHeaders(token: string) {
  return {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${token}`,
    "x-github-api-version": "2022-11-28",
    "user-agent": "HandoverOS/0.1",
  };
}

function parseNextLink(header: string | null) {
  if (!header) return null;
  const match = header.match(/<([^>]+)>;\s*rel="next"/);
  return match?.[1] ?? null;
}

async function githubRequest<T>(
  path: string,
  input: {
    token: string;
    method?: "GET" | "POST" | "DELETE";
    body?: unknown;
    allowNotFound?: boolean;
  },
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    const response = await fetch(
      path.startsWith("http") ? path : `${GITHUB_API}${path}`,
      {
        method: input.method ?? "GET",
        headers: {
          ...githubHeaders(input.token),
          ...(input.body !== undefined
            ? { "content-type": "application/json" }
            : {}),
        },
        body: input.body !== undefined ? JSON.stringify(input.body) : undefined,
        cache: "no-store",
        signal: controller.signal,
      },
    );

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      if (input.allowNotFound && response.status === 404) {
        return payload as T;
      }
      const message =
        payload && typeof payload === "object" && "message" in payload
          ? String((payload as { message: unknown }).message)
          : `GitHub request failed (HTTP ${response.status}).`;
      const rateLimited =
        response.status === 429 ||
        (response.status === 403 &&
          response.headers.get("x-ratelimit-remaining") === "0");
      throw new GithubApiError(
        message,
        response.status,
        rateLimited || response.status >= 500,
      );
    }

    return payload as T;
  } catch (error) {
    if (error instanceof GithubApiError) throw error;
    throw new GithubApiError(
      "Could not reach the GitHub API. Check the connection and retry.",
      0,
      true,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function getGithubAccessToken(developerId: string) {
  const credentials = await getProviderCredentials<GithubCredentials>(
    developerId,
    "github",
  );

  if (credentials.expires_at && credentials.expires_at <= Date.now()) {
    throw new IntegrationError(
      "GitHub authorization expired. Reconnect GitHub to continue.",
      "reauth_required",
      false,
    );
  }

  return credentials.access_token;
}

export async function getGithubRepository(
  token: string,
  fullName: string,
) {
  const [owner, repo] = fullName.split("/");
  if (!owner || !repo) {
    throw new IntegrationError(
      "The repository must be in owner/repo format.",
      "github_repo_invalid",
      false,
    );
  }

  return githubRequest<GithubRepository>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    { token },
  );
}

export async function getGithubRepositoryOrNull(
  token: string,
  fullName: string,
) {
  const [owner, repo] = fullName.split("/");
  if (!owner || !repo) return null;
  const result = await githubRequest<GithubRepository | { message?: string }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    { token, allowNotFound: true },
  );
  return result && "id" in result ? result : null;
}

export async function listGithubRepositories(token: string) {
  const repositories: GithubRepository[] = [];
  let next: string | null =
    `${GITHUB_API}/user/repos?per_page=100&affiliation=owner,collaborator,organization_member`;

  while (next && repositories.length < 300) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(next, {
        headers: githubHeaders(token),
        cache: "no-store",
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new GithubApiError(
          "Could not list GitHub repositories.",
          response.status,
          response.status >= 500,
        );
      }
      repositories.push(...((payload ?? []) as GithubRepository[]));
      next = parseNextLink(response.headers.get("link"));
    } finally {
      clearTimeout(timeout);
    }
  }

  return repositories;
}

export async function getGithubAccountType(token: string, login: string) {
  const result = await githubRequest<{ login?: string; type?: string } | null>(
    `/users/${encodeURIComponent(login)}`,
    { token, allowNotFound: true },
  );
  if (!result || !result.login) return null;
  return { login: result.login, type: result.type ?? "User" };
}

export async function requestGithubTransfer(input: {
  token: string;
  repository: string;
  newOwner: string;
}) {
  const [owner, repo] = input.repository.split("/");
  if (!owner || !repo) {
    throw new IntegrationError(
      "The repository must be in owner/repo format.",
      "github_repo_invalid",
      false,
    );
  }

  return githubRequest<{ message?: string }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/transfer`,
    {
      token: input.token,
      method: "POST",
      body: { new_owner: input.newOwner },
    },
  );
}

export async function downloadGithubArchive(input: {
  token: string;
  repository: string;
  maxBytes?: number;
}) {
  const [owner, repo] = input.repository.split("/");
  if (!owner || !repo) {
    throw new IntegrationError(
      "The repository must be in owner/repo format.",
      "github_repo_invalid",
      false,
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55_000);

  try {
    const response = await fetch(
      `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zipball`,
      {
        headers: githubHeaders(input.token),
        redirect: "follow",
        cache: "no-store",
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      throw new GithubApiError(
        `GitHub archive download failed (HTTP ${response.status}).`,
        response.status,
        response.status === 429 || response.status >= 500,
      );
    }

    const maxBytes = input.maxBytes ?? 50 * 1024 * 1024;
    const contentLength = Number(response.headers.get("content-length") ?? 0);
    if (contentLength > maxBytes) {
      throw new IntegrationError(
        "The repository archive is larger than the 50 MB automation limit. Download it manually from GitHub.",
        "github_archive_too_large",
        false,
      );
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) {
      throw new IntegrationError(
        "The repository archive is larger than the 50 MB automation limit. Download it manually from GitHub.",
        "github_archive_too_large",
        false,
      );
    }

    return { buffer, bytes: buffer.byteLength };
  } finally {
    clearTimeout(timeout);
  }
}

export async function getGithubCredentials(
  developerId: string,
): Promise<GithubCredentials> {
  return getProviderCredentials<GithubCredentials>(developerId, "github");
}

export function githubMetadataJson(value: Record<string, unknown>) {
  return value as Json;
}
