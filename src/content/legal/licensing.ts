/**
 * Licensing page copy. Identifiers come from src/config/licensing.json via
 * company config, and verification from src/config/compliance-approvals.json.
 * Never display a placeholder or invented license number, never link an
 * invented NMLS detail page, and never treat the NMLS ID as a state license.
 */
import { company } from "@/config/company";
import { getCompanyIdentificationLine, getServiceAreaText } from "@/lib/company";

export const licensingContent = {
  eyebrow: "Legal",
  title: "Licensing",
  description: `Licensing information for ${getCompanyIdentificationLine()}, a ${company.businessType.toLowerCase()}.`,
  pending: {
    heading: "State license status: verification in progress",
    body: "Our company NMLS ID has been issued. Issuance of an NMLS ID is not by itself a state license, and our state mortgage broker license details are still being verified for this website. Until that verification is complete, we do not take mortgage loan applications or arrange loans through this website, and nothing on it is an offer to do so. This page will show each state license number and status once verified.",
  },
  verified: {
    heading: "Licensing status: verified",
    body: `${company.legalName} is a licensed mortgage broker in ${getServiceAreaText()}. You can confirm our NMLS ID and each state license on NMLS Consumer Access and with the state regulator listed below.`,
  },
  notIssued: "Not yet issued",
  notOnFile: "Not yet on file; being verified",
  unverifiedStatus: "Not yet verified",
  originators:
    "Each mortgage loan originator who works with you must be individually licensed. Wherever we name a loan originator, we will show their individual NMLS ID so you can look them up.",
  consumerAccessHelp: "Search by company name or by our NMLS ID to view our record.",
} as const;
