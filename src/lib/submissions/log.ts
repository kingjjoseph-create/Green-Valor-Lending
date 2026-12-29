/**
 * Structured, privacy-safe server logs for submissions. Only references,
 * categories, channel names and error codes: never names, contact details,
 * message text, tokens or secrets. Vercel log alerts / drains can match on
 * the "event" field (see docs/BACKEND.md).
 */
export type SubmissionLogEvent =
  | "submission.accepted"
  | "submission.delivery_failed"
  | "submission.channel_failed"
  | "submission.duplicate"
  | "submission.store_error"
  | "submission.alert_failed";

export function logSubmission(
  event: SubmissionLogEvent,
  fields: Record<string, string | number | boolean | null>,
) {
  const line = JSON.stringify({ event, ...fields });
  if (event === "submission.accepted" || event === "submission.duplicate") console.info(line);
  else console.error(line);
}
