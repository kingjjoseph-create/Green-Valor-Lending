/**
 * Contact-form spam helpers. The generic pieces live in @/lib/forms/spam.
 * Duplicate suppression is handled by the shared submission store
 * (@/lib/submissions/process).
 */
import { fillTimeOk, hashParts, verifyTurnstile } from "@/lib/forms/spam";
import { setSubmissionStore } from "@/lib/submissions/store";
import type { ContactInquiry } from "./schema";

export { fillTimeOk, verifyTurnstile };

export const fingerprint = (i: ContactInquiry) =>
  hashParts([i.email, i.reason, i.message.toLowerCase().replace(/\s+/g, " ")]);

/** Test hook: start with an empty submission store (forgets earlier duplicates). */
export const resetDuplicates = () => setSubmissionStore(null);
