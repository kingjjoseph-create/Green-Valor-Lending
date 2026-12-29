export type SubmissionCategory = "mortgage_inquiry" | "general_inquiry" | "recruitment";

/** What a channel reported. "accepted" means the provider took the message; it is not proof of delivery. */
export type ChannelStatus = "accepted" | "failed" | "not_configured";

/** Privacy-conscious status record: no names, emails, phone numbers or message text. */
export type SubmissionStatus = {
  reference: string;
  category: SubmissionCategory;
  sourcePage: string;
  submittedAt: string;
  acceptance: "accepted" | "rejected_delivery_failed";
  emailNotification: ChannelStatus;
  webhook: ChannelStatus;
  crmSync: "not_configured" | "synced" | "failed";
  smsConsent: boolean;
  /** Safe error codes only (e.g. "microsoft365:forbidden"). */
  errors: string[];
};
