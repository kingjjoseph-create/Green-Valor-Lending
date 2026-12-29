import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getApplicationUrl, isAriveHost, isSafePortalUrl } from "@/lib/application-portal";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

const portal = (url: string | null, enabled = true) => ({
  provider: "ARIVE" as const,
  displayName: "ARIVE secure borrower portal",
  url,
  enabled,
});

describe("ARIVE application portal", () => {
  it("links only an https URL, only when enabled and licensed", () => {
    expect(getApplicationUrl(portal("https://greenvalor.my.arive.com/apply"), true)).toBe(
      "https://greenvalor.my.arive.com/apply",
    );
    expect(getApplicationUrl(portal(null), true)).toBeNull();
    expect(getApplicationUrl(portal("http://greenvalor.my.arive.com/apply"), true)).toBeNull();
    expect(getApplicationUrl(portal("javascript:alert(1)"), true)).toBeNull();
    expect(getApplicationUrl(portal("https://user:pw@arive.com/x"), true)).toBeNull();
    expect(getApplicationUrl(portal("https://greenvalor.my.arive.com/apply", false), true)).toBeNull();
    expect(getApplicationUrl(portal("https://greenvalor.my.arive.com/apply"), false)).toBeNull();
    expect(isSafePortalUrl("not a url")).toBe(false);
    expect(isAriveHost("https://x.my.arive.com/a")).toBe(true);
    expect(isAriveHost("https://arive.com.evil.example/a")).toBe(false);
  });

  it("hides every application CTA while no URL is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_ARIVE_APPLICATION_URL", "");
    vi.stubEnv("NEXT_PUBLIC_BORROWER_APPLICATION_URL", "");
    vi.resetModules();
    const { SecureApplicationButton, SecureApplicationLink } =
      await import("@/components/shared/secure-application-link");
    render(
      <>
        <SecureApplicationButton label="Apply Securely" />
        <SecureApplicationLink label="Start Secure Application" />
      </>,
    );
    expect(screen.queryAllByTestId("secure-application")).toHaveLength(0);
  });

  it("shows secure external CTAs once a valid URL is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_ARIVE_APPLICATION_URL", "https://greenvalor.my.arive.com/apply");
    vi.resetModules();
    const { SecureApplicationButton, SecureApplicationLink } =
      await import("@/components/shared/secure-application-link");
    render(
      <>
        <SecureApplicationButton label="Apply Securely" />
        <SecureApplicationLink label="Continue to Mortgage Application" lead="Already working with us?" />
      </>,
    );
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "https://greenvalor.my.arive.com/apply",
      "https://greenvalor.my.arive.com/apply",
    ]);
    for (const l of links) {
      expect(l.getAttribute("target")).toBe("_blank");
      expect(l.getAttribute("rel")).toContain("noopener");
      expect(l.getAttribute("rel")).toContain("noreferrer");
    }
    expect(screen.getByRole("link", { name: /Apply Securely/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Continue to Mortgage Application/ })).toBeTruthy();
  });

  it("can be switched off", async () => {
    vi.stubEnv("NEXT_PUBLIC_ARIVE_APPLICATION_URL", "https://greenvalor.my.arive.com/apply");
    vi.stubEnv("NEXT_PUBLIC_ARIVE_PORTAL_ENABLED", "false");
    vi.resetModules();
    expect((await import("@/lib/application-portal")).getApplicationUrl()).toBeNull();
  });
});
