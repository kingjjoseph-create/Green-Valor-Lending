/**
 * Delivery-failure alert (server only). When OPS_ALERT_WEBHOOK_URL is set
 * (for example a Microsoft Teams "Workflows" webhook), a failed submission
 * posts a short notice with the reference, category and error codes, never
 * the visitor's details. Alerts are best effort.
 */
import { logSubmission } from "./log";
import type { SubmissionCategory } from "./types";

export type Fetch = typeof fetch;

export async function sendDeliveryFailureAlert(
  a: { reference: string; category: SubmissionCategory; errors: string[] },
  env: NodeJS.ProcessEnv = process.env,
  f: Fetch = fetch,
) {
  const url = env.OPS_ALERT_WEBHOOK_URL?.trim();
  if (!url) return;
  try {
    const res = await f(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `Green Valor website: a ${a.category.replace(/_/g, " ")} could not be delivered (reference ${a.reference}; ${a.errors.join(", ") || "unknown error"}). The visitor was told to try again or call. Check the Vercel logs.`,
        reference: a.reference,
        category: a.category,
        errors: a.errors,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(String(res.status));
  } catch {
    logSubmission("submission.alert_failed", { reference: a.reference });
  }
}
