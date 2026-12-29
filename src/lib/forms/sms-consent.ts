/**
 * Optional SMS (text message) consent shared by the Contact, Get Started and
 * Careers forms. Safe to import from client and server code.
 *
 * RULES (see COMPLIANCE_REVIEW.md, "SMS consent")
 * - The checkbox is separate from the required contact acknowledgment, optional,
 *   and never pre-checked. Providing a phone number never enrolls anyone.
 * - It renders only while featureFlags.smsProgram is on. Keep the flag off until
 *   an SMS provider is set up, the A2P 10DLC brand and campaign are approved,
 *   and counsel has approved the wording below.
 * - Consent is recorded only by the form's server-side delivery (CRM webhook
 *   and/or business email), together with SMS_CONSENT_VERSION, so the exact
 *   wording a person agreed to can be identified later.
 */
import { featureFlags } from "@/config/features";

/** Bump whenever the consent wording changes, so recorded consents point at the right text. */
export const SMS_CONSENT_VERSION = "2026-12-29";

export type SmsConsentKind = "borrower" | "careers";

/** Messages each form's consent covers. */
const MESSAGE_TYPES: Record<SmsConsentKind, string> = {
  borrower:
    "about my inquiry, consultation and appointment scheduling, application updates where applicable, and Green Valor's mortgage services, which may include marketing messages",
  careers: "about my career inquiry and interview scheduling",
};

/** Plain-text consent statement (without links), as stored with a submission. */
export function smsConsentText(kind: SmsConsentKind, legalName = "Green Valor Lending LLC"): string {
  return (
    `I agree to receive text messages from ${legalName} at the mobile number I provided ${MESSAGE_TYPES[kind]}. ` +
    "Messages may be sent using automated technology. Consent is not a condition of purchasing any property, goods or services, including obtaining mortgage services. " +
    "Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help."
  );
}

/** The SMS checkbox shows only while the SMS program flag is on. */
export const smsConsentEnabled = (): boolean => featureFlags.smsProgram;

/**
 * Server-side reading of the optional checkbox. True only for an explicit
 * opt-in, with a phone number, while the program is enabled. Anything else,
 * including a missing field, is no consent.
 */
export function readSmsConsent(value: unknown, phone: string, enabled = smsConsentEnabled()): boolean {
  if (!enabled || !phone.trim()) return false;
  return value === true || value === "on" || value === "true";
}

/** The SMS consent entry stored with a CRM/webhook record. */
export function buildSmsConsentRecord(granted: boolean, kind: SmsConsentKind, submittedAt: Date) {
  return granted
    ? {
        granted: true as const,
        consentVersion: SMS_CONSENT_VERSION,
        consentText: smsConsentText(kind),
        recordedAt: submittedAt.toISOString(),
      }
    : { granted: false as const };
}
