/**
 * POST /api/contact: general website inquiries (mortgage questions, general
 * questions, other). Career inquiries are rejected here and routed to
 * /careers, whose /api/recruitment endpoint keeps applicants out of borrower
 * lead workflows.
 */
import {
  buildContactRecord,
  classify,
  contactChannels,
  isContactDeliveryConfigured,
  readContactConfig,
} from "@/lib/contact/deliver";
import { SMS_CONSENT_VERSION } from "@/lib/forms/sms-consent";
import { processSubmission } from "@/lib/submissions/process";
import { idempotencyKeyOf, submissionResponse } from "@/lib/submissions/route-helpers";
import { CAREER_REASON, CONTACT_HONEYPOT, validateContact } from "@/lib/contact/schema";
import { fillTimeOk, fingerprint, verifyTurnstile } from "@/lib/contact/spam";
import { reasonLabel } from "@/lib/contact/schema";
import { contactRateLimit } from "@/lib/contact/rate-limit";
import { clientIp, json, readJsonBody } from "@/lib/forms/request";
import { envValue } from "@/lib/forms/delivery";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const input = parsed.body;
  const ip = clientIp(request);

  if (!contactRateLimit.check(ip)) return json({ ok: false, error: "rate_limited" }, 429);

  // Bots fill the hidden field. Accept quietly without delivering anything.
  if (typeof input[CONTACT_HONEYPOT] === "string" && input[CONTACT_HONEYPOT] !== "")
    return json({ ok: true }, 200);

  // Career inquiries belong to the recruitment workflow.
  if (input.reason === CAREER_REASON)
    return json({ ok: false, error: "use_careers", href: "/careers#apply" }, 422);

  if (!fillTimeOk(input.elapsedMs)) return json({ ok: false, error: "spam_check" }, 400);
  if (!(await verifyTurnstile(input.turnstileToken, envValue(process.env.TURNSTILE_SECRET_KEY), ip)))
    return json({ ok: false, error: "spam_check" }, 400);

  const result = validateContact(input);
  if (!result.ok) return json({ ok: false, error: "validation", errors: result.errors }, 400);

  const config = readContactConfig();
  if (!isContactDeliveryConfigured(config)) return json({ ok: false, error: "not_configured" }, 503);

  // Duplicate suppression, reference, delivery, status and alerts.
  const data = result.data;
  const { category } = classify(data.reason);
  const outcome = await processSubmission({
    category,
    sourcePage: "/contact",
    idempotencyKey: idempotencyKeyOf(request, input),
    fingerprint: fingerprint(data),
    smsConsent: data.smsConsent === true,
    channels: (reference, submittedAt) =>
      contactChannels(buildContactRecord(data, submittedAt, reference), data.reason, config),
    crmLead: (reference, submittedAt) => ({
      reference,
      category,
      sourcePage: "/contact",
      createdAt: submittedAt.toISOString(),
      contact: { fullName: data.fullName, email: data.email, phone: data.phone },
      interest: reasonLabel(data.reason),
      smsConsent: {
        granted: data.smsConsent === true,
        consentVersion: data.smsConsent === true ? SMS_CONSENT_VERSION : null,
      },
    }),
  });
  return submissionResponse(outcome);
}
