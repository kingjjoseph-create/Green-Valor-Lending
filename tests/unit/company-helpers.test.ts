import { describe, expect, it } from "vitest";

import {
  formatList,
  formatPhone,
  getCompanyIdentificationLine,
  getContactChannels,
  getNmlsConsumerAccessUrl,
  getNmlsId,
  getNmlsLine,
  getServiceAreaText,
  hasValue,
  isServiceState,
  phoneHref,
} from "@/lib/company";

describe("company helpers", () => {
  it("hasValue rejects null, undefined and blank strings", () => {
    expect(hasValue(null)).toBe(false);
    expect(hasValue(undefined)).toBe(false);
    expect(hasValue("   ")).toBe(false);
    expect(hasValue("x")).toBe(true);
  });

  it("formats US phone numbers", () => {
    expect(formatPhone("3055550100")).toBe("(305) 555-0100");
    expect(formatPhone("+1 305 555 0100")).toBe("(305) 555-0100");
    expect(formatPhone("123")).toBe("123");
    expect(phoneHref("305-555-0100")).toBe("tel:+13055550100");
  });

  it("renders the company NMLS ID from central config", () => {
    expect(getNmlsId()).toBe("2901122");
    expect(getNmlsLine()).toBe("NMLS #2901122");
    expect(getCompanyIdentificationLine()).toBe("Green Valor Lending LLC | NMLS #2901122");
  });

  it("links the official NMLS Consumer Access search until a verified profile URL is recorded", () => {
    expect(getNmlsConsumerAccessUrl()).toBe("https://www.nmlsconsumeraccess.org/");
  });

  it("serves only the licensed states in config", () => {
    expect(getServiceAreaText()).toBe("Florida");
    expect(isServiceState("FL")).toBe(true);
    expect(isServiceState("fl")).toBe(true);
    for (const code of ["GA", "TX", "NY", "CA", ""]) expect(isServiceState(code)).toBe(false);
  });

  it("joins state names naturally", () => {
    expect(formatList(["Florida"])).toBe("Florida");
    expect(formatList(["Florida", "Georgia"])).toBe("Florida and Georgia");
    expect(formatList(["Florida", "Georgia", "Texas"])).toBe("Florida, Georgia, and Texas");
  });

  it("returns the configured phone and email channels with tel: and mailto: links", () => {
    expect(getContactChannels()).toEqual([
      { type: "phone", label: "(561) 827-3945", href: "tel:+15618273945" },
      { type: "email", label: "info@greenvalorlending.com", href: "mailto:info@greenvalorlending.com" },
    ]);
  });
});
