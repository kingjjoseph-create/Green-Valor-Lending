/**
 * Shared submission pipeline for /api/inquiry, /api/contact and /api/recruitment
 * (server only). Runs after validation and spam checks:
 *
 * 1. Idempotency: the same Idempotency-Key (one per form fill) or the same
 *    content fingerprint within the window returns the original reference
 *    without notifying twice.
 * 2. Issues a submission reference and timestamp.
 * 3. Runs every configured channel (Microsoft 365 email, Resend email, signed
 *    webhook). Accepted only when at least one channel accepted the record.
 * 4. Records a privacy-safe status (store.ts), logs, and alerts on failure.
 *
 * The caller returns { ok: true, reference } only when accepted.
 */
import { getCrmAdapter, type CrmLead } from "./crm";
import { sendDeliveryFailureAlert } from "./alerts";
import { logSubmission } from "./log";
import { newSubmissionReference } from "./reference";
import { getSubmissionStore, type SubmissionStore } from "./store";
import type { ChannelStatus, SubmissionCategory, SubmissionStatus } from "./types";

export type ChannelKind = "email" | "webhook";
export type Channel = { name: string; kind: ChannelKind; run: () => Promise<void> };

export type SubmissionInput = {
  category: SubmissionCategory;
  sourcePage: string;
  /** Client-supplied key, one per form fill (Idempotency-Key header or body field). */
  idempotencyKey: string | null;
  /** Content hash of the validated submission. */
  fingerprint: string;
  smsConsent: boolean;
  /** Build the channels once the reference and timestamp exist. */
  channels: (reference: string, submittedAt: Date) => Channel[];
  crmLead: (reference: string, submittedAt: Date) => CrmLead;
};

export type SubmissionResult =
  | { ok: true; reference: string; duplicate: boolean }
  | { ok: false; reference: string; error: "delivery_failed" };

const IDEMPOTENCY_TTL_S = 24 * 60 * 60;
const FINGERPRINT_TTL_S = 10 * 60;
const STATUS_TTL_S = 90 * 24 * 60 * 60;

const KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
/** Accept only well-formed keys; anything else is ignored. */
export const cleanIdempotencyKey = (v: unknown) => (typeof v === "string" && KEY_PATTERN.test(v) ? v : null);

async function safely<T>(reference: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    logSubmission("submission.store_error", { reference });
    return fallback;
  }
}

function errorCode(name: string, reason: unknown): string {
  const code = (reason as { code?: string })?.code;
  return `${name}:${typeof code === "string" ? code : "error"}`;
}

export async function processSubmission(
  input: SubmissionInput,
  store: SubmissionStore = getSubmissionStore(),
  now: () => Date = () => new Date(),
): Promise<SubmissionResult> {
  const keys = [
    ...(input.idempotencyKey ? [`idem:${input.category}:${input.idempotencyKey}`] : []),
    `fp:${input.category}:${input.fingerprint}`,
  ];
  for (const key of keys) {
    const existing = await safely("-", () => store.getReference(key), null);
    if (existing) {
      logSubmission("submission.duplicate", { reference: existing, category: input.category });
      return { ok: true, reference: existing, duplicate: true };
    }
  }

  const submittedAt = now();
  const reference = newSubmissionReference(submittedAt);
  const channels = input.channels(reference, submittedAt);
  const results = await Promise.allSettled(channels.map((c) => c.run()));

  const errors: string[] = [];
  const statusOf = (kind: ChannelKind): ChannelStatus => {
    const mine = channels.map((c, i) => ({ c, r: results[i]! })).filter(({ c }) => c.kind === kind);
    if (mine.length === 0) return "not_configured";
    return mine.some(({ r }) => r.status === "fulfilled") ? "accepted" : "failed";
  };
  channels.forEach((c, i) => {
    const r = results[i]!;
    if (r.status === "rejected") {
      const code = errorCode(c.name, r.reason);
      errors.push(code);
      logSubmission("submission.channel_failed", {
        reference,
        category: input.category,
        channel: c.name,
        code,
      });
    }
  });
  const accepted = results.some((r) => r.status === "fulfilled");

  // A CRM adapter does not exist yet; this stays "not_configured" until one is added.
  let crmSync: SubmissionStatus["crmSync"] = "not_configured";
  const crm = getCrmAdapter();
  if (accepted && crm) {
    try {
      await crm.upsertLead(input.crmLead(reference, submittedAt));
      crmSync = "synced";
    } catch (err) {
      crmSync = "failed";
      errors.push(errorCode(`crm-${crm.name}`, err));
    }
  }

  const status: SubmissionStatus = {
    reference,
    category: input.category,
    sourcePage: input.sourcePage,
    submittedAt: submittedAt.toISOString(),
    acceptance: accepted ? "accepted" : "rejected_delivery_failed",
    emailNotification: statusOf("email"),
    webhook: statusOf("webhook"),
    crmSync,
    smsConsent: input.smsConsent,
    errors,
  };
  await safely(reference, () => store.saveStatus(status, STATUS_TTL_S), undefined);

  if (!accepted) {
    logSubmission("submission.delivery_failed", {
      reference,
      category: input.category,
      errors: errors.join(",") || "no_channels",
    });
    await sendDeliveryFailureAlert({ reference, category: input.category, errors });
    return { ok: false, reference, error: "delivery_failed" };
  }

  for (const key of keys)
    await safely(
      reference,
      () =>
        store.rememberReference(
          key,
          reference,
          key.startsWith("idem:") ? IDEMPOTENCY_TTL_S : FINGERPRINT_TTL_S,
        ),
      undefined,
    );
  logSubmission("submission.accepted", {
    reference,
    category: input.category,
    email: status.emailNotification,
    webhook: status.webhook,
    crm: crmSync,
  });
  return { ok: true, reference, duplicate: false };
}
