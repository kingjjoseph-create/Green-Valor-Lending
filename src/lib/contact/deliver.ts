/**
 * Server-side delivery of general contact inquiries. Never import from client
 * components: this module reads server-only secrets.
 *
 * Channels (configure one or more; see .env.example and docs/BACKEND.md):
 *  - Email via Microsoft 365 (MS365_* settings, preferred) or Resend
 *    (RESEND_API_KEY + CONTACT_EMAIL_FROM), sent to CONTACT_EMAIL_TO (falls back to the company email in src/config/contact.json). Mortgage
 *    inquiries go to CONTACT_MORTGAGE_EMAIL_TO when it is set.
 *  - Signed webhook: CONTACT_WEBHOOK_URL, optionally signed with
 *    CONTACT_WEBHOOK_SECRET (X-Green-Valor-Signature: sha256=<HMAC of body>).
 *
 * Message contents are never logged.
 */
import { company } from "@/config/company";
import { buildSmsConsentRecord } from "@/lib/forms/sms-consent";
import { envValue as val, postWebhook, renderRows, type Fetch } from "@/lib/forms/delivery";
import { emailChannels, emailChannelsConfigured, readMicrosoft365 } from "@/lib/integrations/notify";
import type { Microsoft365ConfigResult } from "@/lib/integrations/microsoft365";
import type { Channel } from "@/lib/submissions/process";
import { reasonLabel, type ContactInquiry, type ContactRoutedReason } from "./schema";

export type ContactDeliveryConfig = {
  webhookUrl: string | null;
  webhookSecret: string | null;
  resendApiKey: string | null;
  emailFrom: string | null;
  generalTo: string | null;
  mortgageTo: string | null;
  microsoft365: Microsoft365ConfigResult;
};

export function readContactConfig(env: NodeJS.ProcessEnv = process.env): ContactDeliveryConfig {
  return {
    webhookUrl: val(env.CONTACT_WEBHOOK_URL),
    webhookSecret: val(env.CONTACT_WEBHOOK_SECRET),
    resendApiKey: val(env.RESEND_API_KEY),
    emailFrom: val(env.CONTACT_EMAIL_FROM),
    generalTo: val(env.CONTACT_EMAIL_TO) ?? company.email,
    mortgageTo: val(env.CONTACT_MORTGAGE_EMAIL_TO),
    microsoft365: readMicrosoft365(env),
  };
}

const MORTGAGE_REASONS: ContactRoutedReason[] = ["residential", "non-qm"];

/** CRM classification. Mortgage reasons are borrower inquiries (not applications); the rest are general. */
export function classify(reason: ContactRoutedReason) {
  const mortgage = MORTGAGE_REASONS.includes(reason);
  return {
    category: mortgage ? ("mortgage_inquiry" as const) : ("general_inquiry" as const),
    leadType: mortgage ? ("borrower" as const) : ("general" as const),
    product: mortgage ? (reason as "residential" | "non-qm") : null,
  };
}

/** Which inbox receives this inquiry by email. */
export function emailRecipient(reason: ContactRoutedReason, c: ContactDeliveryConfig): string | null {
  return (MORTGAGE_REASONS.includes(reason) ? (c.mortgageTo ?? c.generalTo) : c.generalTo) ?? null;
}

function emailConfig(c: ContactDeliveryConfig, reason: ContactRoutedReason) {
  return {
    microsoft365: c.microsoft365,
    resendApiKey: c.resendApiKey,
    resendFrom: c.emailFrom,
    to: emailRecipient(reason, c),
  };
}

export function contactEmailConfigured(c: ContactDeliveryConfig) {
  return emailChannelsConfigured(emailConfig(c, "general"));
}

export function isContactDeliveryConfigured(c: ContactDeliveryConfig) {
  return Boolean(c.webhookUrl) || contactEmailConfigured(c);
}

export function buildContactRecord(
  inquiry: ContactInquiry,
  submittedAt = new Date(),
  reference: string | null = null,
) {
  const { category, leadType, product } = classify(inquiry.reason);
  return {
    type: "contact_inquiry" as const,
    reference,
    category,
    source: "website:/contact",
    submittedAt: submittedAt.toISOString(),
    crm: { leadType, product, reason: reasonLabel(inquiry.reason) },
    contact: {
      fullName: inquiry.fullName,
      email: inquiry.email,
      phone: inquiry.phone,
      message: inquiry.message,
      consentAcknowledged: inquiry.consent,
    },
    smsConsent: buildSmsConsentRecord(inquiry.smsConsent === true, "borrower", submittedAt),
  };
}

export type ContactRecord = ReturnType<typeof buildContactRecord>;

export function renderContactEmail(record: ContactRecord) {
  const c = record.contact;
  const { text, html } = renderRows(
    "New website contact inquiry",
    record.category === "mortgage_inquiry"
      ? `Mortgage inquiry (${record.crm.reason}). This is not a loan application.`
      : `General inquiry (${record.crm.reason}).`,
    [
      ["Submission reference", record.reference ?? "Not assigned"],
      ["Inquiry type", record.crm.reason],
      ["Full name", c.fullName],
      ["Email", c.email],
      ["Phone", c.phone],
      [
        "Text message consent",
        record.smsConsent.granted ? `Yes (wording version ${record.smsConsent.consentVersion})` : "No",
      ],
      ["Message", c.message],
    ],
    record.submittedAt,
  );
  return {
    subject: `[Website contact] ${record.crm.reason} from ${c.fullName}${record.reference ? ` (${record.reference})` : ""}`,
    text,
    html,
  };
}

/** Delivery channels for one contact inquiry: email (Microsoft 365 or Resend) and the signed webhook. */
export function contactChannels(
  record: ContactRecord,
  reason: ContactRoutedReason,
  config: ContactDeliveryConfig = readContactConfig(),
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
  channels.push(
    ...emailChannels(emailConfig(config, reason), renderContactEmail(record), record.contact.email, f),
  );
  return channels;
}
