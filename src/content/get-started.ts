/**
 * Get Started page copy (/get-started).
 *
 * Compliance notes (see COMPLIANCE_REVIEW.md): a preliminary lead intake, not
 * a loan application. No rates, approval promises, or timelines. Only
 * properties in licensed states (src/config/licensing.json). Sensitive data and documents are collected only through
 * the secure ARIVE borrower portal.
 */
import { getServiceAreaText } from "@/lib/company";

export const getStartedContent = {
  hero: {
    eyebrow: "Get started",
    title: "Let's Find Your Next Step.",
    description:
      "Tell us a little about your financing goals, and our team can help you explore available mortgage options.",
  },
  aside: {
    title: "What to expect",
    points: [
      {
        title: "Four short steps",
        description: "You can go back at any time without losing your answers.",
      },
      {
        title: "No sensitive information",
        description: "We don't ask for your Social Security number, account numbers, or documents here.",
      },
      {
        title: "A real follow-up",
        description: "Our team reviews your request and reaches out using your preferred contact method.",
      },
      {
        title: "Where we can help",
        description: `Mortgage services are currently available for properties in ${getServiceAreaText()}, subject to licensing and program availability.`,
      },
    ],
    note: "This inquiry is not a loan application and does not affect your credit. Green Valor Lending is a mortgage broker; lending partners make all credit decisions.",
  },
};
