import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { accessibilityContent } from "@/content/legal/accessibility";
import { privacyContent, smsPrivacyStatement } from "@/content/legal/privacy";
import { smsTermsContent } from "@/content/legal/sms-terms";
import { termsContent } from "@/content/legal/terms";
import type { LegalPageContent } from "@/content/legal/types";
import { cfpb, floridaOfr, nmlsConsumerAccessService } from "@/content/regulators";
import { plainText } from "@/components/legal/rich-text";
import { LicensingNotice } from "@/components/layout/licensing-notice";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.doUnmock("@/config/licensing.json");
  vi.resetModules();
});

/** Swap in a different licensing record for one test. */
function mockLicensing(record: Record<string, unknown>) {
  vi.doMock("@/config/licensing.json", async (importOriginal) => {
    const actual = (await importOriginal<{ default: Record<string, unknown> }>()).default;
    return { default: { ...actual, ...record } };
  });
}

const textOf = (c: LegalPageContent) =>
  c.sections
    .flatMap((s) => [s.heading, ...s.body.flat()])
    .map(plainText)
    .join("\n");

const OFFICIAL_HOSTS = ["flofr.gov", "www.consumerfinance.gov", "www.nmlsconsumeraccess.org"];

async function renderRoute(route: string, env: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.resetModules();
  const { default: Page } = await import(`@/app${route}/page`);
  render(<Page />);
}

describe("legal pages", () => {
  it.each(["/licensing", "/terms-of-use", "/consumer-complaints", "/accessibility"])(
    "%s has an h1, no phase placeholder, and a draft banner until counsel approves",
    async (route) => {
      await renderRoute(route);
      expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
      expect(document.querySelector("[data-placeholder]")).toBeNull();
      expect(screen.getByTestId("legal-draft-banner").textContent).toMatch(/Draft for legal review/);
    },
  );

  it.each(["/privacy-policy", "/sms-terms"])(
    "%s is published without the draft banner, effective December 29, 2026, at management's request",
    async (route) => {
      await renderRoute(route);
      expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
      expect(screen.queryByTestId("legal-draft-banner")).toBeNull();
      expect(screen.getByText("Effective December 29, 2026")).toBeTruthy();
    },
  );

  it("links only to official regulator sites over https", async () => {
    for (const route of ["/licensing", "/consumer-complaints"]) {
      cleanup();
      await renderRoute(route);
      const external = [...document.querySelectorAll<HTMLAnchorElement>("a[target=_blank]")];
      expect(external.length).toBeGreaterThan(0);
      for (const a of external) {
        const url = new URL(a.href);
        expect(url.protocol).toBe("https:");
        expect(OFFICIAL_HOSTS).toContain(url.host);
        expect(a.rel).toMatch(/noopener/);
      }
    }
  });
});

describe("Licensing page", () => {
  it("shows the NMLS ID, the Florida license number and a verified status in separate rows", async () => {
    await renderRoute("/licensing");
    const table = screen.getByTestId("licensing-table");
    expect(within(table).getByText("Green Valor Lending LLC")).toBeTruthy();
    expect(within(table).getByText("Wholesale Mortgage Brokerage")).toBeTruthy();
    expect(within(table).getByText("2901122")).toBeTruthy();
    expect(within(table).getByText("Florida")).toBeTruthy();
    const flRow = within(table).getByText("Florida mortgage broker license number").closest("tr")!;
    expect(flRow.textContent).toContain("MBR8803");
    expect(flRow.textContent).not.toContain("2901122");
    expect(within(table).getByText(/^Active \(verified December 3, 2026\)$/)).toBeTruthy();
    const status = screen.getByTestId("license-verified").textContent ?? "";
    expect(status).toMatch(/licensed mortgage broker in Florida/);
    expect(screen.queryByTestId("license-pending")).toBeNull();
  });

  it("does not show a license as verified when its number is missing", async () => {
    mockLicensing({
      licensedStates: [
        {
          code: "FL",
          name: "Florida",
          licenseNumber: null,
          regulator: "Florida Office of Financial Regulation",
        },
      ],
    });
    await renderRoute("/licensing");
    const table = screen.getByTestId("licensing-table");
    expect(within(table).getByText("Not yet on file; being verified")).toBeTruthy();
    expect(within(table).getByText("Not yet verified")).toBeTruthy();
    expect(screen.getByTestId("license-pending").textContent).toMatch(
      /NMLS ID is not by itself a state license/,
    );
  });

  it("never prints a placeholder such as 'Pending' as an NMLS ID", async () => {
    mockLicensing({ nmlsId: "Pending" });
    await renderRoute("/licensing");
    expect(within(screen.getByTestId("licensing-table")).getByText("Not yet issued")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/NMLS #\s*Pending/i);
  });

  it("links the NMLS Consumer Access search page, never an invented detail page", async () => {
    await renderRoute("/licensing");
    const hrefs = [...document.querySelectorAll<HTMLAnchorElement>("a")].map((a) => a.href);
    const nmls = hrefs.filter((h) => h.includes("nmlsconsumeraccess"));
    expect(nmls).toEqual(["https://www.nmlsconsumeraccess.org/"]);
  });
});

describe("Consumer Complaints page", () => {
  it("lists the Florida OFR and CFPB complaint channels from official sources", async () => {
    await renderRoute("/consumer-complaints");
    const ofr = screen.getByTestId("regulator-ofr");
    expect(
      within(ofr)
        .getByRole("link", { name: /Submit a complaint to the Florida OFR/ })
        .getAttribute("href"),
    ).toBe(floridaOfr.complaintUrl);
    expect(ofr.textContent).toContain("(850) 487-9687");
    expect(ofr.textContent).toContain("200 E. Gaines Street, Tallahassee, FL 32399");
    const c = screen.getByTestId("regulator-cfpb");
    expect(
      within(c)
        .getByRole("link", { name: /Submit a complaint to the CFPB/ })
        .getAttribute("href"),
    ).toBe(cfpb.complaintUrl);
    expect(c.textContent).toContain("(855) 411-2372");
    expect(c.textContent).toContain("(855) 729-2372");
  });

  it("shows the company contact details from the central config", async () => {
    await renderRoute("/consumer-complaints");
    const details = screen.getByTestId("company-contact-details");
    expect(details.textContent).toContain("NMLS #2901122");
    expect(
      within(details).getByRole("link", { name: "info@greenvalorlending.com" }).getAttribute("href"),
    ).toBe("mailto:info@greenvalorlending.com");
    expect(within(details).getByRole("link", { name: "(561) 827-3945" }).getAttribute("href")).toBe(
      "tel:+15618273945",
    );
    expect(screen.queryByTestId("no-company-channels")).toBeNull();
  });

  it("stores regulator links as https on official hosts", () => {
    const urls = [
      floridaOfr.website,
      floridaOfr.complaintUrl,
      floridaOfr.verifyLicenseUrl,
      cfpb.complaintUrl,
      nmlsConsumerAccessService.url,
    ];
    for (const u of urls) expect(OFFICIAL_HOSTS).toContain(new URL(u).host);
  });
});

describe("Privacy Policy draft", () => {
  const text = textOf(privacyContent);

  it("addresses every topic the business asked for", () => {
    const headings = privacyContent.sections.map((s) => s.heading);
    for (const h of [
      "General contact information",
      "Mortgage inquiry information",
      "Recruitment applicant information",
      "Cookies and analytics",
      "How we use your information",
      "SMS Communications, Consent & Privacy",
      "Service providers and sharing",
      "Data storage and retention",
      "Data security",
      "Your choices and rights",
      "How to contact us",
    ])
      expect(headings).toContain(h);
  });

  it("makes no unverified encryption, retention-period or certification claims", () => {
    expect(text).not.toMatch(/encrypt|\bSSL\b|\bTLS\b|256-bit|bank-level|military-grade/i);
    expect(text).not.toMatch(/retain\w*[^.]*\b\d+\s*(days?|months?|years?)\b/i);
    expect(text).not.toMatch(/certif|SOC ?2|ISO ?27001|PCI|HIPAA|fully compliant|GDPR|CCPA/i);
  });

  it("matches the site: no analytics or cookies are actually loaded", () => {
    expect(text).toMatch(/does not currently use analytics tools, advertising pixels, or tracking cookies/);
    const pkg = readFileSync(path.resolve(__dirname, "../../package.json"), "utf8");
    expect(pkg).not.toMatch(
      /@vercel\/analytics|@vercel\/speed-insights|react-ga|gtag|posthog|mixpanel|segment|hotjar/i,
    );
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = path.join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(tsx?|mjs)$/.test(f)) files.push(p);
      }
    };
    walk(path.resolve(__dirname, "../../src"));
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(
        /document\.cookie|googletagmanager|google-analytics|gtag\(|localStorage\.setItem|sessionStorage\.setItem|fbq\(/,
      );
    }
  });

  it("lists the fields each form actually collects, and no sensitive identifiers", () => {
    expect(text).toMatch(/not a loan application/);
    expect(text).toMatch(/do not ask for your Social Security number/);
    expect(text).toMatch(/do not accept resumes/);
    expect(text).toMatch(/We do not sell your personal information/);
  });
});

describe("Privacy Policy SMS section", () => {
  const sms = privacyContent.sections.find((s) => s.id === "sms")!;
  const smsText = sms.body.flat().map(plainText).join("\n");
  const required =
    "Text message opt-in data and consent are not shared with any third parties (including subsidiaries and affiliates). If you wish to be removed from receiving future communications, text STOP to opt out. For questions, contact us at info@greenvalorlending.com or (561) 827-3945.";

  it("keeps the required SMS privacy statement word for word", () => {
    expect(plainText(smsPrivacyStatement)).toBe(required);
    expect(smsText).toContain(required);
  });

  it("includes the business's SMS language, STOP and HELP instructions", () => {
    expect(smsText).toMatch(/may use the phone number you voluntarily provide/);
    expect(smsText).toMatch(/not a condition of obtaining mortgage services/);
    expect(smsText).toMatch(/does not sell, rent, or share SMS opt-in consent information/);
    expect(smsText).toMatch(/replying STOP to any text message/);
    expect(smsText).toMatch(/reply HELP to a text message/);
    expect(smsText).toMatch(/never checked in advance/);
  });

  it("separates delivery by an SMS provider from marketing sharing", () => {
    expect(smsText).toMatch(/only to deliver them and to process opt-out and help requests/);
  });

  it("no longer says the site never sends text messages", () => {
    expect(textOf(privacyContent)).not.toMatch(/We do not send text messages/);
    expect(textOf(privacyContent)).toMatch(/We do not sell SMS opt-in data or consent information/);
  });

  it("renders the statement box, the section, and working contact links", async () => {
    await renderRoute("/privacy-policy");
    const box = screen.getByTestId("sms-privacy-statement");
    expect(within(box).getByRole("heading", { name: "SMS Privacy & Opt-Out" })).toBeTruthy();
    expect(within(box).getByRole("link", { name: "info@greenvalorlending.com" }).getAttribute("href")).toBe(
      "mailto:info@greenvalorlending.com",
    );
    expect(within(box).getByRole("link", { name: "(561) 827-3945" }).getAttribute("href")).toBe(
      "tel:+15618273945",
    );
    expect(within(box).getByRole("link", { name: "(561) 827-3945" }).getAttribute("target")).toBeNull();
    expect(screen.getByRole("heading", { name: "SMS Communications, Consent & Privacy" })).toBeTruthy();
    const details = screen.getByTestId("company-contact-details");
    expect(details.textContent).toContain("NMLS #2901122");
    expect(within(details).getByRole("link", { name: "greenvalorlending.com" }).getAttribute("href")).toBe(
      "https://greenvalorlending.com",
    );
  });
});

describe("Terms of Use draft", () => {
  const text = textOf(termsContent);
  it("covers the required topics", () => {
    const ids = termsContent.sections.map((s) => s.id);
    for (const id of [
      "informational",
      "no-commitment",
      "no-guarantee",
      "external",
      "ip",
      "limitations",
      "disclaimers",
    ])
      expect(ids).toContain(id);
    expect(text).toMatch(/not a commitment to lend|is a commitment to lend/);
    expect(text).toMatch(/We do not guarantee loan approval/);
    expect(text).toMatch(/mortgage broker, not a mortgage lender/);
  });
  it("points text messages to the separate SMS Terms & Conditions page", () => {
    const sms = termsContent.sections.find((x) => x.id === "sms")!;
    expect(sms.body.join(" ")).toContain("[SMS Terms & Conditions](/sms-terms)");
  });
  it("never says Green Valor lends, approves, underwrites or funds", () => {
    expect(text).not.toMatch(/\bwe (lend|fund|underwrite|approve)\b/i);
    expect(text).not.toMatch(/(?<!no )guaranteed approval|lowest rate|best rate/i);
  });
});

describe("SMS Terms & Conditions page", () => {
  const text = textOf(smsTermsContent);

  it("is its own page with the GReminders program disclosures", () => {
    expect(smsTermsContent.title).toBe("SMS Terms & Conditions");
    expect(smsTermsContent.sections.map((s) => s.heading)).toEqual([
      "Program Description",
      "Message Frequency",
      "Message and Data Rates",
      "Carrier Liability",
      "Opt-Out Instructions",
      "Help and Support",
      "SMS Privacy",
      "Program Sponsor",
    ]);
    expect(text).toMatch(
      /appointment reminders, appointment confirmations, scheduling updates, and client support communications/,
    );
    expect(text).toMatch(/may be sent using GReminders/);
    expect(text).toMatch(/not a condition of purchasing or obtaining mortgage services/);
    expect(text).toMatch(/Message frequency will vary/);
    expect(text).toMatch(/Message and data rates may apply/);
    expect(text).toMatch(/Mobile carriers are not liable for delayed or undelivered messages/);
    expect(text).toMatch(/replying STOP/);
    expect(text).toMatch(/text START to the same messaging number, where supported/);
    expect(text).toMatch(/reply HELP/);
    expect(text).toMatch(
      /Text message opt-in data and consent are not shared with any third parties \(including subsidiaries and affiliates\)\./,
    );
  });

  it("renders with title, canonical, company identification and working links", async () => {
    const { metadata } = await import("@/app/sms-terms/page");
    expect(metadata.title).toBe("SMS Terms & Conditions");
    expect(metadata.alternates?.canonical).toBe("/sms-terms");
    expect(String(metadata.description)).toMatch(/text messages/);
    await renderRoute("/sms-terms");
    expect(screen.getByRole("heading", { level: 1, name: "SMS Terms & Conditions" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toContain(
      "Opt-Out Instructions",
    );
    const help = document.getElementById("help")!;
    expect(within(help).getByRole("link", { name: "info@greenvalorlending.com" }).getAttribute("href")).toBe(
      "mailto:info@greenvalorlending.com",
    );
    expect(within(help).getByRole("link", { name: "(561) 827-3945" }).getAttribute("href")).toBe(
      "tel:+15618273945",
    );
    expect(
      within(document.getElementById("privacy")!)
        .getByRole("link", { name: "Privacy Policy" })
        .getAttribute("href"),
    ).toBe("/privacy-policy");
    const sponsor = screen.getByTestId("company-contact-details");
    expect(sponsor.textContent).toContain("Green Valor Lending LLC");
    expect(sponsor.textContent).toContain("NMLS #2901122");
  });
});

describe("Accessibility statement", () => {
  const text = textOf(accessibilityContent);
  it("describes practices without claiming conformance or audits that have not happened", () => {
    expect(text).toMatch(
      /aim for this website to meet the Web Content Accessibility Guidelines \(WCAG\) 2\.1 at Level AA/,
    );
    expect(text).toMatch(
      /not yet completed an independent accessibility audit or full testing with screen readers/,
    );
    expect(text).not.toMatch(/fully (compliant|accessible)|conforms to|is compliant|certified/i);
  });
});

describe("site-wide licensing notice", () => {
  it("says no applications are taken and links the licensing page", () => {
    render(<LicensingNotice />);
    const n = screen.getByRole("complementary", { name: "Licensing status" });
    expect(n.textContent).toMatch(/we do not take mortgage loan applications/);
    expect(n.textContent).toContain("Green Valor Lending LLC | NMLS #2901122");
    expect(n.textContent).not.toMatch(/completing its mortgage licensing|NMLS.{0,10}pending/i);
    expect(within(n).getByRole("link", { name: "Licensing status" }).getAttribute("href")).toBe("/licensing");
  });
});
