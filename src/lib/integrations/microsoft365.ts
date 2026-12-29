/**
 * Microsoft 365 email notifications through Microsoft Graph (server only).
 *
 * Auth: OAuth 2.0 client credentials (app-only) against Microsoft Entra ID:
 *   POST https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token
 *   scope=https://graph.microsoft.com/.default
 * Send: POST https://graph.microsoft.com/v1.0/users/{sender}/sendMail
 *   Least-privileged permission: Mail.Send (application), scoped to the sender
 *   mailbox with Exchange Online RBAC for Applications (see docs/MICROSOFT_365_SETUP.md).
 *
 * Graph answers 202 Accepted when Exchange accepts the message for delivery.
 * That is NOT proof of delivery, so callers record "accepted", never "delivered".
 *
 * Never logs tokens, secrets, or message contents.
 */

export type Fetch = typeof fetch;

export type Microsoft365Config = {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  /** Mailbox the app sends as, e.g. info@greenvalorlending.com. */
  senderMailbox: string;
};

export type Microsoft365ConfigResult =
  | { status: "configured"; config: Microsoft365Config }
  | { status: "not_configured" }
  | { status: "invalid"; problems: string[] };

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const val = (v: string | undefined) => (v && v.trim() !== "" ? v.trim() : null);

/** Read and validate the Microsoft 365 settings. Names only, never values, appear in problems. */
export function readMicrosoft365Config(
  env: Record<string, string | undefined> = process.env,
): Microsoft365ConfigResult {
  const tenantId = val(env.MS365_TENANT_ID);
  const clientId = val(env.MS365_CLIENT_ID);
  const clientSecret = val(env.MS365_CLIENT_SECRET);
  const senderMailbox = val(env.MS365_SENDER_MAILBOX);
  if (!tenantId && !clientId && !clientSecret) return { status: "not_configured" };
  const problems: string[] = [];
  if (!tenantId) problems.push("MS365_TENANT_ID is missing");
  else if (!GUID.test(tenantId)) problems.push("MS365_TENANT_ID must be the directory (tenant) ID, a GUID");
  if (!clientId) problems.push("MS365_CLIENT_ID is missing");
  else if (!GUID.test(clientId)) problems.push("MS365_CLIENT_ID must be the application (client) ID, a GUID");
  if (!clientSecret) problems.push("MS365_CLIENT_SECRET is missing");
  if (!senderMailbox) problems.push("MS365_SENDER_MAILBOX is missing");
  else if (!EMAIL.test(senderMailbox)) problems.push("MS365_SENDER_MAILBOX must be an email address");
  if (problems.length > 0) return { status: "invalid", problems };
  return {
    status: "configured",
    config: {
      tenantId: tenantId!,
      clientId: clientId!,
      clientSecret: clientSecret!,
      senderMailbox: senderMailbox!,
    },
  };
}

/** A Graph or token failure with a safe, loggable code. */
export class Microsoft365Error extends Error {
  constructor(
    readonly code:
      | "auth_failed"
      | "forbidden"
      | "mailbox_not_found"
      | "throttled"
      | "service_unavailable"
      | "bad_request"
      | "timeout"
      | "network"
      | "unexpected",
    readonly status: number | null,
    /** True when retrying cannot create a duplicate (the request was rejected before acceptance). */
    readonly retryable: boolean,
  ) {
    super(`microsoft365 ${code}${status ? ` (${status})` : ""}`);
    this.name = "Microsoft365Error";
  }
}

const TOKEN_TIMEOUT_MS = 8000;
const SEND_TIMEOUT_MS = 10_000;
/** Longest Retry-After we will wait inside a request before giving up. */
const MAX_RETRY_WAIT_MS = 4000;
const MAX_ATTEMPTS = 3;

type CachedToken = { key: string; token: string; expiresAt: number };
let cachedToken: CachedToken | null = null;

/** Test hook: forget the cached access token. */
export function resetMicrosoft365TokenCache() {
  cachedToken = null;
}

function classify(status: number): Microsoft365Error {
  if (status === 401) return new Microsoft365Error("auth_failed", status, false);
  if (status === 403) return new Microsoft365Error("forbidden", status, false);
  if (status === 404) return new Microsoft365Error("mailbox_not_found", status, false);
  if (status === 429) return new Microsoft365Error("throttled", status, true);
  if (status === 503 || status === 502 || status === 504)
    return new Microsoft365Error("service_unavailable", status, true);
  if (status >= 400 && status < 500) return new Microsoft365Error("bad_request", status, false);
  return new Microsoft365Error("unexpected", status, false);
}

function asNetworkError(err: unknown): Microsoft365Error {
  const name = (err as { name?: string })?.name;
  if (name === "TimeoutError" || name === "AbortError") return new Microsoft365Error("timeout", null, false);
  return new Microsoft365Error("network", null, false);
}

/** Get an app-only access token, reusing a cached one until five minutes before expiry. */
export async function getAccessToken(
  c: Microsoft365Config,
  f: Fetch = fetch,
  now = Date.now(),
): Promise<string> {
  const key = `${c.tenantId}:${c.clientId}`;
  if (cachedToken && cachedToken.key === key && cachedToken.expiresAt - 5 * 60_000 > now)
    return cachedToken.token;
  let res: Response;
  try {
    res = await f(`https://login.microsoftonline.com/${encodeURIComponent(c.tenantId)}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: c.clientId,
        client_secret: c.clientSecret,
        scope: "https://graph.microsoft.com/.default",
        grant_type: "client_credentials",
      }),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    });
  } catch (err) {
    // A token request creates nothing, so a failed one is always safe to retry.
    const e = asNetworkError(err);
    throw new Microsoft365Error(e.code, null, true);
  }
  if (!res.ok) {
    // 400/401 from the token endpoint mean bad or revoked credentials (invalid_client and similar).
    if (res.status === 400 || res.status === 401)
      throw new Microsoft365Error("auth_failed", res.status, false);
    throw classify(res.status);
  }
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Microsoft365Error("auth_failed", res.status, false);
  cachedToken = { key, token: data.access_token, expiresAt: now + (data.expires_in ?? 3600) * 1000 };
  return data.access_token;
}

export type MailMessage = {
  to: string[];
  replyTo?: string | null;
  subject: string;
  text: string;
  html: string;
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function retryAfterMs(res: Response, attempt: number): number {
  const header = Number(res.headers.get("retry-after"));
  const ms = Number.isFinite(header) && header > 0 ? header * 1000 : 500 * 2 ** attempt;
  return Math.min(ms, MAX_RETRY_WAIT_MS);
}

/**
 * Send one message as the configured sender. Retries only answers that mean
 * the message was NOT accepted (429 and 502/503/504, honoring Retry-After), so
 * a retry cannot create a duplicate. A timeout after the request was sent is
 * ambiguous and is not retried.
 */
export async function sendMicrosoft365Mail(
  c: Microsoft365Config,
  m: MailMessage,
  f: Fetch = fetch,
  wait: (ms: number) => Promise<void> = sleep,
): Promise<{ status: "accepted" }> {
  const body = JSON.stringify({
    message: {
      subject: m.subject,
      body: { contentType: "HTML", content: m.html },
      toRecipients: m.to.map((address) => ({ emailAddress: { address } })),
      ...(m.replyTo ? { replyTo: [{ emailAddress: { address: m.replyTo } }] } : {}),
    },
    saveToSentItems: true,
  });
  let lastError: Microsoft365Error | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    let token: string;
    try {
      token = await getAccessToken(c, f);
    } catch (err) {
      lastError = err as Microsoft365Error;
      if (lastError.retryable && attempt < MAX_ATTEMPTS - 1) {
        await wait(500 * 2 ** attempt);
        continue;
      }
      throw lastError;
    }
    let res: Response;
    try {
      res = await f(
        `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(c.senderMailbox)}/sendMail`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body,
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        },
      );
    } catch (err) {
      throw asNetworkError(err);
    }
    if (res.status === 202) return { status: "accepted" };
    if (res.status === 401) resetMicrosoft365TokenCache();
    lastError = classify(res.status);
    if (!lastError.retryable || attempt === MAX_ATTEMPTS - 1) throw lastError;
    await wait(retryAfterMs(res, attempt));
  }
  throw lastError ?? new Microsoft365Error("unexpected", null, false);
}

/** Connection test without sending mail: can we get a token? */
export async function testMicrosoft365Auth(c: Microsoft365Config, f: Fetch = fetch) {
  resetMicrosoft365TokenCache();
  try {
    await getAccessToken(c, f);
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, code: (err as Microsoft365Error).code ?? "unexpected" };
  }
}
