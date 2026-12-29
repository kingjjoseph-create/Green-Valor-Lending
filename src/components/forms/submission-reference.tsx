"use client";

import * as React from "react";

const PATTERN = /^GVL-\d{8}-[0-9A-HJKMNP-TV-Z]{8}$/;

function newKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * A per-form-fill key so a resend after a network error is not processed
 * twice. Created on first use (in the submit handler), never during render.
 */
export function useIdempotencyKey(): () => string {
  const key = React.useRef<string | null>(null);
  return React.useCallback(() => (key.current ??= newKey()), []);
}

/** Reads the server's submission reference, ignoring anything malformed. */
export const referenceFrom = (body: { reference?: unknown }) =>
  typeof body.reference === "string" && PATTERN.test(body.reference) ? body.reference : null;

/** "Your reference number is GVL-…" line for confirmations. */
export function SubmissionReference({ reference }: { reference: string | null }) {
  if (!reference) return null;
  return (
    <p className="mt-3 type-support text-gv-charcoal" data-testid="submission-reference">
      Your reference number is <strong className="font-semibold tracking-wide">{reference}</strong>. Mention
      it if you contact us about this inquiry.
    </p>
  );
}
