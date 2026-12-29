import Link from "next/link";

import { smsConsentEnabled, smsConsentText, type SmsConsentKind } from "@/lib/forms/sms-consent";

type SmsConsentFieldProps = {
  id: string;
  kind: SmsConsentKind;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
};

/**
 * Optional, unchecked text message opt-in, kept separate from the required
 * contact acknowledgment. Renders nothing while the SMS program is off.
 */
export function SmsConsentField({ id, kind, checked, onChange, disabled, className }: SmsConsentFieldProps) {
  if (!smsConsentEnabled()) return null;
  return (
    <div
      className={`rounded-lg border border-border bg-white p-5 sm:p-6 ${className ?? ""}`}
      data-testid="sms-consent"
    >
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
        <input
          id={id}
          name="smsConsent"
          type="checkbox"
          checked={checked}
          onChange={(ev) => onChange(ev.target.checked)}
          disabled={disabled}
          className="mt-1 size-5 shrink-0 accent-gv-green"
        />
        <span className="type-support text-gv-charcoal">
          <span className="font-semibold">Text messages (optional).</span> {smsConsentText(kind)} See our{" "}
          <Link
            href="/privacy-policy#sms"
            className="font-semibold text-gv-green underline underline-offset-2"
          >
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms-of-use#sms" className="font-semibold text-gv-green underline underline-offset-2">
            text message terms
          </Link>
          .
        </span>
      </label>
    </div>
  );
}
