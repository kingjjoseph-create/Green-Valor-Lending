/**
 * GET /api/health
 *   Public: { ok: true } liveness only.
 *   With "Authorization: Bearer <HEALTHCHECK_TOKEN>": configuration report
 *   (setting names and states, never values). Add ?live=1 to also request a
 *   Microsoft 365 token (no email is sent).
 * POST /api/health  (Bearer token required)
 *   { "action": "send-test-email", "form": "get-started" | "contact" | "careers" }
 *   Sends one clearly marked test notification to that form's recipient
 *   through the configured email channel, and reports the result.
 */
import { authorized, configurationReport, liveMicrosoft365Check } from "@/lib/integrations/health";
import { emailChannels } from "@/lib/integrations/notify";
import { readContactConfig } from "@/lib/contact/deliver";
import { readInquiryConfig } from "@/lib/inquiry/deliver";
import { readDeliveryConfig } from "@/lib/recruitment/deliver";
import { renderRows } from "@/lib/forms/delivery";
import { json } from "@/lib/forms/request";
import { newSubmissionReference } from "@/lib/submissions/reference";

export async function GET(request: Request) {
  if (!authorized(request)) return json({ ok: true }, 200);
  const report = configurationReport();
  const live = new URL(request.url).searchParams.get("live") === "1";
  if (live) report.checks.microsoft365_live = await liveMicrosoft365Check();
  const ok = !Object.values(report.checks).some((c) => c.status === "error");
  return json({ ok, checks: report.checks }, 200);
}

const FORMS = {
  "get-started": () => {
    const c = readInquiryConfig();
    return {
      microsoft365: c.microsoft365,
      resendApiKey: c.resendApiKey,
      resendFrom: c.emailFrom,
      to: c.emailTo,
    };
  },
  contact: () => {
    const c = readContactConfig();
    return {
      microsoft365: c.microsoft365,
      resendApiKey: c.resendApiKey,
      resendFrom: c.emailFrom,
      to: c.generalTo,
    };
  },
  careers: () => {
    const c = readDeliveryConfig();
    return {
      microsoft365: c.microsoft365,
      resendApiKey: c.resendApiKey,
      resendFrom: c.emailFrom,
      to: c.emailTo,
    };
  },
} as const;

export async function POST(request: Request) {
  if (!authorized(request)) return json({ ok: false, error: "unauthorized" }, 401);
  const body = (await request.json().catch(() => ({}))) as { action?: string; form?: string };
  if (body.action !== "send-test-email") return json({ ok: false, error: "unknown_action" }, 400);
  const form = (body.form ?? "contact") as keyof typeof FORMS;
  if (!(form in FORMS)) return json({ ok: false, error: "unknown_form" }, 400);

  const reference = newSubmissionReference();
  const now = new Date().toISOString();
  const { text, html } = renderRows(
    "TEST: website notification check",
    `This is a test sent from /api/health for the ${form} form. No visitor submitted anything.`,
    [["Submission reference", reference]],
    now,
  );
  const channels = emailChannels(
    FORMS[form](),
    { subject: `[TEST] Website notification check (${reference})`, text, html },
    null,
  );
  if (channels.length === 0) return json({ ok: false, error: "email_not_configured" }, 503);
  try {
    await channels[0]!.run();
    return json({ ok: true, reference, channel: channels[0]!.name, result: "accepted_for_delivery" }, 200);
  } catch (err) {
    const code = (err as { code?: string }).code ?? "error";
    return json({ ok: false, reference, channel: channels[0]!.name, error: code }, 502);
  }
}
