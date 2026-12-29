/**
 * Server-side delivery of recruitment inquiries. Never import from client
 * components: this module reads server-only secrets.
 *
 * Channels (configure one or more; see .env.example and docs/BACKEND.md):
 *  - Email via Microsoft 365 (MS365_* settings, preferred) or Resend
 *    (RESEND_API_KEY + RECRUITMENT_EMAIL_FROM), sent to RECRUITMENT_EMAIL_TO (falls back to NEXT_PUBLIC_RECRUITING_EMAIL, then the company email).
 *  - Webhook: RECRUITMENT_WEBHOOK_URL (HTTPS in production), optionally
 *    signed with RECRUITMENT_WEBHOOK_SECRET (HMAC-SHA256 of the raw body in the
 *    X-Green-Valor-Signature header).
 *
 * Applicant data is never logged. Recruitment inquiries are labeled
 * "recruitment_inquiry" and are never sent to borrower-lead destinations.
 */
import { company } from "@/config/company";
import { buildSmsConsentRecord } from "@/lib/forms/sms-consent";
import { envValue as val, postWebhook, renderRows, type Fetch } from "@/lib/forms/delivery";
import { emailChannels, emailChannelsConfigured, readMicrosoft365 } from "@/lib/integrations/notify";
import type { Microsoft365ConfigResult } from "@/lib/integrations/microsoft365";
import type { Channel } from "@/lib/submissions/process";

import {
  CONTACT_METHODS,
  EXPERIENCE_OPTIONS,
  labelFor,
  LICENSING_OPTIONS,
  PATHWAYS,
  type RecruitmentInquiry,
} from "./schema";

export type DeliveryConfig = {
  webhookUrl: string | null;
  webhookSecret: string | null;
  resendApiKey: string | null;
  emailFrom: string | null;
  emailTo: string | null;
  microsoft365: Microsoft365ConfigResult;
};

export function readDeliveryConfig(env: NodeJS.ProcessEnv = process.env): DeliveryConfig {
  return {
    webhookUrl: val(env.RECRUITMENT_WEBHOOK_URL),
    webhookSecret: val(env.RECRUITMENT_WEBHOOK_SECRET),
    resendApiKey: val(env.RESEND_API_KEY),
    emailFrom: val(env.RECRUITMENT_EMAIL_FROM),
    emailTo: val(env.RECRUITMENT_EMAIL_TO) ?? val(env.NEXT_PUBLIC_RECRUITING_EMAIL) ?? company.email,
    microsoft365: readMicrosoft365(env),
  };
}

const emailConfig = (c: DeliveryConfig) => ({
  microsoft365: c.microsoft365,
  resendApiKey: c.resendApiKey,
  resendFrom: c.emailFrom,
  to: c.emailTo,
});

export function emailConfigured(c: DeliveryConfig) {
  return emailChannelsConfigured(emailConfig(c));
}

export function isDeliveryConfigured(c: DeliveryConfig) {
  return Boolean(c.webhookUrl) || emailConfigured(c);
}

/** The record sent to the recruiting workflow. Separate from any borrower lead schema. */
export function buildRecruitmentRecord(
  inquiry: RecruitmentInquiry,
  submittedAt = new Date(),
  reference: string | null = null,
) {
  return {
    type: "recruitment_inquiry" as const,
    reference,
    category: "careers" as const,
    source: "website:/careers",
    submittedAt: submittedAt.toISOString(),
    applicant: {
      fullName: inquiry.fullName,
      email: inquiry.email,
      phone: inquiry.phone,
      location: inquiry.location,
      currentProfession: inquiry.profession,
      mortgageExperience: labelFor(EXPERIENCE_OPTIONS, inquiry.experience),
      licensingStatus: labelFor(LICENSING_OPTIONS, inquiry.licensingStatus),
      nmlsId: inquiry.nmlsId || null,
      careerPathway: labelFor(PATHWAYS, inquiry.pathway),
      whyGreenValor: inquiry.why,
      preferredContactMethod: labelFor(CONTACT_METHODS, inquiry.contactMethod),
      consentAcknowledged: inquiry.consent,
    },
    smsConsent: buildSmsConsentRecord(inquiry.smsConsent === true, "careers", submittedAt),
  };
}

export type RecruitmentRecord = ReturnType<typeof buildRecruitmentRecord>;

export function renderEmail(record: RecruitmentRecord) {
  const a = record.applicant;
  const rows: [string, string][] = [
    ["Submission reference", record.reference ?? "Not assigned"],
    ["Full name", a.fullName],
    ["Email", a.email],
    ["Phone", a.phone],
    [
      "Text message consent",
      record.smsConsent.granted ? `Yes (wording version ${record.smsConsent.consentVersion})` : "No",
    ],
    ["Location", a.location],
    ["Current profession", a.currentProfession],
    ["Mortgage industry experience", a.mortgageExperience],
    ["MLO licensing status", a.licensingStatus],
    ["NMLS ID", a.nmlsId ?? "Not provided"],
    ["Career pathway", a.careerPathway],
    ["Preferred contact", a.preferredContactMethod],
    ["Applicant message (why Green Valor Lending?)", a.whyGreenValor],
  ];
  const { text, html } = renderRows(
    "New recruitment inquiry",
    "RECRUITMENT: careers inquiry from the website. This is NOT a mortgage borrower lead.",
    rows,
    record.submittedAt,
  );
  return {
    subject: `[Recruitment] ${a.careerPathway}: ${a.fullName}${record.reference ? ` (${record.reference})` : ""}`,
    text,
    html,
  };
}

/** Delivery channels for one recruitment inquiry. Never shares borrower-lead destinations. */
export function recruitmentChannels(
  record: RecruitmentRecord,
  config: DeliveryConfig = readDeliveryConfig(),
  f: Fetch = fetch,
): Channel[] {
  const channels: Channel[] = [];
  if (config.webhookUrl) {
    const url = config.webhookUrl;
    channels.push({
      name: "webhook",
      kind: "webhook",
      run: () => postWebhook(url, record, config.webhookSecret, f),
    });
  }
  channels.push(...emailChannels(emailConfig(config), renderEmail(record), record.applicant.email, f));
  return channels;
}
