import { randomBytes } from "node:crypto";

/** Crockford base32 without I, L, O, U, so references read clearly over the phone. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Internal submission reference, e.g. "GVL-20261229-7K3QX9MD". Random, not guessable, no personal data. */
export function newSubmissionReference(now = new Date(), bytes: Uint8Array = randomBytes(8)): string {
  const day = now.toISOString().slice(0, 10).replace(/-/g, "");
  const code = Array.from(bytes, (b) => ALPHABET[b % 32]).join("");
  return `GVL-${day}-${code}`;
}

export const REFERENCE_PATTERN = /^GVL-\d{8}-[0-9A-HJKMNP-TV-Z]{8}$/;
