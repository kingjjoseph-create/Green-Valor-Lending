import { smsTermsContent as c } from "@/content/legal/sms-terms";
import { PageHero } from "@/components/layout/page-hero";
import { SectionContainer } from "@/components/layout/section-container";
import { LegalDocument } from "@/components/legal/legal-document";
import { ContactDetails } from "@/components/legal/contact-details";
import { legalContentApprovedOn } from "@/lib/compliance";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({ title: c.title, description: c.description, path: "/sms-terms" });

export default function SmsTermsPage() {
  return (
    <>
      <PageHero
        breadcrumbs={[{ title: c.title, href: "/sms-terms" }]}
        eyebrow={c.eyebrow}
        title={c.title}
        description="Terms for text messages from Green Valor Lending LLC."
      />
      <SectionContainer spacing="compact" reveal={false}>
        <LegalDocument
          sections={c.sections}
          approvedOn={legalContentApprovedOn}
          draftNote={c.draftNote}
          slots={{ company: <ContactDetails /> }}
        />
      </SectionContainer>
    </>
  );
}
