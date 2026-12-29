/**
 * Server-side delivery of Get Started mortgage inquiries (borrower leads).
 * Never import from client components: reads server-only secrets.
 *
 * Channels (configure one or more; see .env.example and docs/BACKEND.md):
 *  - Email via Microsoft 365 (MS365_* settings, preferred) or Resend
 *    (RESEND_API_KEY + INQUIRY_EMAIL_FROM, falling back to CONTACT_EMAIL_FROM),
 *    sent to INQUIRY_EMAIL_TO (falls back
 *    to CONTACT_MORTGAGE_EMAIL_TO, CONTACT_EMAIL_TO, then the company email in src/config/contact.json).
 *  - Signed webhook: INQUIRY_WEBHOOK_URL, optionally signed with
 *    INQUIRY_WEBHOOK_SECRET (X-Green-Valor-Signature: sha256=<HMAC of body>).
 *
 * Applicant details are never logged.
 */
import { company } from "@/config/company";
import { buildSmsConsentRecord } from "@/lib/forms/sms-consent";
import { envValue as val, postWebhook, renderRows, type Fetch } from "@/lib/forms/delivery";
import { emailChannels, emailChannelsConfigured, readMicrosoft365 } from "@/lib/integrations/notify";
import type { Microsoft365ConfigResult } from "@/lib/integrations/microsoft365";
import type { Channel } from "@/lib/submissions/process";
import {
  CONTACT_METHODS,
  GOALS,
  labelFor,
  OCCUPANCY,
  PROPERTY_TYPES,
  stateName,
  TIMELINES,
  type Goal,
  type MortgageInquiry,
} from "./schema";

export type InquiryDeliveryConfig = {
  webhookUrl: string | null;
  webhookSecret: string | null;
  resendApiKey: string | null;
  emailFrom: string | null;
  emailTo: string | null;
  microsoft365: Microsoft365ConfigResult;
};

export function readInquiryConfig(env: NodeJS.ProcessEnv = process.env): InquiryDeliveryConfig {
  return {
    webhookUrl: val(env.INQUIRY_WEBHOOK_URL),
    webhookSecret: val(env.INQUIRY_WEBHOOK_SECRET),
    resendApiKey: val(env.RESEND_API_KEY),
    emailFrom: val(env.INQUIRY_EMAIL_FROM) ?? val(env.CONTACT_EMAIL_FROM),
    emailTo:
      val(env.INQUIRY_EMAIL_TO) ??
      val(env.CONTACT_MORTGAGE_EMAIL_TO) ??
      val(env.CONTACT_EMAIL_TO) ??
      company.email,
    microsoft365: readMicrosoft365(env),
  };
}

const emailConfig = (c: InquiryDeliveryConfig) => ({
  microsoft365: c.microsoft365,
  resendApiKey: c.resendApiKey,
  resendFrom: c.emailFrom,
  to: c.emailTo,
});

export const inquiryEmailConfigured = (c: InquiryDeliveryConfig) => emailChannelsConfigured(emailConfig(c));
export const isInquiryDeliveryConfigured = (c: InquiryDeliveryConfig) =>
  Boolean(c.webhookUrl) || inquiryEmailConfigured(c);

const PRODUCT_BY_GOAL: Record<Goal, "residential" | "non-qm" | "residential-or-non-qm" | "undetermined"> = {
  purchase: "residential",
  refinance: "residential",
  "non-qm": "non-qm",
  investment: "residential-or-non-qm",
  other: "undetermined",
};

/** CRM classification for routing and follow-up priority. */
export function classifyInquiry(i: MortgageInquiry) {
  return {
    leadType: "borrower" as const,
    goal: i.goal,
    goalLabel: labelFor(GOALS, i.goal),
    productInterest: PRODUCT_BY_GOAL[i.goal],
    transaction:
      i.goal === "purchase"
        ? ("purchase" as const)
        : i.goal === "refinance"
          ? ("refinance" as const)
          : ("unspecified" as const),
    occupancy: i.occupancy,
    followUp:
      i.timeline === "asap" || i.timeline === "1-3-months"
        ? ("near-term" as const)
        : i.timeline === "exploring"
          ? ("nurture" as const)
          : ("later" as const),
  };
}

export function buildInquiryRecord(
  i: MortgageInquiry,
  submittedAt = new Date(),
  reference: string | null = null,
) {
  const classification = classifyInquiry(i);
  return {
    type: "mortgage_inquiry" as const,
    reference,
    category: "borrower_lead" as const,
    source: "website:/get-started",
    submittedAt: submittedAt.toISOString(),
    note: "Preliminary inquiry, not a loan application.",
    classification,
    property: {
      state: i.propertyState,
      location: i.location,
      type: labelFor(PROPERTY_TYPES, i.propertyType),
      occupancy: labelFor(OCCUPANCY, i.occupancy),
      estimatedValue: i.estimatedValue,
    },
    financing: {
      approximateAmount: i.loanAmount,
      timeline: labelFor(TIMELINES, i.timeline),
      notes: i.notes || null,
    },
    contact: {
      fullName: i.fullName,
      email: i.email,
      phone: i.phone,
      preferredContactMethod: labelFor(CONTACT_METHODS, i.contactMethod),
      message: i.message || null,
      consentAcknowledged: i.consent,
    },
    smsConsent: buildSmsConsentRecord(i.smsConsent === true, "borrower", submittedAt),
  };
}

export type InquiryRecord = ReturnType<typeof buildInquiryRecord>;

const usd = (n: number | null) =>
  n === null
    ? "Not provided"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

const PRODUCT_LABEL: Record<ReturnType<typeof classifyInquiry>["productInterest"], string> = {
  residential: "Residential mortgage",
  "non-qm": "Non-QM mortgage",
  "residential-or-non-qm": "Residential or Non-QM (investment property)",
  undetermined: "Not specified",
};
const TRANSACTION_LABEL = {
  purchase: "Purchase",
  refinance: "Refinance",
  unspecified: "Not specified",
} as const;

/**
 * Borrower lead notification. The summary rows come first (the fields the
 * business asked for), then the general details the visitor chose to share.
 * No sensitive financial records are ever collected by this form.
 */
export function renderInquiryEmail(r: InquiryRecord) {
  const { text, html } = renderRows(
    "New Get Started mortgage inquiry",
    `${r.classification.goalLabel}. Follow-up: ${r.classification.followUp}. This is a preliminary inquiry, not a loan application.`,
    [
      ["Submission reference", r.reference ?? "Not assigned"],
      ["Inquiry timestamp", r.submittedAt],
      ["Applicant name", r.contact.fullName],
      ["Contact email", r.contact.email],
      ["Contact phone", r.contact.phone],
      [
        "General mortgage interest",
        `${PRODUCT_LABEL[r.classification.productInterest]} (${r.classification.goalLabel})`,
      ],
      ["Purchase or refinance", TRANSACTION_LABEL[r.classification.transaction]],
      [
        "SMS consent",
        r.smsConsent.granted ? `Yes, opted in (wording version ${r.smsConsent.consentVersion})` : "No",
      ],
      ["Preferred contact", r.contact.preferredContactMethod],
      ["Property", `${r.property.location}, ${stateName(r.property.state)}`],
      ["Property type", r.property.type],
      ["Occupancy", r.property.occupancy],
      ["Estimated price or value", usd(r.property.estimatedValue)],
      ["Approximate financing", usd(r.financing.approximateAmount)],
      ["Timeline", r.financing.timeline],
      ["Financing notes", r.financing.notes ?? "None"],
      ["Message", r.contact.message ?? "None"],
    ],
    r.submittedAt,
  );
  return {
    subject: `[Mortgage inquiry] ${r.classification.goalLabel}: ${r.contact.fullName}${r.reference ? ` (${r.reference})` : ""}`,
    text,
    html,
  };
}

/** Delivery channels for one mortgage inquiry: email (Microsoft 365 or Resend) and the signed webhook. */
export function inquiryChannels(
  record: InquiryRecord,
  config: InquiryDeliveryConfig = readInquiryConfig(),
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
  channels.push(...emailChannels(emailConfig(config), renderInquiryEmail(record), record.contact.email, f));
  return channels;
}
