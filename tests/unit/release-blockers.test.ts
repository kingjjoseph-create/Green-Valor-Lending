import { afterEach, describe, expect, it, vi } from "vitest";

import approvals from "@/config/compliance-approvals.json";
import {
  getReleaseBlockers,
  isApproved,
  isIsoDate,
  isLicenseVerified,
  isNmlsId,
  type Approvals,
} from "@/lib/release-blockers.mjs";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const ok = { approved: true, reviewer: "Jane Doe, compliance counsel", date: "2026-12-01" };
const allApproved: Approvals = {
  licenseVerification: { status: "active", verifiedOn: "2026-12-01", reviewer: "Jane Doe" },
  legalContent: ok,
  privacyPractices: ok,
  formConsent: ok,
  loanProducts: ok,
  disclosures: ok,
  advertisingReview: ok,
};
const allFacts = { nmlsId: "1234567", stateLicenseNumbers: ["MBR1234"], phone: "8135550100", email: null };

describe("release blocker rules", () => {
  it("treats only numeric values as NMLS IDs", () => {
    for (const bad of ["Pending", "pending", "TBD", "", "  ", "NMLS #123", null, undefined])
      expect(isNmlsId(bad)).toBe(false);
    expect(isNmlsId("1234567")).toBe(true);
  });

  it("requires a real YYYY-MM-DD date", () => {
    expect(isIsoDate("2026-11-02")).toBe(true);
    for (const bad of ["2026-02-30", "11/02/2026", "2026-1-2", "", null]) expect(isIsoDate(bad)).toBe(false);
  });

  it("counts an approval only with a named reviewer and a date", () => {
    expect(isApproved(ok)).toBe(true);
    expect(isApproved({ ...ok, reviewer: null })).toBe(false);
    expect(isApproved({ ...ok, reviewer: " " })).toBe(false);
    expect(isApproved({ ...ok, date: null })).toBe(false);
    expect(isApproved({ ...ok, approved: false })).toBe(false);
  });

  it("never treats an NMLS ID alone, or a pending status, as an active state license", () => {
    const lv = allApproved.licenseVerification!;
    expect(isLicenseVerified(lv, allFacts)).toBe(true);
    expect(isLicenseVerified({ ...lv, status: "pending" }, allFacts)).toBe(false);
    expect(isLicenseVerified(lv, { ...allFacts, nmlsId: "Pending" })).toBe(false);
    expect(isLicenseVerified(lv, { ...allFacts, stateLicenseNumbers: [null] })).toBe(false);
    expect(isLicenseVerified(lv, { ...allFacts, stateLicenseNumbers: [] })).toBe(false);
    expect(isLicenseVerified(lv, { ...allFacts, stateLicenseNumbers: ["MBR1234", " "] })).toBe(false);
    expect(isLicenseVerified({ ...lv, verifiedOn: null }, allFacts)).toBe(false);
    expect(isLicenseVerified({ ...lv, reviewer: null }, allFacts)).toBe(false);
  });

  it("covers every launch blocker the business listed, and clears only when all are met", () => {
    const ids = getReleaseBlockers({}, {}).map((b) => b.id);
    expect(ids).toEqual([
      "license-unverified",
      "identification-missing",
      "company-contact-missing",
      "legalContent-unapproved",
      "privacyPractices-unapproved",
      "formConsent-unapproved",
      "loanProducts-unapproved",
      "disclosures-unapproved",
      "advertisingReview-unapproved",
    ]);
    expect(getReleaseBlockers(allApproved, allFacts)).toEqual([]);
    expect(getReleaseBlockers(allApproved, { ...allFacts, phone: null }).map((b) => b.id)).toEqual([
      "company-contact-missing",
    ]);
  });

  it("ships with every counsel sign-off still open (only licensing is recorded as verified)", () => {
    expect(getReleaseBlockers(approvals as Approvals, allFacts).length).toBe(6);
    expect(approvals.licenseVerification.status).toBe("active");
    expect(isIsoDate(approvals.licenseVerification.verifiedOn)).toBe(true);
    for (const key of [
      "legalContent",
      "privacyPractices",
      "formConsent",
      "loanProducts",
      "disclosures",
      "advertisingReview",
    ] as const)
      expect(approvals[key].approved).toBe(false);
  });
});

describe("publication guard", () => {
  it("treats licensing as verified but keeps the site unindexed until counsel signs off, even with the indexing flag on", async () => {
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "true");
    const c = await import("@/lib/compliance");
    expect(c.launchFacts).toMatchObject({ nmlsId: "2901122", stateLicenseNumbers: ["MBR8803"] });
    expect(c.licenseVerified).toBe(true);
    const ids = c.releaseBlockers.map((b) => b.id);
    expect(ids).not.toContain("license-unverified");
    expect(ids).not.toContain("identification-missing");
    expect(ids).not.toContain("company-contact-missing");
    expect(c.launchReady).toBe(false);
    expect(c.indexingAllowed).toBe(false);
    const robots = (await import("@/app/robots")).default();
    expect(robots.rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it("fails a public-launch build while blockers remain", async () => {
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "true");
    await expect(import("../../next.config")).rejects.toThrow(/Public launch blocked by 6 release blocker/);
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "");
    vi.stubEnv("LAUNCH_CHECK", "strict");
    await expect(import("../../next.config")).rejects.toThrow(/Public launch blocked/);
  });

  it("lets preview builds through, with redirects from the old legal URLs", async () => {
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "");
    vi.stubEnv("LAUNCH_CHECK", "");
    const config = (await import("../../next.config")).default;
    const redirects = await config.redirects!();
    expect(redirects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: "/privacy", destination: "/privacy-policy", permanent: true }),
        expect.objectContaining({ source: "/terms", destination: "/terms-of-use", permanent: true }),
        expect.objectContaining({
          source: "/complaints",
          destination: "/consumer-complaints",
          permanent: true,
        }),
      ]),
    );
  });
});
