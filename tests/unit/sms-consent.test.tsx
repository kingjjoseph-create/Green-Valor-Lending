import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { validContact } from "./fixtures/contact";
import { validInquiryBody } from "./fixtures/inquiry";
import { validInquiry as validRecruitment } from "./fixtures/recruitment";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function withProgram(on: boolean) {
  vi.stubEnv("NEXT_PUBLIC_SMS_PROGRAM_ENABLED", on ? "true" : "false");
  vi.resetModules();
  return {
    sms: await import("@/lib/forms/sms-consent"),
    contact: await import("@/lib/contact/schema"),
    contactDeliver: await import("@/lib/contact/deliver"),
    inquiry: await import("@/lib/inquiry/schema"),
    recruitment: await import("@/lib/recruitment/schema"),
  };
}

describe("SMS consent", () => {
  it("is on by default", async () => {
    vi.stubEnv("NEXT_PUBLIC_SMS_PROGRAM_ENABLED", "");
    vi.resetModules();
    expect((await import("@/lib/forms/sms-consent")).smsConsentEnabled()).toBe(true);
  });

  it("can be switched off: no checkbox on any form and no consent recorded", async () => {
    const { contact } = await withProgram(false);
    const r = contact.validateContact({ ...validContact, consent: true, smsConsent: true });
    expect(r.ok && r.data.smsConsent).toBe(false);
    const { ContactForm } = await import("@/components/contact/contact-form");
    const { RecruitmentForm } = await import("@/components/careers/recruitment-form");
    render(<ContactForm />);
    render(<RecruitmentForm />);
    expect(screen.queryByTestId("sms-consent")).toBeNull();
    expect(document.querySelector('input[name="smsConsent"]')).toBeNull();
  });

  it("when on, shows a separate, optional, unchecked box with the required terms and links", async () => {
    await withProgram(true);
    const { ContactForm } = await import("@/components/contact/contact-form");
    render(<ContactForm />);
    const box = screen.getByTestId("sms-consent");
    const input = box.querySelector('input[name="smsConsent"]') as HTMLInputElement;
    expect(input.checked).toBe(false);
    expect(input.defaultChecked).toBe(false);
    expect(input.required).toBe(false);
    expect(input.getAttribute("aria-required")).toBeNull();
    expect(input.id).not.toBe("cf-consent");
    const text = box.textContent ?? "";
    expect(text).toMatch(/optional/i);
    expect(text).toMatch(
      /appointment reminders, appointment confirmations, scheduling updates, and client support/,
    );
    expect(text).not.toMatch(/marketing/i);
    expect(text).toMatch(/not a condition of purchasing or obtaining mortgage services/);
    expect(text).toMatch(/Reply STOP to opt out or HELP for help/);
    expect(text).toMatch(/Message and data rates may apply/);
    const hrefs = [...box.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/privacy-policy#sms", "/sms-terms"]);
    fireEvent.click(input);
    expect(input.checked).toBe(true);
  });

  it("records consent only for an explicit opt-in with a phone number", async () => {
    const { sms, contact, inquiry, recruitment } = await withProgram(true);
    expect(sms.readSmsConsent(undefined, "5615550100")).toBe(false);
    expect(sms.readSmsConsent("on", "")).toBe(false);
    expect(sms.readSmsConsent("on", "5615550100")).toBe(true);
    const c = contact.validateContact({ ...validContact, consent: true });
    expect(c.ok && c.data.smsConsent).toBe(false);
    const c2 = contact.validateContact({ ...validContact, consent: true, smsConsent: true });
    expect(c2.ok && c2.data.smsConsent).toBe(true);
    expect(inquiry.emptyInquiry.smsConsent).toBe(false);
    const opted = inquiry.validateInquiry({ ...validInquiryBody, smsConsent: true });
    expect(opted.ok && opted.data.smsConsent).toBe(true);
    const notOpted = inquiry.validateInquiry({ ...validInquiryBody });
    expect(notOpted.ok && notOpted.data.smsConsent).toBe(false);
    const rec = recruitment.validateRecruitment({ ...validRecruitment, smsConsent: "true" });
    expect(rec.ok && rec.data.smsConsent).toBe(true);
  });

  it("stores the consent wording version with the delivered record", async () => {
    const { contact, contactDeliver, sms } = await withProgram(true);
    const r = contact.validateContact({ ...validContact, consent: true, smsConsent: "on" });
    if (!r.ok) throw new Error("fixture should be valid");
    const record = contactDeliver.buildContactRecord(r.data, new Date("2026-12-29T16:00:00Z"));
    expect(record.smsConsent).toEqual({
      granted: true,
      consentVersion: sms.SMS_CONSENT_VERSION,
      consentText: sms.smsConsentText("borrower"),
      recordedAt: "2026-12-29T16:00:00.000Z",
    });
    expect(contactDeliver.renderContactEmail(record).text).toMatch(/Text message consent: Yes/);
    const none = contactDeliver.buildContactRecord({ ...r.data, smsConsent: false });
    expect(none.smsConsent).toEqual({ granted: false });
  });
});
