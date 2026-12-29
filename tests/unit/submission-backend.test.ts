import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as contactPost } from "@/app/api/contact/route";
import { POST as inquiryPost } from "@/app/api/inquiry/route";
import { POST as recruitmentPost } from "@/app/api/recruitment/route";
import { contactRateLimit } from "@/lib/contact/rate-limit";
import { inquiryRateLimit } from "@/lib/inquiry/guards";
import { resetMicrosoft365TokenCache } from "@/lib/integrations/microsoft365";
import { resetRateLimit } from "@/lib/recruitment/rate-limit";
import { processSubmission } from "@/lib/submissions/process";
import { newSubmissionReference, REFERENCE_PATTERN } from "@/lib/submissions/reference";
import {
  createMemoryStore,
  createRedisStore,
  setSubmissionStore,
  type SubmissionStore,
} from "@/lib/submissions/store";
import { validContact } from "./fixtures/contact";
import { validInquiryBody } from "./fixtures/inquiry";
import { validInquiry as validRecruitment } from "./fixtures/recruitment";

const SECRET = "client-secret-never-logged";
const MS365 = {
  MS365_TENANT_ID: "11111111-2222-3333-4444-555555555555",
  MS365_CLIENT_ID: "66666666-7777-8888-9999-000000000000",
  MS365_CLIENT_SECRET: SECRET,
  MS365_SENDER_MAILBOX: "info@greenvalorlending.com",
};
const CLEAR = [
  "CONTACT_WEBHOOK_URL",
  "INQUIRY_WEBHOOK_URL",
  "RECRUITMENT_WEBHOOK_URL",
  "RESEND_API_KEY",
  "CONTACT_EMAIL_TO",
  "CONTACT_MORTGAGE_EMAIL_TO",
  "INQUIRY_EMAIL_TO",
  "RECRUITMENT_EMAIL_TO",
  "NEXT_PUBLIC_RECRUITING_EMAIL",
  "TURNSTILE_SECRET_KEY",
  "OPS_ALERT_WEBHOOK_URL",
  "SUBMISSION_STORE_REST_URL",
  "SUBMISSION_STORE_REST_TOKEN",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
];

const fetchMock = vi.fn<typeof fetch>();
let ip = 0;
const errors: string[] = [];
const infos: string[] = [];

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  for (const k of CLEAR) vi.stubEnv(k, "");
  for (const [k, v] of Object.entries(MS365)) vi.stubEnv(k, v);
  resetMicrosoft365TokenCache();
  setSubmissionStore(null);
  contactRateLimit.reset();
  inquiryRateLimit.reset();
  resetRateLimit();
  errors.length = 0;
  infos.length = 0;
  vi.spyOn(console, "error").mockImplementation((...a) => void errors.push(a.join(" ")));
  vi.spyOn(console, "info").mockImplementation((...a) => void infos.push(a.join(" ")));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function req(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`https://greenvalor.test${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "greenvalor.test",
      "x-forwarded-for": `203.0.113.${++ip % 250}`,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

/** Graph mock: token, then the given sendMail answers. */
function graph(...sendStatuses: number[]) {
  fetchMock.mockImplementation(async (url) => {
    const u = String(url);
    if (u.includes("login.microsoftonline.com"))
      return Response.json({ access_token: "tok", expires_in: 3600 });
    if (u.includes("graph.microsoft.com")) return new Response(null, { status: sendStatuses.shift() ?? 202 });
    return new Response("ok");
  });
}
const sends = () => fetchMock.mock.calls.filter(([u]) => String(u).includes("/sendMail"));
const sentMessage = (i = 0) => JSON.parse(String(sends()[i]![1]!.body)).message;

describe("submission references", () => {
  it("are random, readable and carry no personal data", () => {
    const a = newSubmissionReference(new Date("2026-12-29T12:00:00Z"));
    expect(a).toMatch(REFERENCE_PATTERN);
    expect(a.startsWith("GVL-20261229-")).toBe(true);
    expect(newSubmissionReference()).not.toBe(newSubmissionReference());
  });
});

describe("Microsoft 365 notifications from the forms", () => {
  it("Get Started: sends the borrower summary to info@ with reference, SMS consent and reply-to", async () => {
    graph();
    const res = await inquiryPost(req("/api/inquiry", { ...validInquiryBody, smsConsent: true }));
    expect(res.status).toBe(200);
    const { reference } = await res.json();
    expect(reference).toMatch(REFERENCE_PATTERN);
    expect(sends()).toHaveLength(1);
    const m = sentMessage();
    expect(m.toRecipients[0].emailAddress.address).toBe("info@greenvalorlending.com");
    expect(m.replyTo[0].emailAddress.address).toBe(validInquiryBody.email);
    expect(m.subject).toBe(`[Mortgage inquiry] Purchase a Home: ${validInquiryBody.fullName} (${reference})`);
    for (const label of [
      "Submission reference",
      "Inquiry timestamp",
      "Applicant name",
      "Contact email",
      "Contact phone",
      "General mortgage interest",
      "Purchase or refinance",
      "SMS consent",
    ])
      expect(m.body.content).toContain(label);
    expect(m.body.content).toContain("Yes, opted in");
    expect(m.body.content).toContain(reference);
  });

  it("Contact: sends name, email, phone, inquiry type, message and reference", async () => {
    graph();
    const res = await contactPost(req("/api/contact", { ...validContact, reason: "general" }));
    const { reference } = await res.json();
    const m = sentMessage();
    expect(m.subject).toMatch(/^\[Website contact\] General Question from /);
    expect(m.body.content).toContain("Inquiry type");
    expect(m.body.content).toContain(reference);
  });

  it("Careers: a clearly labeled recruitment notification, never a borrower lead", async () => {
    graph();
    const res = await recruitmentPost(req("/api/recruitment", validRecruitment));
    expect(res.status).toBe(200);
    const m = sentMessage();
    expect(m.subject).toMatch(/^\[Recruitment\] /);
    expect(m.body.content).toContain("NOT a mortgage borrower lead");
    expect(m.body.content).toContain("Applicant message");
    expect(m.body.content).not.toContain("Mortgage inquiry");
  });

  it("routes each form to its own mailbox when dedicated inboxes are configured", async () => {
    vi.stubEnv("INQUIRY_EMAIL_TO", "mortgage@greenvalorlending.com");
    vi.stubEnv("RECRUITMENT_EMAIL_TO", "careers@greenvalorlending.com");
    graph();
    await inquiryPost(req("/api/inquiry", validInquiryBody));
    await recruitmentPost(req("/api/recruitment", validRecruitment));
    await contactPost(req("/api/contact", validContact));
    expect([0, 1, 2].map((i) => sentMessage(i).toRecipients[0].emailAddress.address)).toEqual([
      "mortgage@greenvalorlending.com",
      "careers@greenvalorlending.com",
      "info@greenvalorlending.com",
    ]);
  });

  it("never reports success when Microsoft 365 rejects the message, and alerts without personal data", async () => {
    vi.stubEnv("OPS_ALERT_WEBHOOK_URL", "https://alerts.test/hook");
    graph(403);
    const res = await contactPost(req("/api/contact", validContact));
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, error: "delivery_failed" });
    expect(body.reference).toMatch(REFERENCE_PATTERN);
    const alert = fetchMock.mock.calls.find(([u]) => String(u) === "https://alerts.test/hook");
    expect(alert).toBeTruthy();
    const alertBody = String(alert![1]!.body);
    expect(alertBody).toContain("microsoft365:forbidden");
    expect(alertBody).not.toContain(validContact.email);
    const logs = errors.join("\n");
    expect(logs).toContain("submission.delivery_failed");
    expect(logs).not.toContain(validContact.email);
    expect(logs).not.toContain(validContact.phone);
    expect(logs).not.toContain(SECRET);
    expect(logs).not.toContain("tok");
  });

  it("returns 502 on rejected credentials (token endpoint 401)", async () => {
    fetchMock.mockImplementation(async () => Response.json({ error: "invalid_client" }, { status: 401 }));
    const res = await inquiryPost(req("/api/inquiry", validInquiryBody));
    expect(res.status).toBe(502);
    expect(errors.join("\n")).toContain("microsoft365:auth_failed");
    expect(errors.join("\n")).not.toContain(SECRET);
  });

  it("returns 503 (unavailable) instead of success when no channel is configured", async () => {
    for (const k of Object.keys(MS365)) vi.stubEnv(k, "");
    const res = await contactPost(req("/api/contact", validContact));
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 503 when the Microsoft 365 settings are invalid", async () => {
    vi.stubEnv("MS365_TENANT_ID", "not-a-guid");
    expect((await contactPost(req("/api/contact", validContact))).status).toBe(503);
  });
});

describe("idempotency and duplicates", () => {
  it("a resend with the same Idempotency-Key returns the same reference and notifies once", async () => {
    graph();
    const key = "6f1c1a8e-3b0a-4e8c-9d55-0d7f2b9e1a11";
    const a = await (await contactPost(req("/api/contact", validContact, { "Idempotency-Key": key }))).json();
    const b = await (
      await contactPost(
        req(
          "/api/contact",
          { ...validContact, message: `${validContact.message} (edited)` },
          { "Idempotency-Key": key },
        ),
      )
    ).json();
    expect(b).toEqual({ ok: true, reference: a.reference, duplicate: true });
    expect(sends()).toHaveLength(1);
  });

  it("a failed delivery is not remembered, so the visitor's retry is delivered", async () => {
    graph(500, 202);
    const key = "0d3e5f1a-9b7c-4d2e-8f6a-1b2c3d4e5f60";
    expect(
      (await recruitmentPost(req("/api/recruitment", validRecruitment, { "Idempotency-Key": key }))).status,
    ).toBe(502);
    expect(
      (await recruitmentPost(req("/api/recruitment", validRecruitment, { "Idempotency-Key": key }))).status,
    ).toBe(200);
    expect(sends()).toHaveLength(2);
  });

  it("ignores malformed idempotency keys", async () => {
    graph();
    await contactPost(req("/api/contact", validContact, { "Idempotency-Key": "x" }));
    expect(sends()).toHaveLength(1);
  });
});

describe("status tracking", () => {
  it("records a privacy-safe status with CRM sync not configured", async () => {
    const store = createMemoryStore();
    const result = await processSubmission(
      {
        category: "general_inquiry",
        sourcePage: "/contact",
        idempotencyKey: null,
        fingerprint: "fp1",
        smsConsent: false,
        channels: () => [{ name: "microsoft365", kind: "email", run: async () => {} }],
        crmLead: (reference, at) => ({
          reference,
          category: "general_inquiry",
          sourcePage: "/contact",
          createdAt: at.toISOString(),
          contact: { fullName: "Pat", email: "pat@example.com", phone: "5615550100" },
          interest: null,
          smsConsent: { granted: false, consentVersion: null },
        }),
      },
      store,
    );
    expect(result.ok).toBe(true);
    const status = await store.getStatus(result.reference);
    expect(status).toMatchObject({
      reference: result.reference,
      category: "general_inquiry",
      sourcePage: "/contact",
      acceptance: "accepted",
      emailNotification: "accepted",
      webhook: "not_configured",
      crmSync: "not_configured",
      smsConsent: false,
      errors: [],
    });
    expect(JSON.stringify(status)).not.toContain("pat@example.com");
  });

  it("keeps accepting submissions when the store is down", async () => {
    const broken: SubmissionStore = {
      kind: "redis",
      getReference: async () => {
        throw new Error("down");
      },
      rememberReference: async () => {
        throw new Error("down");
      },
      saveStatus: async () => {
        throw new Error("down");
      },
      getStatus: async () => null,
    };
    setSubmissionStore(broken);
    graph();
    expect((await contactPost(req("/api/contact", validContact))).status).toBe(200);
    expect(errors.join("\n")).toContain("submission.store_error");
  });

  it("talks to Upstash Redis REST with SET ... EX and stores no personal data", async () => {
    const f = vi.fn<typeof fetch>(async () => Response.json({ result: "OK" }));
    const store = createRedisStore({ url: "https://redis.test", token: "rtok" }, f);
    await store.rememberReference("idem:x", "GVL-20261229-ABCDEFGH", 60);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("https://redis.test");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer rtok");
    expect(JSON.parse(String(init!.body))).toEqual([
      "SET",
      "gvl:ref:idem:x",
      "GVL-20261229-ABCDEFGH",
      "EX",
      60,
    ]);
  });
});
