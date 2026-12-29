/**
 * Configuration and connection checks for the backend (server only).
 * Reports setting NAMES and states, never values, tokens or secrets.
 */
import { timingSafeEqual } from "node:crypto";

import { applicationPortal } from "@/config/application-portal";
import { isAriveHost, isSafePortalUrl } from "@/lib/application-portal";
import { licenseVerified } from "@/lib/compliance";
import { readContactConfig } from "@/lib/contact/deliver";
import { readInquiryConfig } from "@/lib/inquiry/deliver";
import { readDeliveryConfig } from "@/lib/recruitment/deliver";
import { crmEnabled, getCrmAdapter } from "@/lib/submissions/crm";
import { readStoreConfig } from "@/lib/submissions/store";
import { readMicrosoft365Config, testMicrosoft365Auth, type Fetch } from "./microsoft365";

export type Check = { status: "ok" | "not_configured" | "warning" | "error"; detail: string };

/** Constant-time check of the HEALTHCHECK_TOKEN bearer token. No token configured means no access. */
export function authorized(request: Request, env: NodeJS.ProcessEnv = process.env): boolean {
  const expected = env.HEALTHCHECK_TOKEN?.trim();
  if (!expected || expected.length < 24) return false;
  const given =
    request.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim() ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const channelSummary = (webhook: string | null, email: boolean) =>
  [email ? "email" : null, webhook ? "webhook" : null].filter(Boolean).join(" + ") || "none";

/** Static configuration report: what is set, what is missing, what is wrong. */
export function configurationReport(env: NodeJS.ProcessEnv = process.env) {
  const checks: Record<string, Check> = {};

  const ms = readMicrosoft365Config(env);
  checks.microsoft365 =
    ms.status === "configured"
      ? { status: "ok", detail: `Configured; sends as the configured sender mailbox.` }
      : ms.status === "not_configured"
        ? {
            status: "not_configured",
            detail:
              "MS365_TENANT_ID, MS365_CLIENT_ID, MS365_CLIENT_SECRET and MS365_SENDER_MAILBOX are not set.",
          }
        : { status: "error", detail: ms.problems.join("; ") };

  const resend = Boolean(env.RESEND_API_KEY?.trim());
  if (resend && ms.status === "configured")
    checks.resend = {
      status: "warning",
      detail: "RESEND_API_KEY is set but Microsoft 365 is used; Resend is ignored.",
    };

  const contact = readContactConfig(env);
  const inquiry = readInquiryConfig(env);
  const careers = readDeliveryConfig(env);
  const emailReady = (to: string | null, from: string | null) =>
    Boolean(to) && (ms.status === "configured" || Boolean(resend && from));
  const forms: [string, boolean, string | null][] = [
    ["form_get_started", emailReady(inquiry.emailTo, inquiry.emailFrom), inquiry.webhookUrl],
    ["form_contact", emailReady(contact.generalTo, contact.emailFrom), contact.webhookUrl],
    ["form_careers", emailReady(careers.emailTo, careers.emailFrom), careers.webhookUrl],
  ];
  for (const [name, email, webhook] of forms)
    checks[name] =
      email || webhook
        ? { status: "ok", detail: `Delivery: ${channelSummary(webhook, email)}.` }
        : {
            status: "error",
            detail: "No delivery channel: the form returns 503 (unavailable) until one is configured.",
          };

  const store = readStoreConfig(env);
  checks.submission_store = store
    ? { status: "ok", detail: "Durable store (Redis REST) configured for status tracking and idempotency." }
    : {
        status: "warning",
        detail:
          "In-memory only: duplicate protection and status records are per server instance and reset on restart.",
      };

  checks.crm = crmEnabled(env)
    ? getCrmAdapter()
      ? { status: "ok", detail: "CRM adapter active." }
      : {
          status: "warning",
          detail: "CRM_ENABLED=true but no CRM adapter exists yet; CRM sync status stays not_configured.",
        }
    : { status: "not_configured", detail: "No CRM selected (CRM sync status: not configured)." };

  const url = applicationPortal.url;
  checks.arive = !applicationPortal.enabled
    ? { status: "not_configured", detail: "Disabled by NEXT_PUBLIC_ARIVE_PORTAL_ENABLED=false." }
    : !url
      ? {
          status: "not_configured",
          detail: "NEXT_PUBLIC_ARIVE_APPLICATION_URL is not set; application links are hidden.",
        }
      : !isSafePortalUrl(url)
        ? {
            status: "error",
            detail: "NEXT_PUBLIC_ARIVE_APPLICATION_URL must be an https URL; links are hidden.",
          }
        : !licenseVerified
          ? { status: "warning", detail: "URL set, but links stay hidden until licensing is verified." }
          : isAriveHost(url)
            ? { status: "ok", detail: "Application links are shown." }
            : {
                status: "warning",
                detail:
                  "Application links are shown, but the URL is not on an arive.com domain. Confirm it is the official portal link.",
              };

  const turnstileSecret = Boolean(env.TURNSTILE_SECRET_KEY?.trim());
  const turnstileSite = Boolean(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());
  checks.turnstile =
    turnstileSecret && turnstileSite
      ? { status: "ok", detail: "Cloudflare Turnstile enabled." }
      : turnstileSecret || turnstileSite
        ? {
            status: "error",
            detail: "Set both NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY, or neither.",
          }
        : {
            status: "not_configured",
            detail: "Not enabled; honeypot, fill-time check and rate limits still apply.",
          };

  checks.alerts = env.OPS_ALERT_WEBHOOK_URL?.trim()
    ? { status: "ok", detail: "Delivery-failure alerts post to OPS_ALERT_WEBHOOK_URL." }
    : {
        status: "not_configured",
        detail: "No alert webhook; failures are in Vercel logs (event submission.delivery_failed).",
      };

  checks.sms = {
    status: "ok",
    detail: "No text messages are sent by the website. SMS consent is recorded with submissions only.",
  };

  const ok = !Object.values(checks).some((c) => c.status === "error");
  return { ok, checks };
}

/** Live Microsoft 365 check: requests a token (no email is sent). */
export async function liveMicrosoft365Check(
  env: NodeJS.ProcessEnv = process.env,
  f: Fetch = fetch,
): Promise<Check> {
  const ms = readMicrosoft365Config(env);
  if (ms.status !== "configured")
    return { status: ms.status === "invalid" ? "error" : "not_configured", detail: "Not configured." };
  const r = await testMicrosoft365Auth(ms.config, f);
  return r.ok
    ? { status: "ok", detail: "Token issued by Microsoft Entra ID." }
    : {
        status: "error",
        detail: `Token request failed: ${r.code}. Check the tenant ID, client ID and secret (or whether it expired or was revoked).`,
      };
}
