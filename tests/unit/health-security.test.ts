import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/health/route";
import { resetMicrosoft365TokenCache } from "@/lib/integrations/microsoft365";

const TOKEN = "health-token-0123456789abcdef";
const SECRET = "client-secret-must-not-appear";
const MS365 = {
  MS365_TENANT_ID: "11111111-2222-3333-4444-555555555555",
  MS365_CLIENT_ID: "66666666-7777-8888-9999-000000000000",
  MS365_CLIENT_SECRET: SECRET,
  MS365_SENDER_MAILBOX: "info@greenvalorlending.com",
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetMicrosoft365TokenCache();
});

const get = (auth?: string, q = "") =>
  GET(
    new Request(`https://greenvalor.test/api/health${q}`, { headers: auth ? { authorization: auth } : {} }),
  );

describe("GET /api/health", () => {
  it("publicly reveals liveness only", async () => {
    vi.stubEnv("HEALTHCHECK_TOKEN", TOKEN);
    expect(await (await get()).json()).toEqual({ ok: true });
    expect(await (await get("Bearer wrong-token-0123456789abcdef")).json()).toEqual({ ok: true });
  });

  it("refuses a short or missing HEALTHCHECK_TOKEN", async () => {
    vi.stubEnv("HEALTHCHECK_TOKEN", "short");
    expect(await (await get("Bearer short")).json()).toEqual({ ok: true });
  });

  it("reports configuration by name for the token holder, never secret values", async () => {
    vi.stubEnv("HEALTHCHECK_TOKEN", TOKEN);
    for (const [k, v] of Object.entries(MS365)) vi.stubEnv(k, v);
    vi.stubEnv("NEXT_PUBLIC_ARIVE_APPLICATION_URL", "");
    const body = await (await get(`Bearer ${TOKEN}`)).json();
    expect(body.checks.microsoft365.status).toBe("ok");
    expect(body.checks.form_contact.status).toBe("ok");
    expect(body.checks.crm.status).toBe("not_configured");
    expect(body.checks.arive.status).toBe("not_configured");
    expect(JSON.stringify(body)).not.toContain(SECRET);
    expect(JSON.stringify(body)).not.toContain(TOKEN);
  });

  it("flags invalid Microsoft 365 settings and missing delivery as errors", async () => {
    vi.stubEnv("HEALTHCHECK_TOKEN", TOKEN);
    vi.stubEnv("MS365_TENANT_ID", "contoso");
    vi.stubEnv("MS365_CLIENT_ID", "");
    vi.stubEnv("MS365_CLIENT_SECRET", "x");
    for (const k of [
      "CONTACT_WEBHOOK_URL",
      "INQUIRY_WEBHOOK_URL",
      "RECRUITMENT_WEBHOOK_URL",
      "RESEND_API_KEY",
    ])
      vi.stubEnv(k, "");
    const body = await (await get(`Bearer ${TOKEN}`)).json();
    expect(body.ok).toBe(false);
    expect(body.checks.microsoft365.status).toBe("error");
    expect(body.checks.form_get_started.status).toBe("error");
  });

  it("live check requests a token and sends no email", async () => {
    vi.stubEnv("HEALTHCHECK_TOKEN", TOKEN);
    for (const [k, v] of Object.entries(MS365)) vi.stubEnv(k, v);
    const f = vi.fn<typeof fetch>(async () => Response.json({ access_token: "t", expires_in: 3600 }));
    vi.stubGlobal("fetch", f);
    const body = await (await get(`Bearer ${TOKEN}`, "?live=1")).json();
    expect(body.checks.microsoft365_live.status).toBe("ok");
    expect(f.mock.calls.every(([u]) => !String(u).includes("sendMail"))).toBe(true);
  });
});

describe("POST /api/health send-test-email", () => {
  it("requires the token and sends one marked test through Microsoft 365", async () => {
    vi.stubEnv("HEALTHCHECK_TOKEN", TOKEN);
    for (const [k, v] of Object.entries(MS365)) vi.stubEnv(k, v);
    const f = vi.fn<typeof fetch>(async (u) =>
      String(u).includes("login.")
        ? Response.json({ access_token: "t", expires_in: 3600 })
        : new Response(null, { status: 202 }),
    );
    vi.stubGlobal("fetch", f);
    const post = (auth?: string) =>
      POST(
        new Request("https://greenvalor.test/api/health", {
          method: "POST",
          headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) },
          body: JSON.stringify({ action: "send-test-email", form: "careers" }),
        }),
      );
    expect((await post()).status).toBe(401);
    const res = await post(`Bearer ${TOKEN}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      ok: true,
      channel: "microsoft365",
      result: "accepted_for_delivery",
    });
    const send = f.mock.calls.find(([u]) => String(u).includes("sendMail"))!;
    expect(JSON.parse(String(send[1]!.body)).message.subject).toMatch(/^\[TEST\] Website notification check/);
  });
});

describe("security headers", () => {
  it("sets HSTS, nosniff, frame protection, referrer and permissions policies", async () => {
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "");
    vi.stubEnv("LAUNCH_CHECK", "");
    const config = (await import("../../next.config")).default;
    expect(config.poweredByHeader).toBe(false);
    const rules = await config.headers!();
    const all = Object.fromEntries(
      rules.find((r) => r.source === "/:path*")!.headers.map((h) => [h.key, h.value]),
    );
    expect(all["Strict-Transport-Security"]).toMatch(/max-age=\d+/);
    expect(all["X-Content-Type-Options"]).toBe("nosniff");
    expect(all["X-Frame-Options"]).toBe("DENY");
    expect(all["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(all["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(all["Permissions-Policy"]).toContain("camera=()");
    const api = rules.find((r) => r.source === "/api/:path*")!.headers;
    expect(api).toContainEqual({ key: "Cache-Control", value: "no-store" });
  });
});
