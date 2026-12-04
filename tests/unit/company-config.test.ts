import { describe, expect, it } from "vitest";

import { company } from "@/config/company";
import { disclosures } from "@/content/disclosures";

describe("company config", () => {
  it("uses the approved legal and display names", () => {
    expect(company.legalName).toBe("Green Valor Lending LLC");
    expect(company.displayName).toBe("Green Valor Lending");
  });

  it("activates only Florida until another state license is verified", () => {
    expect(company.licensedStates.map((s) => s.code)).toEqual(["FL"]);
  });

  it("stores the company NMLS ID and the state license number as separate fields", () => {
    expect(company.licensing.nmlsId).toBe("2901122");
    expect(company.businessType).toBe("Wholesale Mortgage Brokerage");
    expect(company.veteranOwned).toBe(true);
    // The Florida license number is not on file yet and must never be filled with a guess or the NMLS ID.
    expect(company.licensedStates[0]!.licenseNumber).toBeNull();
  });

  it("keeps state-exclusive wording out of the general company descriptions", () => {
    for (const text of [
      company.description,
      company.shortDescription,
      ...company.productCategories.map((p) => p.summary),
    ])
      expect(text).not.toMatch(/florida/i);
  });

  it("never claims nationwide or all-state service", () => {
    const serialized = JSON.stringify({ company, disclosures }).toLowerCase();
    for (const bad of ["nationwide", "all 50 states", "every state", "coast to coast"])
      expect(serialized).not.toContain(bad);
  });

  it("publishes only the two approved product categories", () => {
    expect(company.productCategories.map((p) => p.id)).toEqual(["residential", "non-qm"]);
  });

  it("hides Equal Housing identification until approved", () => {
    expect(company.licensing.equalHousingApproved).toBe(false);
  });

  it("never enables published rates", () => {
    expect(company.features.publishRates).toBe(false);
  });

  it("keeps the approved brand messaging verbatim", () => {
    expect(company.brand).toEqual({
      tagline: "Built on Service. Driven by Valor.",
      borrowerMessage: "Your Home. Our Commitment.",
      loanOfficerMessage: "Your Growth. Our Commitment.",
      recruitmentMessage: "Discipline. Ambition. Opportunity.",
      positioning: "Veteran-Owned. Service-Driven. Growth-Focused.",
    });
  });

  it("contains no placeholder strings that could leak to public pages", () => {
    const serialized = JSON.stringify({ company, disclosures }).toLowerCase();
    for (const bad of ["undefined", "todo", "tbd", "lorem", "xxx", "555-"]) {
      expect(serialized).not.toContain(bad);
    }
  });
});

describe("compliance language", () => {
  const copy = [
    company.description,
    ...company.productCategories.map((p) => p.summary),
    ...Object.values(disclosures),
  ]
    .join(" ")
    .toLowerCase();

  it("never promises approval", () => {
    for (const phrase of [
      "guaranteed approval",
      "approval guaranteed",
      "you will be approved",
      "pre-approved",
    ]) {
      expect(copy).not.toContain(phrase);
    }
  });

  it("never describes Green Valor as the lender that funds or underwrites", () => {
    expect(copy).not.toMatch(/we (fund|underwrite|originate and fund)/);
    expect(disclosures.brokerStatement).toMatch(/not a mortgage lender/);
    expect(copy).not.toMatch(/correspondent lender|direct lender|mortgage lender that/);
  });
});
