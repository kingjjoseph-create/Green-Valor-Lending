import { Globe, Mail, Phone } from "lucide-react";

import { company } from "@/config/company";
import { formatAddress, getContactChannels, getNmlsLine } from "@/lib/company";

/** Verified company contact details from config. Renders nothing when none are published. */
export function ContactDetails() {
  const channels = getContactChannels();
  const address = company.address ? formatAddress(company.address) : null;
  if (channels.length === 0 && !address) return null;
  const nmls = getNmlsLine();
  const website = company.website;
  return (
    <address className="space-y-2 not-italic" data-testid="company-contact-details">
      <p className="font-semibold">{company.legalName}</p>
      {nmls && <p data-testid="contact-details-nmls">{nmls}</p>}
      {channels.map((ch) => {
        const Icon = ch.type === "phone" ? Phone : Mail;
        return (
          <p key={ch.type} className="flex items-center gap-2">
            <Icon className="size-4 text-gv-gold-deep" aria-hidden="true" />
            <span className="sr-only">{ch.type === "phone" ? "Phone: " : "Email: "}</span>
            <a href={ch.href} className="font-semibold text-gv-green underline underline-offset-2">
              {ch.label}
            </a>
          </p>
        );
      })}
      {website && (
        <p className="flex items-center gap-2">
          <Globe className="size-4 text-gv-gold-deep" aria-hidden="true" />
          <span className="sr-only">Website: </span>
          <a href={website} className="font-semibold text-gv-green underline underline-offset-2">
            {website.replace(/^https?:\/\//, "")}
          </a>
        </p>
      )}
      {address?.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </address>
  );
}
