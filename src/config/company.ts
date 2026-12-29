/**
 * Central company configuration for Green Valor Lending LLC.
 *
 * RULES
 * - Never invent values. Anything not yet confirmed by the business is `null`.
 * - Public pages must only render a value when it is present. Use the helpers
 *   in `src/lib/company.ts` (e.g. `hasValue`, `getContactChannels`) instead of
 *   reading fields directly in components.
 * - Values that differ per environment (application URL, scheduling URL, CRM)
 *   come from `NEXT_PUBLIC_*` environment variables, documented in `.env.example`.
 *   Secrets (CRM API keys etc.) must never be placed here; they belong in
 *   server-only environment variables.
 */

import { featureFlags } from "./features";
import contactRecord from "./contact.json";
import licensingRecord from "./licensing.json";

/** Read an optional public env var; empty strings are treated as unset. */
function env(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export type PostalAddress = {
  street: string;
  suite?: string;
  city: string;
  state: string;
  postalCode: string;
};

/**
 * The office address renders only when the business has approved publishing
 * it (NEXT_PUBLIC_PUBLISH_OFFICE_ADDRESS=true) and street, city, state and ZIP
 * are all supplied. Never fill these with a made-up or virtual address.
 */
function officeAddress(): PostalAddress | null {
  if (process.env.NEXT_PUBLIC_PUBLISH_OFFICE_ADDRESS?.trim().toLowerCase() !== "true") return null;
  const street = env(process.env.NEXT_PUBLIC_OFFICE_STREET);
  const city = env(process.env.NEXT_PUBLIC_OFFICE_CITY);
  const state = env(process.env.NEXT_PUBLIC_OFFICE_STATE);
  const postalCode = env(process.env.NEXT_PUBLIC_OFFICE_POSTAL_CODE);
  if (!street || !city || !state || !postalCode) return null;
  const suite = env(process.env.NEXT_PUBLIC_OFFICE_SUITE);
  return { street, ...(suite ? { suite } : {}), city, state, postalCode };
}

export type SocialLinks = {
  facebook: string | null;
  instagram: string | null;
  linkedin: string | null;
  youtube: string | null;
  x: string | null;
};

export type ProductCategory = {
  id: "residential" | "non-qm";
  name: string;
  href: string;
  /** Short, compliance-safe summary. No rates, no approval language. */
  summary: string;
  published: boolean;
};

export type LicensedState = {
  /** USPS state code, e.g. "FL". */
  code: string;
  name: string;
  /** State mortgage broker license number. Separate from the company NMLS ID; null until supplied. */
  licenseNumber: string | null;
  regulator: string;
};

/** Read a value from licensing.json, treating blanks as unset. */
const fromRecord = (value: string | null | undefined) => env(value ?? undefined);

export const company = {
  legalName: "Green Valor Lending LLC",
  displayName: "Green Valor Lending",
  description:
    "Green Valor Lending is a veteran-owned wholesale mortgage brokerage helping homebuyers, homeowners, and real estate investors explore residential and Non-QM mortgage options through wholesale lending partners.",
  /** One-to-two sentence description for the footer and short blurbs. */
  shortDescription:
    "A veteran-owned wholesale mortgage brokerage helping homebuyers, homeowners, and real estate investors compare residential and Non-QM loan options from wholesale lending partners.",
  /** Business model. A broker only: never a direct, delegated or non-delegated correspondent lender. */
  businessType: "Wholesale Mortgage Brokerage",
  veteranOwned: true,
  identity: "Veteran-Owned and Operated",

  /** Public contact details, from src/config/contact.json (supplied by management 2026-12-29). */
  phone: fromRecord(contactRecord.phone),
  email: fromRecord(contactRecord.email),
  /** Public company website, from src/config/contact.json. */
  website: fromRecord(contactRecord.website),
  /** Optional separate recruiting inbox; the general email is used when unset. */
  recruitingEmail: env(process.env.NEXT_PUBLIC_RECRUITING_EMAIL),
  /** Office address: published only when every part is set AND publication is approved. */
  address: officeAddress(),
  /** Business hours as supplied by the business, e.g. "Monday to Friday, 9:00 a.m. to 5:00 p.m. ET". */
  businessHours: env(process.env.NEXT_PUBLIC_BUSINESS_HOURS),

  licensing: {
    /**
     * Company NMLS ID, from src/config/licensing.json. Issuance of an NMLS ID
     * is not a state license: state license status is tracked per state below
     * and verified in compliance-approvals.json.
     */
    nmlsId: fromRecord(licensingRecord.nmlsId),
    /** Company detail page on NMLS Consumer Access; null until copied from the live site. */
    nmlsConsumerAccessProfileUrl: fromRecord(licensingRecord.nmlsConsumerAccessProfileUrl),
    nmlsConsumerAccessUrl: "https://www.nmlsconsumeraccess.org/",
    /**
     * Equal Housing Opportunity identification renders only once compliance
     * has approved its wording and logo usage (see COMPLIANCE_REVIEW.md).
     */
    equalHousingApproved: process.env.NEXT_PUBLIC_EQUAL_HOUSING_APPROVED?.trim().toLowerCase() === "true",
    /** Brokerage, not a lender. Used in disclosures. */
    entityRole: "mortgage-broker" as const,
  },

  /**
   * States where the company may arrange mortgage loans, from
   * src/config/licensing.json (currently Florida only). Marketing copy, form
   * eligibility and disclosures all read this list; add a state there only
   * after its license is issued and verified.
   */
  licensedStates: licensingRecord.licensedStates.map((s): LicensedState => ({
    ...s,
    licenseNumber: fromRecord(s.licenseNumber),
  })),

  urls: {
    /** Canonical site URL used for metadata, sitemap and Open Graph. */
    site: env(process.env.NEXT_PUBLIC_SITE_URL),
    /** Secure third-party borrower application (e.g. LOS/POS portal). */
    borrowerApplication: env(process.env.NEXT_PUBLIC_BORROWER_APPLICATION_URL),
    /** Consultation scheduling link (e.g. Calendly). */
    scheduling: env(process.env.NEXT_PUBLIC_SCHEDULING_URL),
  },

  crm: {
    /** Which CRM receives leads. Server-side credentials live in non-public env vars. */
    provider: env(process.env.NEXT_PUBLIC_CRM_PROVIDER),
    /** Public form/embed identifier if the CRM uses one. Not a secret. */
    formId: env(process.env.NEXT_PUBLIC_CRM_FORM_ID),
  },

  social: {
    facebook: env(process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK),
    instagram: env(process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM),
    linkedin: env(process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN),
    youtube: env(process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE),
    x: env(process.env.NEXT_PUBLIC_SOCIAL_X),
  } satisfies SocialLinks,

  productCategories: [
    {
      id: "residential",
      name: "Residential Loans",
      href: "/residential-loans",
      summary:
        "Purchase and refinance options for primary residences, second homes, and investment properties, placed with wholesale lending partners.",
      published: true,
    },
    {
      id: "non-qm",
      name: "Non-QM Loans",
      href: "/non-qm",
      summary:
        "Alternative documentation options for self-employed borrowers, investors, and others whose income does not fit a traditional profile.",
      published: true,
    },
  ] satisfies ProductCategory[],

  brand: {
    tagline: "Built on Service. Driven by Valor.",
    borrowerMessage: "Your Home. Our Commitment.",
    loanOfficerMessage: "Your Growth. Our Commitment.",
    recruitmentMessage: "Discipline. Ambition. Opportunity.",
    positioning: "Veteran-Owned. Service-Driven. Growth-Focused.",
  },

  features: featureFlags,
} as const;

export type Company = typeof company;
