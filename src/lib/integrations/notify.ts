/**
 * Builds the email notification channels for a submission (server only):
 * Microsoft 365 (Microsoft Graph) when configured, otherwise Resend if configured.
 * Recipients come from each form's existing *_EMAIL_TO settings, which fall
 * back to info@greenvalorlending.com.
 */
import { sendResendEmail, type Fetch } from "@/lib/forms/delivery";
import type { Channel } from "@/lib/submissions/process";
import { readMicrosoft365Config, sendMicrosoft365Mail, type Microsoft365ConfigResult } from "./microsoft365";

export type RenderedEmail = { subject: string; text: string; html: string };

export type EmailChannelConfig = {
  microsoft365: Microsoft365ConfigResult;
  resendApiKey: string | null;
  resendFrom: string | null;
  to: string | null;
};

export const readMicrosoft365 = (env: NodeJS.ProcessEnv = process.env) => readMicrosoft365Config(env);

export function emailChannelsConfigured(c: EmailChannelConfig): boolean {
  return Boolean(c.to) && (c.microsoft365.status === "configured" || Boolean(c.resendApiKey && c.resendFrom));
}

export function emailChannels(
  c: EmailChannelConfig,
  email: RenderedEmail,
  replyTo: string | null,
  f: Fetch = fetch,
): Channel[] {
  const channels: Channel[] = [];
  if (!c.to) return channels;
  const to = c.to;
  if (c.microsoft365.status === "configured") {
    const ms = c.microsoft365.config;
    channels.push({
      name: "microsoft365",
      kind: "email",
      run: async () => {
        await sendMicrosoft365Mail(ms, { to: [to], replyTo, ...email }, f);
      },
    });
  }
  // Resend is used only when Microsoft 365 is not configured, so one notification goes out.
  else if (c.resendApiKey && c.resendFrom) {
    const apiKey = c.resendApiKey;
    const from = c.resendFrom;
    channels.push({
      name: "resend",
      kind: "email",
      run: () => sendResendEmail({ apiKey, from, to, replyTo: replyTo ?? to, ...email }, f),
    });
  }
  return channels;
}
