import { ExternalLink, LockKeyhole } from "lucide-react";

import { applicationPortal } from "@/config/application-portal";
import { CTAButton } from "@/components/shared/cta-button";
import { getApplicationUrl } from "@/lib/application-portal";
import { cn } from "@/lib/utils";

export type ApplicationLabel =
  "Start Secure Application" | "Continue to Mortgage Application" | "Apply Securely";

/** Button to the ARIVE application. Renders nothing until a valid portal URL is configured. */
export function SecureApplicationButton({
  label,
  variant = "outline",
  className,
}: {
  label: ApplicationLabel;
  variant?: "accent" | "outline" | "default" | "inverse" | "outlineInverse";
  className?: string;
}) {
  const url = getApplicationUrl();
  if (!url) return null;
  return (
    <span className={cn("inline-flex", className)} data-testid="secure-application">
      <CTAButton href={url} variant={variant}>
        {label}
      </CTAButton>
    </span>
  );
}

/** Inline text link to the ARIVE application, with a short "continues to ARIVE" note. */
export function SecureApplicationLink({
  lead,
  label,
  className,
  tone = "default",
}: {
  lead?: string;
  label: ApplicationLabel;
  className?: string;
  tone?: "default" | "inverse";
}) {
  const url = getApplicationUrl();
  if (!url) return null;
  return (
    <p
      className={cn(
        "type-support",
        tone === "inverse" ? "text-white/90" : "text-muted-foreground",
        className,
      )}
      data-testid="secure-application"
    >
      <LockKeyhole className="mr-1.5 inline size-4 align-[-0.125em]" aria-hidden="true" />
      {lead ? `${lead} ` : null}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "inline-flex items-center gap-1 rounded-sm font-semibold underline underline-offset-4",
          tone === "inverse"
            ? "text-white decoration-gv-gold hover:decoration-white"
            : "text-gv-green decoration-gv-gold",
        )}
      >
        {label}
        <ExternalLink className="size-3.5" aria-hidden="true" />
        <span className="sr-only">(opens the {applicationPortal.displayName} in a new tab)</span>
      </a>
    </p>
  );
}
