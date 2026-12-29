# Development Progress

## Phase 1: Project initialization and global architecture (complete, 2026-11-02)

**Done**

- Next.js 16.4 App Router project (TypeScript strict, Tailwind 4, ESLint flat config, Cache Components)
- shadcn/ui configuration and primitives (Button, Sheet, Separator); Lucide icons
- Directory structure per directive
- Central config: company, licensing, licensed states (FL only), URLs, CRM, social, products, brand messaging, feature flags
- Design tokens for the brand palette, AA-checked text tints, typography, reduced-motion support
- Global layout: skip link, sticky header with desktop nav + mobile sheet menu, primary "Get Started" CTA, footer with nav, brand lines, and draft compliance disclosures
- All 8 required routes + 4 legal/licensing routes scaffolded with metadata; 404 page; robots (noindex pre-launch); sitemap; placeholder favicon
- Unit tests (15) and browser smoke/accessibility test (12 routes x desktop + mobile)
- Tracking docs and `.env.example`

## Phase 1.1: Official logos (2026-11-02)

- Added the official logos supplied by Green Valor: horizontal (header, footer), stacked (social share image), GV mark (mobile menu, Apple touch icon), and the 64px favicon.
- Prepared files by trimming surrounding white space and making the white background transparent. Artwork and colors are unchanged; aspect ratios are enforced by a unit test.
- Reversed GV mark (white/gold on green tile) used in the footer and for the Apple touch icon.
- Default Open Graph image (`public/images/og-default.png`) applied to every page.

## Phase 2: Global layout and shared components (2026-11-02)

**Done**

- Typography scale utilities (`type-hero`, `type-page-title`, `type-section-title`, `type-card-title`, `type-eyebrow`, `type-lead`, `type-body`, `type-support`, `type-legal`). Cormorant Garamond + Inter, self-hosted via `next/font`.
- Semantic color tokens with a green-surface re-map (`.surface-inverse`). Every pairing is contrast-verified by unit test (`src/config/design-tokens.ts`). Gold text uses AA-safe tints; the focus ring adapts to the surface.
- Header: horizontal logo, nav (Home, Residential Loans, Non-QM Loans, Resources, About Us, Careers [emphasized], Contact), Get Started visible at every width. Desktop nav from 1280px; below that a hamburger drawer with focus trap, Escape to close, focus return, background scroll lock, and close-on-navigate.
- Footer: identity, brokerage description, all required links including the new Consumer Complaints page and NMLS Consumer Access. Contact, address, social and NMLS render only when configured. Equal Housing identification is gated behind `NEXT_PUBLIC_EQUAL_HOUSING_APPROVED`.
- Shared components: Header, Footer, MobileNavigation, PageHero, SectionHeading, CTAButton, CTASection, ServiceCard, FeatureCard, ValueCard, ProcessTimeline, FAQAccordion, FormField, FormStatus, LegalDisclaimer, SectionContainer, ResponsiveImage, Breadcrumbs (with BreadcrumbList JSON-LD).
- Motion: hero fade-in plus CSS scroll-driven section entrance (no JavaScript), all disabled under `prefers-reduced-motion`.
- Image system: local-only licensed photo registry with briefs (`src/content/images.ts`, `docs/IMAGE_LICENSES.md`). No photos yet.
- `/styleguide` component gallery, off by default (404) and never in the sitemap.
- All pages now use PageHero with breadcrumbs.

## Phase 3: Homepage (2026-11-02)

**Done:** all nine homepage sections (hero, Who We Are, Mortgage Solutions, Why Green Valor, How It Works, Borrower Education, Loan Officer Support, Recruitment, Final CTA). Copy lives in `src/content/home.ts`; page-specific components are in `src/components/home/`. ProcessTimeline gained optional step icons. Entrance motion is now movement-only. CTAButton labels wrap on narrow screens. Visual review and Lighthouse reports are in `docs/visual-review/`.

## Phase 4: Residential Loans page (2026-11-02)

**Done:** `/residential-loans` with the hero, the broker vs. lender role comparison, Conventional/FHA/VA program cards, an "Other Residential Options" panel that lists no products until a partner verifies them, purchase vs. refinance, what lenders generally review, six FAQs, and the CTA. Copy is in `src/content/residential.ts`. Reusable loan components are in `src/components/loans/` (they will be reused for Non-QM). `IconListItem` moved to `components/shared`. Review is in `docs/visual-review/RESIDENTIAL_REVIEW.md`.

## Phase 5: Non-QM page (2026-11-02)

**Done:** `/non-qm` with a green hero, the "What is Non-QM?" overview, Bank Statement / DSCR / 1099 program cards, an "Other alternative documentation options" panel that lists no products until verified, who may benefit, a Traditional vs. Non-QM comparison (table on desktop, stacked cards on mobile), a five-step process, six FAQs, and the CTA. Copy is in `src/content/non-qm.ts`. New: `components/loans/comparison-table.tsx` and the `lib/keep-together.tsx` no-wrap helper. Review is in `docs/visual-review/NON_QM_REVIEW.md`.

## Phase 6: Borrower Resources page (2026-11-02)

**Done:** `/resources` with a live mortgage payment calculator (`src/lib/mortgage.ts` and `components/resources/mortgage-calculator.tsx`), eight mortgage-basics accordions, two loan-option cards, a five-step process, a searchable and categorized FAQ (`components/resources/searchable-faq.tsx`), and the CTA. The calculator flag `NEXT_PUBLIC_FEATURE_CALCULATORS` now defaults to on, which also removes the homepage "Coming soon" badge. Review is in `docs/visual-review/RESOURCES_REVIEW.md`.

## Phase 7: About page (2026-11-02)

**Done:** `/about` with the hero, who we are, a prominent mission statement, five values, veteran-owned leadership (reversed GV mark, no military imagery), borrower and loan officer commitments, and the final CTA. Copy is in `src/content/about.ts`. The team section (`components/about/team-section.tsx`, data in `src/content/team.ts`) stays hidden until approved profiles are added. Review is in `docs/visual-review/ABOUT_REVIEW.md`.

## Phase 8: Careers & Recruitment page (2026-11-02)

**Done:** `/careers` with the green hero (reversed GV mark until a licensed workplace photo is added to the `careersHero` slot), four audience cards with the "military experience is welcome, but not required" note, three growth cards, the seven-value standard grid, two career pathways, the culture section, the recruitment inquiry form, the four-step process, and the final CTA. Copy is in `src/content/careers.ts`.

The form (`components/careers/recruitment-form.tsx`) posts to a dedicated endpoint, `POST /api/recruitment`, that is separate from any borrower flow. Validation is shared between client and server (`src/lib/recruitment/schema.ts`). Delivery (`src/lib/recruitment/deliver.ts`) goes to a signed webhook and/or email through Resend, configured with server-only variables (see DEPLOYMENT.md). With nothing configured the form says online inquiries are unavailable; it never shows a false success. There is no resume upload. The pathway CTAs link to `/careers?pathway=licensed#apply` and `?pathway=aspiring#apply`, which preselect the form. `NEXT_PUBLIC_FEATURE_CAREERS_APPLICATION` now defaults to on. Review is in `docs/visual-review/CAREERS_REVIEW.md`.

## Phase 9: Contact page (2026-11-02)

**Done:** `/contact` with the hero, verified contact information from company config (blank rows never render; the office address needs explicit approval), the general contact form, and the borrower and careers callouts. Copy is in `src/content/contact.ts`.

The form (`components/contact/contact-form.tsx`) posts to `POST /api/contact`. Validation is shared (`src/lib/contact/schema.ts`). Spam protection (`src/lib/contact/spam.ts`) uses a honeypot, a minimum fill time, optional Cloudflare Turnstile and duplicate suppression, with a per-IP rate limit. Delivery (`src/lib/contact/deliver.ts`) goes to a signed CRM webhook and/or Resend email, classified as `mortgage_inquiry` or `general_inquiry`, with optional separate mortgage inbox. "Career Opportunity" sends visitors to the Careers recruitment form. Shared request guards and delivery helpers now live in `src/lib/forms/`, and the recruitment endpoint uses them too. Review is in `docs/visual-review/CONTACT_REVIEW.md`.

## Phase 11: Legal, licensing and compliance (2026-11-02)

**Done:** `/licensing`, `/privacy-policy`, `/terms-of-use`, `/consumer-complaints` and `/accessibility`, replacing the placeholders. The old `/privacy`, `/terms` and `/complaints` URLs redirect permanently. Copy is in `src/content/legal/`; regulator details (Florida OFR, CFPB, NMLS Consumer Access) are in `src/content/regulators.ts` with their official sources and verification date. Pages are rendered by `components/legal/legal-document.tsx`.

**Publication guard:** `src/lib/release-blockers.mjs` defines the release blockers, and `src/config/compliance-approvals.json` records sign-offs (reviewer and date required). The rules are shared by the site (`src/lib/compliance.ts`), `next.config.ts` and `npm run launch:check`. While licensing is unverified or any sign-off is missing:

- every page shows a licensing notice;
- the site is never indexed;
- the ARIVE application button is hidden;
- the legal pages are labeled as drafts;
- a build with `NEXT_PUBLIC_ALLOW_INDEXING=true` fails.

COMPLIANCE_REVIEW.md now holds the page-by-page advertising review table (requirement, authority, page, status, required correction, reviewer, approval date). Review is in `docs/visual-review/LEGAL_REVIEW.md`.

## Phase 10: Get Started page (2026-11-02)

**Done:** `/get-started` with the hero, a four-step mortgage inquiry wizard and a "What to expect" panel. Copy is in `src/content/get-started.ts`. This is a lead intake form, not a loan application: it never asks for a Social Security number, date of birth, account numbers, tax returns, paystubs, a driver's license or a credit report, and the server rejects free text that looks like an SSN or account/card number.

The wizard (`components/get-started/inquiry-wizard.tsx`) has a progress indicator, Back/Next that keep every entry, per-step validation that focuses the first error, Florida preselected (any other state shows the Florida-only notice and blocks the step), dollar formatting, a leave-page warning while entries are unsaved, a 20-second timeout and in-flight guard against duplicate submissions. It posts to `POST /api/inquiry`, which validates on the server, checks the honeypot, fill time, optional Turnstile and rate limit, classifies the lead (goal, product interest, transaction, occupancy, follow-up window), then delivers to a signed CRM webhook and/or Resend email (`src/lib/inquiry/`). The approved confirmation appears only after the server accepts the inquiry. The "Start Your Secure Mortgage Application" button appears only when an https ARIVE URL is set in `NEXT_PUBLIC_BORROWER_APPLICATION_URL`. Spam helpers shared with Contact moved to `src/lib/forms/spam.ts`. Review is in `docs/visual-review/GET_STARTED_REVIEW.md`.

**Placeholders to remove before launch** (search `data-placeholder`)

- Decorative image panels (`data-placeholder="image"`) until licensed photography is added

## NMLS ID and geographic positioning update (2026-12-04)

**Done:** Company NMLS ID 2901122 is now set centrally in `src/config/licensing.json` (with the licensed-state list, initially Florida, and each state's license number). Footer, site-wide notice, Contact and Licensing show "Green Valor Lending LLC | NMLS #2901122". Marketing copy, page metadata and Open Graph descriptions no longer stress "Florida only"; eligibility statements, the service-area disclosure and the Get Started validation read the licensed-state list, so a new state is enabled by adding it there after its license is verified. The Florida license number is still not on file and state licensing is still unverified, so the publication guard stays on.

## Licensing recorded as verified (2026-12-03)

**Done:** Florida license MBR8803 recorded in `src/config/licensing.json`, and `licenseVerification` set to active on management's confirmation. The licensing notice is removed and the Licensing page shows the verified status. Indexing and public-launch builds still wait on counsel sign-offs.

## Phase 4: production backend and integrations (2026-12-29)

Microsoft 365 Graph email (client credentials, scoped Mail.Send), submission references and status records, idempotency, optional Redis store, CRM-ready interface (no CRM), ARIVE CTAs behind config, `/api/health`, security headers, alerts. Details: docs/BACKEND.md and docs/MICROSOFT_365_SETUP.md. Live Microsoft 365 and ARIVE tests wait on credentials and the URL.

## Needed from Green Valor

- Optional: SVG versions of the logos for the sharpest rendering
- Recruitment delivery: a recruiting CRM/ATS webhook URL, or a Resend account with a verified sending domain and the recruiting inbox
- Get Started delivery: a CRM webhook URL (`INQUIRY_WEBHOOK_URL`), or Resend plus a mortgage inbox (falls back to the Contact inboxes)
- ARIVE borrower application URL (the Get Started confirmation shows the application button only once it is set)
- Contact delivery: a CRM webhook URL, or Resend plus the general (and optional mortgage) inbox; optionally Turnstile keys
- Business hours, and whether the office address may be published
- Phone, email, recruiting email, office address (if publishing one)
- The company's NMLS Consumer Access profile URL, copied from the live site, if you want the site to link to it directly
- Counsel sign-off on each row of the COMPLIANCE_REVIEW.md table, and a decision on whether inquiry forms may run before licensing
- Borrower application URL, scheduling URL, CRM choice
- Social media URLs
- Licensed photography for the slots in docs/IMAGE_LICENSES.md, or approval to purchase stock (my build environment cannot reach stock photo sites)
- Compliance approval of Equal Housing Opportunity wording and logo, plus the official EHO logo file
- Compliance counsel review of disclosures (see COMPLIANCE_REVIEW.md)

## Next phases (proposed)

- **Phase 4:** Residential Loans, Non-QM, Resources
- **Phase 5:** About, Careers, Contact, Get Started; forms + CRM integration
- **Phase 6:** Legal page content, calculators (illustrative, no rates), final QA, launch prep
