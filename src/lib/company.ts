import { company, type PostalAddress, type SocialLinks } from "@/config/company";

/** True when a config value is present and safe to render publicly. */
export function hasValue<T>(value: T | null | undefined): value is T {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
}

/** Format a US phone number for display, e.g. "(555) 555-0100". Returns input if not 10 digits. */
export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  if (digits.length !== 10) return raw;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

export function phoneHref(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return `tel:+${digits.length === 10 ? `1${digits}` : digits}`;
}

export function formatAddress(address: PostalAddress): string[] {
  return [
    [address.street, address.suite].filter(Boolean).join(", "),
    `${address.city}, ${address.state} ${address.postalCode}`,
  ];
}

export type ContactChannel = { type: "phone" | "email"; label: string; href: string };

/** Only the contact channels that are actually configured. */
export function getContactChannels(): ContactChannel[] {
  const channels: ContactChannel[] = [];
  if (hasValue(company.phone)) {
    channels.push({ type: "phone", label: formatPhone(company.phone), href: phoneHref(company.phone) });
  }
  if (hasValue(company.email)) {
    channels.push({ type: "email", label: company.email, href: `mailto:${company.email}` });
  }
  return channels;
}

/** Social links that are configured, in display order. */
export function getSocialLinks(): { network: keyof SocialLinks; href: string }[] {
  return (Object.entries(company.social) as [keyof SocialLinks, string | null][])
    .filter((entry): entry is [keyof SocialLinks, string] => hasValue(entry[1]))
    .map(([network, href]) => ({ network, href }));
}

/** The company NMLS ID if it is a real numeric ID, else null. Never a placeholder such as "Pending". */
export function getNmlsId(): string | null {
  const id = company.licensing.nmlsId;
  return hasValue(id) && /^\d{1,12}$/.test(id.trim()) ? id.trim() : null;
}

/** "NMLS #2901122" for footers and disclosures, or null if no valid ID is configured. */
export function getNmlsLine(): string | null {
  const id = getNmlsId();
  return id ? `NMLS #${id}` : null;
}

/** "Green Valor Lending LLC | NMLS #2901122" (legal name alone if no valid ID). */
export function getCompanyIdentificationLine(): string {
  const nmls = getNmlsLine();
  return nmls ? `${company.legalName} | ${nmls}` : company.legalName;
}

/** The company's NMLS Consumer Access page if a verified one is configured, else the official search page. */
export function getNmlsConsumerAccessUrl(): string {
  return company.licensing.nmlsConsumerAccessProfileUrl ?? company.licensing.nmlsConsumerAccessUrl;
}

export function getServiceStateNames(): string[] {
  return company.licensedStates.map((s) => s.name);
}

/** USPS codes of the states where the company may arrange loans (from src/config/licensing.json). */
export function getServiceStateCodes(): string[] {
  return company.licensedStates.map((s) => s.code);
}

/** True when a property in this state can be served under the verified licensed-state list. */
export function isServiceState(code: string): boolean {
  return getServiceStateCodes().includes(code.trim().toUpperCase());
}

/** "Florida", "Florida and Georgia", "Florida, Georgia, and Texas". */
export function formatList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

/** Human-readable list of service states, e.g. "Florida". */
export function getServiceAreaText(): string {
  return formatList(getServiceStateNames());
}

export function getPublishedProducts() {
  return company.productCategories.filter((p) => p.published);
}

/**
 * Absolute site URL for metadata (canonical URLs, sitemap, Open Graph):
 * NEXT_PUBLIC_SITE_URL if set, else the public website in src/config/contact.json.
 */
export function getSiteUrl(): URL {
  if (hasValue(company.urls.site)) return new URL(company.urls.site);
  if (hasValue(company.website)) return new URL(company.website);
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return new URL(`https://${vercel}`);
  return new URL("http://localhost:3000");
}
