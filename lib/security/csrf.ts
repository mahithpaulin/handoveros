import "server-only";

export class CsrfError extends Error {
  constructor(message = "Request origin could not be verified.") {
    super(message);
    this.name = "CsrfError";
  }
}

export function assertSameOrigin(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new CsrfError();
  }

  const origin = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  if (!origin) return;
  if (!host) throw new CsrfError();

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new CsrfError();
  }

  if (originHost !== host) {
    throw new CsrfError();
  }
}
