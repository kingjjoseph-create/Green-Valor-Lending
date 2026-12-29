import { json } from "@/lib/forms/request";
import { cleanIdempotencyKey, type SubmissionResult } from "./process";

/** One key per form fill, from the Idempotency-Key header or the body. */
export function idempotencyKeyOf(request: Request, body: Record<string, unknown>): string | null {
  return (
    cleanIdempotencyKey(request.headers.get("idempotency-key")) ?? cleanIdempotencyKey(body.idempotencyKey)
  );
}

/** Authoritative response: success only when a channel accepted the submission. */
export function submissionResponse(result: SubmissionResult) {
  if (!result.ok) return json({ ok: false, error: result.error, reference: result.reference }, 502);
  return json(
    { ok: true, reference: result.reference, ...(result.duplicate ? { duplicate: true } : {}) },
    200,
  );
}
