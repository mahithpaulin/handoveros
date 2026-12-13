const SECRET_KEY_PATTERN =
  /(token|secret|password|authorization|credential|api[_-]?key|code_verifier)/i;
const SECRET_VALUE_PATTERN =
  /(?:bearer\s+)[a-z0-9._~+/=-]{8,}|gh[pousr]_[A-Za-z0-9]{20,}|sbp_[A-Za-z0-9]{20,}/gi;

function redactString(value: string) {
  return value.replace(SECRET_VALUE_PATTERN, "[REDACTED]");
}

export function redactSecrets<T>(value: T, depth = 0): T {
  if (depth > 6) return "[REDACTED]" as T;

  if (typeof value === "string") return redactString(value) as T;

  if (Array.isArray(value)) {
    return value.map((entry) => redactSecrets(entry, depth + 1)) as T;
  }

  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SECRET_KEY_PATTERN.test(key)
        ? "[REDACTED]"
        : redactSecrets(entry, depth + 1);
    }
    return result as T;
  }

  return value;
}

export function safeErrorMessage(error: unknown) {
  if (error instanceof Error) return redactString(error.message);
  if (typeof error === "string") return redactString(error);
  return "Unknown error";
}
