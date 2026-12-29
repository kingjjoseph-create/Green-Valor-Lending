/**
 * CRM-ready boundary. No CRM is selected yet (GoHighLevel is deliberately not
 * implemented), so getCrmAdapter() returns null and every submission records
 * crmStatus "not_configured". To add a CRM later, implement CrmAdapter in its
 * own module, return it from getCrmAdapter() when CRM_ENABLED=true and its
 * credentials are set, and the submission pipeline will call it.
 */
import type { SubmissionCategory } from "./types";

/** The minimum a CRM needs. No financial details, no free-text notes. */
export type CrmLead = {
  reference: string;
  category: SubmissionCategory;
  sourcePage: string;
  createdAt: string;
  contact: { fullName: string; email: string; phone: string };
  /** General financing goal (mortgage inquiries) or inquiry type / career pathway. */
  interest: string | null;
  smsConsent: { granted: boolean; consentVersion: string | null };
};

export interface CrmAdapter {
  readonly name: string;
  /** Create or update the lead. Must be idempotent on lead.reference. */
  upsertLead(lead: CrmLead): Promise<void>;
}

export type CrmStatus = "not_configured" | "synced" | "failed";

export function crmEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.CRM_ENABLED?.trim().toLowerCase() === "true";
}

/** No CRM adapter exists yet. Returns null even when CRM_ENABLED=true (reported by the health check). */
export function getCrmAdapter(): CrmAdapter | null {
  return null;
}
