/**
 * POST /api/recruitment: dedicated endpoint for careers inquiries.
 * Separate from any borrower/mortgage inquiry endpoint by design.
 */
import {
  buildRecruitmentRecord,
  isDeliveryConfigured,
  readDeliveryConfig,
  recruitmentChannels,
} from "@/lib/recruitment/deliver";
import { hashParts } from "@/lib/forms/spam";
import { SMS_CONSENT_VERSION } from "@/lib/forms/sms-consent";
import { processSubmission } from "@/lib/submissions/process";
import { idempotencyKeyOf, submissionResponse } from "@/lib/submissions/route-helpers";
import { featureFlags } from "@/config/features";
import { HONEYPOT_FIELD, labelFor, PATHWAYS, validateRecruitment } from "@/lib/recruitment/schema";
import { checkRateLimit } from "@/lib/recruitment/rate-limit";
import { clientIp, json, readJsonBody } from "@/lib/forms/request";

export async function POST(request: Request) {
  if (!featureFlags.careersApplication) return json({ ok: false, error: "not_configured" }, 503);
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const input = parsed.body;

  if (!checkRateLimit(clientIp(request))) return json({ ok: false, error: "rate_limited" }, 429);

  // Bots fill the hidden field. Accept quietly without delivering anything.
  if (typeof input[HONEYPOT_FIELD] === "string" && input[HONEYPOT_FIELD] !== "")
    return json({ ok: true }, 200);

  const result = validateRecruitment(input);
  if (!result.ok) return json({ ok: false, error: "validation", errors: result.errors }, 400);

  const config = readDeliveryConfig();
  if (!isDeliveryConfigured(config)) return json({ ok: false, error: "not_configured" }, 503);

  const data = result.data;
  const outcome = await processSubmission({
    category: "recruitment",
    sourcePage: "/careers",
    idempotencyKey: idempotencyKeyOf(request, input),
    fingerprint: hashParts([data.email, data.pathway, data.why.toLowerCase().replace(/\s+/g, " ")]),
    smsConsent: data.smsConsent === true,
    channels: (reference, submittedAt) =>
      recruitmentChannels(buildRecruitmentRecord(data, submittedAt, reference), config),
    crmLead: (reference, submittedAt) => ({
      reference,
      category: "recruitment",
      sourcePage: "/careers",
      createdAt: submittedAt.toISOString(),
      contact: { fullName: data.fullName, email: data.email, phone: data.phone },
      interest: labelFor(PATHWAYS, data.pathway),
      smsConsent: {
        granted: data.smsConsent === true,
        consentVersion: data.smsConsent === true ? SMS_CONSENT_VERSION : null,
      },
    }),
  });
  return submissionResponse(outcome);
}
