# Microsoft 365 email notifications: setup guide

The website emails each Get Started, Contact and Careers submission to Green Valor's Microsoft 365 mailbox through Microsoft Graph. It uses an app registration in Microsoft Entra ID with the client credentials flow (no user signs in), the `Mail.Send` application permission, and an Exchange Online scope that lets the app send as **one mailbox only**.

A working mailbox does not mean Graph access is authorized. Nothing is sent until the steps below are done by a Microsoft 365 administrator and the four `MS365_*` variables are set in Vercel.

Checked against Microsoft Learn on 2026-12-29: [user: sendMail](https://learn.microsoft.com/graph/api/user-sendmail), [client credentials flow](https://learn.microsoft.com/entra/identity-platform/v2-oauth2-client-creds-grant-flow), [RBAC for Applications in Exchange Online](https://learn.microsoft.com/exchange/permissions-exo/application-rbac). Microsoft changes portal labels often; follow the current page if a label differs.

## What the website does

- Requests a token from `https://login.microsoftonline.com/{MS365_TENANT_ID}/oauth2/v2.0/token` with scope `https://graph.microsoft.com/.default`, on the server only. The token is cached in memory until 5 minutes before it expires and is never logged.
- Sends with `POST https://graph.microsoft.com/v1.0/users/{MS365_SENDER_MAILBOX}/sendMail`, `saveToSentItems: true`, and the visitor's email as Reply-To.
- Microsoft answers **202 Accepted**. That means Exchange accepted the message for delivery, not that it reached the inbox. The site records it as `accepted` and never as `delivered`.
- Retries only throttling (429, honoring `Retry-After` up to 4 s) and 502/503/504, up to 3 attempts, with a 10 s timeout per request. A request that timed out after it was sent is not retried, so a message is never sent twice.
- If Microsoft 365 is configured, Resend is not used.

## Steps (Microsoft 365 administrator)

1. **Pick the sending mailbox.** Use `info@greenvalorlending.com` (or a dedicated shared mailbox such as `notifications@`). Confirm it exists in Exchange Online and has a license or is a shared mailbox. Recipients come from `INQUIRY_EMAIL_TO`, `CONTACT_EMAIL_TO`, `CONTACT_MORTGAGE_EMAIL_TO` and `RECRUITMENT_EMAIL_TO`; all default to `info@greenvalorlending.com`.
2. **Register the app.** In the [Microsoft Entra admin center](https://entra.microsoft.com), open **Identity > Applications > App registrations > New registration**. Name: `Green Valor Website Notifications`. Supported account types: **Accounts in this organizational directory only**. Leave Redirect URI empty. Register.
3. **Copy the IDs.** On the app's Overview page copy the **Directory (tenant) ID** (`MS365_TENANT_ID`) and the **Application (client) ID** (`MS365_CLIENT_ID`). Also open **Enterprise applications**, find the same app, and copy its **Object ID** (needed in step 6; it is not the app registration's object ID).
4. **Create a client secret.** **Certificates & secrets > Client secrets > New client secret**. Choose a 6 or 12 month expiry and put the expiry date in the team calendar. Copy the secret **Value** immediately (it is shown once); that is `MS365_CLIENT_SECRET`. Do not paste it into email, chat, tickets, GitHub or documents.
5. **Do not grant tenant-wide Mail.Send.** Don't add `Mail.Send` under **API permissions** in Entra and don't click "Grant admin consent" for it. An Entra-consented `Mail.Send` application permission lets the app send as any mailbox in the tenant, and Exchange combines it with the scoped grant below, so the scope would no longer limit anything. If it was added earlier, remove it and revoke the consent. Never add `Mail.ReadWrite`, `Mail.Read` or `full_access_as_app`; the website does not read mail.
6. **Scope Mail.Send to one mailbox (RBAC for Applications).** In Exchange Online PowerShell (`Connect-ExchangeOnline` as an Exchange administrator):

   ```powershell
   # Register the app's service principal in Exchange (AppId = client ID, ObjectId = enterprise application object ID)
   New-ServicePrincipal -AppId <client-id> -ObjectId <enterprise-app-object-id> -DisplayName "Green Valor Website Notifications"

   # A scope that matches only the sending mailbox
   New-ManagementScope -Name "GV Website Sender" -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'info@greenvalorlending.com'"

   # Grant Mail.Send for that scope only
   New-ManagementRoleAssignment -App <client-id> -Role "Application Mail.Send" -CustomResourceScope "GV Website Sender"
   ```

7. **Confirm the scope.** Changes can take 30 minutes to 2 hours to apply.

   ```powershell
   Test-ServicePrincipalAuthorization -Identity <client-id> -Resource info@greenvalorlending.com   # InScope: True
   Test-ServicePrincipalAuthorization -Identity <client-id> -Resource someone.else@greenvalorlending.com   # InScope: False
   ```

8. **Add the settings in Vercel.** **Project > Settings > Environment Variables**, for Production (and Preview only if previews should send real email): `MS365_TENANT_ID`, `MS365_CLIENT_ID`, `MS365_CLIENT_SECRET` (mark it Sensitive), `MS365_SENDER_MAILBOX`. Also set `HEALTHCHECK_TOKEN` to a random value of at least 24 characters. Never use the `NEXT_PUBLIC_` prefix for any of these. Redeploy.
9. **Test.** Replace the token and domain:

   ```bash
   # Configuration report (names and states only, never values) plus a live token request; no email is sent
   curl -H "Authorization: Bearer $HEALTHCHECK_TOKEN" "https://greenvalorlending.com/api/health?live=1"

   # One clearly marked [TEST] email per form, to that form's recipient
   curl -X POST -H "Authorization: Bearer $HEALTHCHECK_TOKEN" -H "Content-Type: application/json" \
     -d '{"action":"send-test-email","form":"get-started"}' https://greenvalorlending.com/api/health
   ```

   `"result":"accepted_for_delivery"` means Graph returned 202. Then check that the email actually arrived in the inbox (and the Sent Items of the sending mailbox). Repeat for `contact` and `careers`, then submit each live form once and confirm the email and its reference number. Error codes: `auth_failed` (wrong tenant, client ID or secret, or the secret expired), `forbidden` (scope missing or not yet applied, step 6–7), `mailbox_not_found` (wrong `MS365_SENDER_MAILBOX`).

10. **Maintain.** Before the secret expires, create a new one, update `MS365_CLIENT_SECRET` in Vercel, redeploy, run step 9, then delete the old secret. If the secret ever leaks, delete it in Entra right away and create a new one. Review the app's sign-in logs under **Enterprise applications > Sign-in logs** if anything looks wrong. A certificate credential can replace the secret later; the site would need a small change for that.

## Who does what

| Step | Who                                   |
| ---- | ------------------------------------- |
| 1–7  | Green Valor's Microsoft 365 admin     |
| 8    | Whoever manages the Vercel project    |
| 9    | Admin or developer, then a team check |
| 10   | Admin, on a calendar reminder         |
