# Backend: audit report, architecture and integration test plan (Phase 4, 2026-12-29)

## 1. Audit of what existed before Phase 4

| Area                | Found                                                                                                                                                                                                        | Phase 4 change                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Form endpoints      | `/api/inquiry` (Get Started), `/api/contact`, `/api/recruitment` (Careers), all server-side validated, same-origin checked, size limited, honeypot, minimum fill time, optional Turnstile, per-IP rate limit | Kept. The directive's `/api/inquiries` and `/api/careers/apply` map to these existing routes so the live forms and tests don't break.                                                               |
| Delivery            | Webhook and/or Resend email per form; success only if a channel accepted                                                                                                                                     | Microsoft 365 (Graph) added as the preferred email channel; Resend stays as fallback only when Microsoft 365 isn't configured                                                                       |
| Duplicates          | In-memory 10-minute duplicate guard per server instance                                                                                                                                                      | Replaced by idempotency keys plus a content fingerprint, kept in an optional Redis store (in-memory fallback)                                                                                       |
| References / status | None                                                                                                                                                                                                         | `GVL-YYYYMMDD-XXXXXXXX` reference per submission, shown on the confirmation and in the email subject; a status record per submission                                                                |
| CRM                 | `NEXT_PUBLIC_CRM_PROVIDER` / `NEXT_PUBLIC_CRM_FORM_ID` / `CRM_API_KEY` placeholders, unused                                                                                                                  | Removed from `.env.example` and config. A server-side `CrmAdapter` interface with no adapter; `CRM_ENABLED=false`; every record says `crmSync: not_configured`                                      |
| ARIVE               | One button on the Get Started confirmation (`NEXT_PUBLIC_BORROWER_APPLICATION_URL`)                                                                                                                          | Central config (`src/config/application-portal.ts`) and CTAs on Home, Residential, Non-QM, Get Started and Contact, hidden unless a valid https URL is set and licensing is verified                |
| SMS                 | Optional unchecked GReminders consent checkbox; consent record in webhook/email                                                                                                                              | Unchanged. Consent recorded only when the box is checked; status record keeps `granted` and version only. No GReminders API, no automatic texts                                                     |
| Monitoring          | None                                                                                                                                                                                                         | Structured JSON log events, optional alert webhook, `/api/health`                                                                                                                                   |
| Security headers    | Next.js defaults                                                                                                                                                                                             | HSTS, nosniff, Referrer-Policy, X-Frame-Options DENY, CSP `frame-ancestors`/`base-uri`/`form-action`/`object-src`, Permissions-Policy; `X-Powered-By` removed; `/api/*` is `no-store` and `noindex` |

Data not collected (unchanged and test-enforced): Social Security numbers, driver's licenses, bank statements, tax returns, credit reports, full account numbers. Free text that looks like an SSN or account/card number is rejected.

## 2. How a submission is handled

1. Validate, spam checks, licensed-state check (Get Started).
2. Look up the browser's `Idempotency-Key` (24 h) and a content fingerprint (10 min). A repeat returns the original reference and is not sent again.
3. Create the reference and run the channels: one email (Microsoft 365, else Resend) plus the webhook if configured.
4. **Accepted** if at least one channel accepted it (webhook 2xx or Graph 202). Only then does the visitor see the confirmation with the reference. If every channel fails, the visitor gets an error with the reference and a phone/email fallback, an alert is sent, and nothing claims success.
5. Save the status record (90 days) and remember the keys.

Store errors never block a submission; they are logged as `submission.store_error`.

Status record (`gvl:submission:<reference>`), no names, emails, phones or messages:
`reference, category, sourcePage, submittedAt, acceptance, emailNotification (accepted | failed | not_configured), webhook, crmSync, smsConsent {granted, version}, errors[]`.

"Accepted" for email means Microsoft accepted it for delivery. Inbox delivery is checked by people (test plan below), not claimed by the site.

## 3. Logs and alerts

One JSON line per event, with reference, category, channel and error code only, never personal data or tokens:
`submission.accepted`, `submission.channel_failed`, `submission.delivery_failed`, `submission.duplicate`, `submission.store_error`, `submission.alert_failed`.

In Vercel, search the logs for `submission.delivery_failed`. With `OPS_ALERT_WEBHOOK_URL` set (for example a Teams Workflows webhook), each total failure also posts a short alert with the reference and error code.

## 4. Health endpoint

- `GET /api/health`: public `{ ok: true }`.
- With `Authorization: Bearer <HEALTHCHECK_TOKEN>`: each integration's state (`ok`, `warning`, `not_configured`, `error`) by setting name, never values. `?live=1` also requests a Microsoft 365 token.
- `POST /api/health` `{"action":"send-test-email","form":"get-started|contact|careers"}`: one `[TEST]` email.

## 5. Integration test plan

Run in this environment on 2026-12-29 (all passed): typecheck, lint, Prettier, 398 unit/integration tests (including Graph token, send, retry, throttling, timeout, error mapping; idempotency; references; store failure; health auth; ARIVE URL validation), production build, client-bundle scan for secret names and the Microsoft login/Graph hosts (none found), smoke test (14 routes, 5 viewports, axe), and the three e2e form tests against mock webhooks (success with reference, double-click sent once, backend error and timeout never show success, no applicant data in console or storage), plus ARIVE on and off and security headers.

**Not run, because no credentials or URL exist yet.** These must be done after setup, before relying on the forms:

| #   | Test                                                                     | Pass when                                                                                                                       |
| --- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `GET /api/health?live=1` with the token on Production                    | `microsoft365` and `microsoft365_live` are `ok`                                                                                 |
| 2   | `send-test-email` for each of the three forms                            | `accepted_for_delivery`, and the email is in the right inbox and in Sent Items                                                  |
| 3   | `Test-ServicePrincipalAuthorization` on another mailbox                  | `InScope: False`                                                                                                                |
| 4   | Submit Get Started, Contact (mortgage and general) and Careers once each | Confirmation shows a reference; the email arrives with the same reference and correct subject prefix                            |
| 5   | Submit with the SMS box checked, and once unchecked                      | Email shows consent Yes / No; nobody is added to GReminders automatically                                                       |
| 6   | Temporarily set a wrong `MS365_CLIENT_SECRET` on Preview and submit      | Error shown (no success), `submission.delivery_failed` in logs, alert received                                                  |
| 7   | Set the approved ARIVE URL and redeploy                                  | Buttons appear on Home, Residential, Non-QM, Get Started, Contact; open the real ARIVE portal in a new tab on desktop and phone |
| 8   | Optional store: set `SUBMISSION_STORE_REST_*`                            | Health shows `submission_store: ok`; a resubmitted form returns the same reference                                              |

## 6. Outstanding configuration (needed from Green Valor)

- Approved ARIVE application URL (`NEXT_PUBLIC_ARIVE_APPLICATION_URL`).
- Entra app registration and the four `MS365_*` values (docs/MICROSOFT_365_SETUP.md), plus `HEALTHCHECK_TOKEN`.
- Optional: Upstash Redis for cross-instance duplicate protection and status records; alert webhook.
- CRM: none chosen; no integration is built until one is selected.
- GReminders: opt-ins are added by hand from the email/webhook record.
- Counsel sign-offs in `compliance-approvals.json` still gate indexing.
