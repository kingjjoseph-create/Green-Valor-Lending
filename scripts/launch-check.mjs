/**
 * Lists the release blockers for a public launch. Exits 1 while any remain.
 * Reads the same rules as the site and next.config.ts.
 * Usage: npm run launch:check
 */
import { readFileSync } from "node:fs";

import { getReleaseBlockers } from "../src/lib/release-blockers.mjs";

const approvals = JSON.parse(
  readFileSync(new URL("../src/config/compliance-approvals.json", import.meta.url), "utf8"),
);
const licensing = JSON.parse(readFileSync(new URL("../src/config/licensing.json", import.meta.url), "utf8"));
const contact = JSON.parse(readFileSync(new URL("../src/config/contact.json", import.meta.url), "utf8"));
const blockers = getReleaseBlockers(approvals, {
  nmlsId: licensing.nmlsId,
  stateLicenseNumbers: licensing.licensedStates.map(
    (/** @type {{ licenseNumber: string | null }} */ s) => s.licenseNumber,
  ),
  phone: contact.phone,
  email: contact.email,
});

if (blockers.length === 0) {
  console.log("Launch check: no release blockers. Counsel sign-off is still required before going live.");
} else {
  console.error(`Launch check: ${blockers.length} release blocker(s). Public launch is blocked.\n`);
  for (const b of blockers) console.error(`- ${b.requirement}\n  ${b.detail}`);
  process.exitCode = 1;
}
