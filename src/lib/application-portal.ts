import { applicationPortal } from "@/config/application-portal";
import { licenseVerified } from "@/lib/compliance";

/** True for an https URL with a host and no embedded credentials. */
export function isSafePortalUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.length > 0 && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Whether the URL is on an ARIVE domain (a warning in the health check, not a block). */
export function isAriveHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "arive.com" || host.endsWith(".arive.com");
  } catch {
    return false;
  }
}

/**
 * The application link to show, or null. Shown only when the portal is
 * enabled, the URL is a safe https link, and licensing is verified: no
 * mortgage applications are taken before then.
 */
export function getApplicationUrl(portal = applicationPortal, licensed = licenseVerified): string | null {
  if (!portal.enabled || !licensed || !isSafePortalUrl(portal.url)) return null;
  return portal.url;
}
