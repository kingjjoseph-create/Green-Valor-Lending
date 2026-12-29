/**
 * POST /api/inquiry: Get Started mortgage lead intake (not a loan application).
 *
 * 1. Validate on the server. 2. Verify spam protection. 3. Classify.
 * 4-5. Deliver to the configured CRM webhook and/or email notification.
 * 6. Return an authoritative result: { ok: true, reference } only when at
 * least one channel accepted the inquiry.
 */
import {
  buildInquiryRecord,
  classifyInquiry,
  inquiryChannels,
  isInquiryDeliveryConfigured,
  readInquiryConfig,
} from "@/lib/inquiry/deliver";
import { inquiryFingerprint, inquiryRateLimit } from "@/lib/inquiry/guards";
import { SMS_CONSENT_VERSION } from "@/lib/forms/sms-consent";
import { processSubmission } from "@/lib/submissions/process";
import { idempotencyKeyOf, submissionResponse } from "@/lib/submissions/route-helpers";
import { INQUIRY_HONEYPOT as HONEYPOT, validateInquiry } from "@/lib/inquiry/schema";
import { envValue } from "@/lib/forms/delivery";
import { clientIp, json, readJsonBody } from "@/lib/forms/request";
import { fillTimeOk, verifyTurnstile } from "@/lib/forms/spam";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const input = parsed.body;
  const ip = clientIp(request);

  if (!inquiryRateLimit.check(ip)) return json({ ok: false, error: "rate_limited" }, 429);

  // 1. Server-side validation.
  const result = validateInquiry(input);
  if (!result.ok) return json({ ok: false, error: "validation", errors: result.errors }, 400);

  // 2. Spam protection.
  if (typeof input[HONEYPOT] === "string" && input[HONEYPOT] !== "") return json({ ok: true }, 200);
  if (!fillTimeOk(input.elapsedMs, 5000)) return json({ ok: false, error: "spam_check" }, 400);
  if (!(await verifyTurnstile(input.turnstileToken, envValue(process.env.TURNSTILE_SECRET_KEY), ip)))
    return json({ ok: false, error: "spam_check" }, 400);

  const config = readInquiryConfig();
  if (!isInquiryDeliveryConfigured(config)) return json({ ok: false, error: "not_configured" }, 503);

  // 3-6. Duplicate suppression, reference, delivery, status and alerts.
  const data = result.data;
  const outcome = await processSubmission({
    category: "mortgage_inquiry",
    sourcePage: "/get-started",
    idempotencyKey: idempotencyKeyOf(request, input),
    fingerprint: inquiryFingerprint(data),
    smsConsent: data.smsConsent === true,
    channels: (reference, submittedAt) =>
      inquiryChannels(buildInquiryRecord(data, submittedAt, reference), config),
    crmLead: (reference, submittedAt) => ({
      reference,
      category: "mortgage_inquiry",
      sourcePage: "/get-started",
      createdAt: submittedAt.toISOString(),
      contact: { fullName: data.fullName, email: data.email, phone: data.phone },
      interest: classifyInquiry(data).goalLabel,
      smsConsent: {
        granted: data.smsConsent === true,
        consentVersion: data.smsConsent === true ? SMS_CONSENT_VERSION : null,
      },
    }),
  });
  return submissionResponse(outcome);
}
