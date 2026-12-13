import "server-only";

import {
  hmacSha256,
  randomToken,
  safeEqual,
  sha256Hex,
} from "@/lib/security/crypto";

const DEFAULT_TTL_DAYS = 7;

function getSigningSecret() {
  const secret = process.env.INVITATION_SIGNING_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "INVITATION_SIGNING_SECRET must be set to a random string of at least 32 characters.",
    );
  }
  return secret;
}

export type InvitationToken = {
  token: string;
  tokenHash: string;
  expiresAt: Date;
};

/**
 * Invitation tokens are random, HMAC-signed and stored only as a SHA-256 hash.
 * Format: base64url(sessionId).base64url(nonce).base64url(hmac)
 */
export function createInvitationToken(
  sessionId: string,
  ttlDays = DEFAULT_TTL_DAYS,
): InvitationToken {
  const secret = getSigningSecret();
  const nonce = randomToken(18);
  const payload = `${Buffer.from(sessionId).toString("base64url")}.${nonce}`;
  const signature = hmacSha256(secret, payload);
  const token = `${payload}.${signature}`;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  return { token, tokenHash: sha256Hex(token), expiresAt };
}

export function verifyInvitationToken(token: string) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [encodedSessionId, nonce, signature] = parts;
  if (!encodedSessionId || !nonce || !signature) return null;

  let secret: string;
  try {
    secret = getSigningSecret();
  } catch {
    return null;
  }

  const payload = `${encodedSessionId}.${nonce}`;
  const expected = hmacSha256(secret, payload);
  if (!safeEqual(signature, expected)) return null;

  const sessionId = Buffer.from(encodedSessionId, "base64url").toString("utf8");
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return null;

  return { sessionId, nonce };
}

export function hashInvitationToken(token: string) {
  return sha256Hex(token);
}
