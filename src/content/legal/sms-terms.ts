/**
 * SMS Terms & Conditions for the GReminders text message program. Wording
 * supplied by Green Valor management on 2026-12-29 for GReminders' A2P 10DLC
 * registration. This page is separate from the general Terms of Use.
 *
 * STOP, START and HELP behavior and the opt-out confirmation follow GReminders'
 * published guidance ("How to Update Your Website for SMS Compliance" and
 * "TCPA & SMS Reminders", grworks.com). Re-check them against the live
 * GReminders account before publishing, and correct this page if anything differs.
 */
import { company } from "@/config/company";
import { formatPhone, phoneHref } from "@/lib/company";
import type { LegalPageContent } from "./types";

/** The program's messaging provider. */
export const SMS_PROVIDER = "GReminders";

const email = company.email ? `[${company.email}](mailto:${company.email})` : null;
const phone = company.phone ? `[${formatPhone(company.phone)}](${phoneHref(company.phone)})` : null;

export const smsTermsContent: LegalPageContent = {
  eyebrow: "Legal",
  title: "SMS Terms & Conditions",
  description:
    "Terms for Green Valor Lending LLC text messages: appointment reminders, confirmations, scheduling updates and client support, plus message frequency, rates, and STOP, START and HELP instructions.",
  draftNote:
    "These SMS terms are a draft prepared for review by legal counsel. They may change before the website launches.",
  sections: [
    {
      id: "program",
      heading: "Program Description",
      body: [
        "By opting in to receive SMS communications from Green Valor Lending LLC, you agree to receive text messages relating to appointment reminders, appointment confirmations, scheduling updates, and client support communications.",
        `These communications may be sent using ${SMS_PROVIDER}.`,
        "Consent to receive SMS messages is not a condition of purchasing or obtaining mortgage services.",
      ],
    },
    {
      id: "frequency",
      heading: "Message Frequency",
      body: [
        "Message frequency will vary depending on your scheduled appointments and service-related communications.",
      ],
    },
    {
      id: "rates",
      heading: "Message and Data Rates",
      body: [
        "Message and data rates may apply for messages sent to or received from Green Valor Lending LLC.",
        "Contact your mobile carrier if you have questions about your messaging or data plan.",
      ],
    },
    {
      id: "carriers",
      heading: "Carrier Liability",
      body: ["Mobile carriers are not liable for delayed or undelivered messages."],
    },
    {
      id: "opt-out",
      heading: "Opt-Out Instructions",
      body: [
        "You may cancel SMS communications at any time by replying STOP to a message received from Green Valor Lending LLC.",
        "After replying STOP, you will receive an opt-out confirmation message, if supported by the messaging service, and no further messages from that SMS program.",
        "To rejoin, text START to the same messaging number, where supported, or contact Green Valor Lending LLC to request information about re-enrollment.",
      ],
    },
    {
      id: "help",
      heading: "Help and Support",
      body: [
        "For assistance, reply HELP to a message or contact us directly:",
        [email ? `Email: ${email}` : null, phone ? `Phone: ${phone}` : null].filter((line): line is string =>
          Boolean(line),
        ),
      ],
    },
    {
      id: "privacy",
      heading: "SMS Privacy",
      body: [
        "Text message opt-in data and consent are not shared with any third parties (including subsidiaries and affiliates).",
        "For additional information regarding how Green Valor Lending LLC collects, uses, and protects personal information, review our [Privacy Policy](/privacy-policy).",
      ],
    },
    {
      id: "company",
      heading: "Program Sponsor",
      body: [],
    },
  ],
};
