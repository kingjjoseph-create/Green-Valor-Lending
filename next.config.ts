import type { NextConfig } from "next";

import approvals from "./src/config/compliance-approvals.json";
import contact from "./src/config/contact.json";
import licensing from "./src/config/licensing.json";
import { getReleaseBlockers } from "./src/lib/release-blockers.mjs";

/**
 * Release guard: a build meant for public launch (search indexing on, or
 * LAUNCH_CHECK=strict) fails while any release blocker remains. Preview builds
 * still succeed, but stay noindexed and show the licensing notice.
 */
const publicLaunch =
  process.env.NEXT_PUBLIC_ALLOW_INDEXING?.trim().toLowerCase() === "true" ||
  process.env.LAUNCH_CHECK?.trim().toLowerCase() === "strict";
if (publicLaunch) {
  const blockers = getReleaseBlockers(approvals, {
    nmlsId: licensing.nmlsId,
    stateLicenseNumbers: licensing.licensedStates.map((s) => s.licenseNumber),
    phone: contact.phone,
    email: contact.email,
  });
  if (blockers.length > 0) {
    throw new Error(
      `Public launch blocked by ${blockers.length} release blocker(s):\n` +
        blockers.map((b) => `  - ${b.requirement}: ${b.detail}`).join("\n") +
        "\nSee COMPLIANCE_REVIEW.md. Run `npm run launch:check` for the current list.",
    );
  }
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
  /** Security headers on every response (HTTPS itself is enforced by Vercel). */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/privacy", destination: "/privacy-policy", permanent: true },
      { source: "/terms", destination: "/terms-of-use", permanent: true },
      { source: "/complaints", destination: "/consumer-complaints", permanent: true },
    ];
  },
};

export default nextConfig;
