import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getAccessToken,
  Microsoft365Error,
  readMicrosoft365Config,
  resetMicrosoft365TokenCache,
  sendMicrosoft365Mail,
  testMicrosoft365Auth,
  type Microsoft365Config,
} from "@/lib/integrations/microsoft365";

const TENANT = "11111111-2222-3333-4444-555555555555";
const CLIENT = "66666666-7777-8888-9999-000000000000";
const SECRET = "s3cr3t~value-that-must-never-leak";
const config: Microsoft365Config = {
  tenantId: TENANT,
  clientId: CLIENT,
  clientSecret: SECRET,
  senderMailbox: "info@greenvalorlending.com",
};
const message = {
  to: ["info@greenvalorlending.com"],
  replyTo: "pat@example.com",
  subject: "S",
  text: "T",
  html: "<p>T</p>",
};

const token = () => Response.json({ access_token: "tok-123", expires_in: 3600, token_type: "Bearer" });
const accepted = () => new Response(null, { status: 202 });
const noWait = async () => {};

const f = vi.fn<typeof fetch>();
beforeEach(() => {
  f.mockReset();
  resetMicrosoft365TokenCache();
});
afterEach(() => vi.restoreAllMocks());

describe("Microsoft 365 configuration", () => {
  it("is not configured when nothing is set, and validates every setting by name only", () => {
    expect(readMicrosoft365Config({}).status).toBe("not_configured");
    const bad = readMicrosoft365Config({
      MS365_TENANT_ID: "contoso",
      MS365_CLIENT_ID: CLIENT,
      MS365_CLIENT_SECRET: SECRET,
    });
    expect(bad.status).toBe("invalid");
    if (bad.status !== "invalid") throw new Error();
    expect(bad.problems).toEqual([
      "MS365_TENANT_ID must be the directory (tenant) ID, a GUID",
      "MS365_SENDER_MAILBOX is missing",
    ]);
    expect(JSON.stringify(bad)).not.toContain(SECRET);
    const ok = readMicrosoft365Config({
      MS365_TENANT_ID: TENANT,
      MS365_CLIENT_ID: CLIENT,
      MS365_CLIENT_SECRET: SECRET,
      MS365_SENDER_MAILBOX: "info@greenvalorlending.com",
    });
    expect(ok.status).toBe("configured");
  });
});

describe("Microsoft Graph sendMail", () => {
  it("authenticates with client credentials and sends as the sender mailbox", async () => {
    f.mockResolvedValueOnce(token()).mockResolvedValueOnce(accepted());
    await expect(sendMicrosoft365Mail(config, message, f, noWait)).resolves.toEqual({ status: "accepted" });
    const [tokenUrl, tokenInit] = f.mock.calls[0]!;
    expect(tokenUrl).toBe(`https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`);
    const form = new URLSearchParams(String(tokenInit!.body));
    expect(form.get("grant_type")).toBe("client_credentials");
    expect(form.get("scope")).toBe("https://graph.microsoft.com/.default");
    expect(form.get("client_id")).toBe(CLIENT);
    const [sendUrl, sendInit] = f.mock.calls[1]!;
    expect(sendUrl).toBe("https://graph.microsoft.com/v1.0/users/info%40greenvalorlending.com/sendMail");
    expect((sendInit!.headers as Record<string, string>).Authorization).toBe("Bearer tok-123");
    const body = JSON.parse(String(sendInit!.body));
    expect(body.message.toRecipients).toEqual([{ emailAddress: { address: "info@greenvalorlending.com" } }]);
    expect(body.message.replyTo).toEqual([{ emailAddress: { address: "pat@example.com" } }]);
    expect(body.message.body.contentType).toBe("HTML");
  });

  it("reuses the cached token until it nears expiry", async () => {
    f.mockResolvedValueOnce(token());
    await getAccessToken(config, f, 1_000_000);
    await getAccessToken(config, f, 1_000_000 + 50 * 60_000);
    expect(f).toHaveBeenCalledTimes(1);
    f.mockResolvedValueOnce(token());
    await getAccessToken(config, f, 1_000_000 + 56 * 60_000);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("reports rejected credentials as auth_failed without leaking the secret", async () => {
    f.mockResolvedValue(Response.json({ error: "invalid_client" }, { status: 401 }));
    const err = await sendMicrosoft365Mail(config, message, f, noWait).catch((e) => e);
    expect(err).toBeInstanceOf(Microsoft365Error);
    expect(err.code).toBe("auth_failed");
    expect(String(err.message)).not.toContain(SECRET);
    expect(f).toHaveBeenCalledTimes(1);
    expect(await testMicrosoft365Auth(config, f)).toEqual({ ok: false, code: "auth_failed" });
  });

  it("reports revoked or mailbox-restricted permissions (403) as forbidden, without retrying", async () => {
    f.mockResolvedValueOnce(token()).mockResolvedValueOnce(
      Response.json({ error: { code: "ErrorAccessDenied" } }, { status: 403 }),
    );
    const err = await sendMicrosoft365Mail(config, message, f, noWait).catch((e) => e);
    expect(err.code).toBe("forbidden");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("reports an unknown sender mailbox (404)", async () => {
    f.mockResolvedValueOnce(token()).mockResolvedValueOnce(new Response("", { status: 404 }));
    expect((await sendMicrosoft365Mail(config, message, f, noWait).catch((e) => e)).code).toBe(
      "mailbox_not_found",
    );
  });

  it("retries throttling (429) after Retry-After, then succeeds once", async () => {
    const waits: number[] = [];
    f.mockResolvedValueOnce(token())
      .mockResolvedValueOnce(new Response("", { status: 429, headers: { "Retry-After": "2" } }))
      .mockResolvedValueOnce(accepted());
    await expect(
      sendMicrosoft365Mail(config, message, f, async (ms) => void waits.push(ms)),
    ).resolves.toEqual({
      status: "accepted",
    });
    expect(waits).toEqual([2000]);
    expect(f.mock.calls.filter(([u]) => String(u).includes("sendMail"))).toHaveLength(2);
  });

  it("gives up after three throttled or unavailable answers", async () => {
    f.mockResolvedValueOnce(token())
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(new Response("", { status: 429 }));
    const err = await sendMicrosoft365Mail(config, message, f, noWait).catch((e) => e);
    expect(err.code).toBe("throttled");
  });

  it("never retries a timeout after the request was sent (it may have been accepted)", async () => {
    f.mockResolvedValueOnce(token()).mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    const err = await sendMicrosoft365Mail(config, message, f, noWait).catch((e) => e);
    expect(err.code).toBe("timeout");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("reports other API errors as bad_request", async () => {
    f.mockResolvedValueOnce(token()).mockResolvedValueOnce(new Response("", { status: 400 }));
    expect((await sendMicrosoft365Mail(config, message, f, noWait).catch((e) => e)).code).toBe("bad_request");
  });
});
