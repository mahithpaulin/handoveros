import "server-only";

export function domainChallengeName(domain: string) {
  return `_handoveros.${domain}`;
}

export function domainChallengeValue(sessionId: string) {
  return `handoveros-verification=${sessionId}`;
}

function normalizeTxt(value: string) {
  return value.replaceAll('"', "").replace(/\s+/g, "");
}

export async function lookupTxtRecords(name: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`,
      {
        headers: { accept: "application/dns-json" },
        cache: "no-store",
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      throw new Error(`DNS lookup failed with HTTP ${response.status}.`);
    }

    const payload = (await response.json().catch(() => null)) as {
      Status?: number;
      Answer?: Array<{ type?: number; data?: string }>;
    } | null;

    const answers = payload?.Answer ?? [];
    return answers
      .filter((answer) => answer.type === 16 && typeof answer.data === "string")
      .map((answer) => answer.data as string);
  } finally {
    clearTimeout(timeout);
  }
}

export async function hasDomainChallenge(input: {
  domain: string;
  sessionId: string;
}) {
  const values = await lookupTxtRecords(domainChallengeName(input.domain));
  const expected = domainChallengeValue(input.sessionId);
  return {
    found: values.some((value) => normalizeTxt(value).includes(expected)),
    values,
  };
}
