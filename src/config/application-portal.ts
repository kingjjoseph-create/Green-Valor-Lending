/**
 * Central configuration for the ARIVE secure borrower application portal.
 * The website never takes mortgage applications itself: borrowers continue to
 * ARIVE for the application, documents and disclosures.
 *
 * - NEXT_PUBLIC_ARIVE_APPLICATION_URL: the approved, official ARIVE borrower
 *   application link for Green Valor (https only). The older name
 *   NEXT_PUBLIC_BORROWER_APPLICATION_URL still works.
 * - NEXT_PUBLIC_ARIVE_PORTAL_NAME: name shown next to the links (default below).
 * - NEXT_PUBLIC_ARIVE_PORTAL_ENABLED: "false" hides every application link.
 *
 * No ARIVE API, embedded launcher or lead sync is used: none has been
 * confirmed for this account. Values are inlined at build time (redeploy after changing).
 */
const val = (v: string | undefined) => (v && v.trim() !== "" ? v.trim() : null);

export const applicationPortal = {
  provider: "ARIVE" as const,
  displayName: val(process.env.NEXT_PUBLIC_ARIVE_PORTAL_NAME) ?? "ARIVE secure borrower portal",
  url:
    val(process.env.NEXT_PUBLIC_ARIVE_APPLICATION_URL) ??
    val(process.env.NEXT_PUBLIC_BORROWER_APPLICATION_URL),
  enabled: process.env.NEXT_PUBLIC_ARIVE_PORTAL_ENABLED?.trim().toLowerCase() !== "false",
};
