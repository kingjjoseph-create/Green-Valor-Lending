import { MessageSquareText } from "lucide-react";

import {
  contactFormNote,
  privacyContent as c,
  smsPrivacyStatement,
  smsStatementTitle,
} from "@/content/legal/privacy";
import { PageHero } from "@/components/layout/page-hero";
import { SectionContainer } from "@/components/layout/section-container";
import { LegalDocument } from "@/components/legal/legal-document";
import { ContactDetails } from "@/components/legal/contact-details";
import { RichText } from "@/components/legal/rich-text";
import { legalContentApprovedOn } from "@/lib/compliance";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({ title: c.title, description: c.description, path: "/privacy-policy" });

/** The required SMS privacy statement, kept prominent at the top of the policy. */
function SmsPrivacyStatement() {
  return (
    <aside
      aria-labelledby="sms-privacy-statement-heading"
      data-testid="sms-privacy-statement"
      className="mt-8 flex gap-4 rounded-lg border-l-4 border-gv-green bg-surface-alt p-5 sm:p-6"
    >
      <MessageSquareText className="mt-1 size-6 shrink-0 text-gv-green" aria-hidden="true" />
      <div>
        <h2 id="sms-privacy-statement-heading" className="type-card-title">
          {smsStatementTitle}
        </h2>
        <p className="mt-2 max-w-3xl type-body text-foreground/90">
          <RichText text={smsPrivacyStatement} />
        </p>
        <p className="mt-2 type-support">
          <a href="#sms" className="font-semibold text-gv-green underline underline-offset-2">
            Read the full SMS section
          </a>
        </p>
      </div>
    </aside>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <>
      <PageHero
        breadcrumbs={[{ title: c.title, href: "/privacy-policy" }]}
        eyebrow={c.eyebrow}
        title={c.title}
        description={c.description}
      />
      <SectionContainer spacing="compact" reveal={false}>
        <LegalDocument
          sections={c.sections}
          approvedOn={legalContentApprovedOn}
          draftNote={c.draftNote}
          intro={<SmsPrivacyStatement />}
          slots={{
            contact: (
              <>
                <ContactDetails />
                <p>
                  <RichText text={contactFormNote} />
                </p>
              </>
            ),
          }}
        />
      </SectionContainer>
    </>
  );
}
