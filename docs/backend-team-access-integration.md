# ShopPilot backend integration — Team Access, Credit and Finance

## Integrated Apps Script source

`backend/ShopPilot-Code-TeamAccess.template.gs` is a consolidated source template containing Team Access, Credit Accounts, Audit & Finance and subscription-status handlers.

**It is not a drop-in production replacement.** CONFIG values and SUPPORT_EMAIL are placeholders. Before deployment, compare the full template with the currently deployed Apps Script project and restore the live values privately. Never commit credentials, spreadsheet IDs or tokens.

## Worker source

`worker/ShopPilot-Worker-TeamAccess.js` includes the Team Access, Credit Accounts, Audit and Finance routes. Automated Daraja/STK Push checkout and callback handling have been removed. Do not restore those routes or add Daraja secrets. Existing M-Pesa/cash transactions can still be entered manually through ShopPilot Money & Accounts; this is not automatic payment verification or subscription activation.

The live Worker has not been checked byte-for-byte against this source. Preserve the existing Firebase and Apps Script environment variables when deploying.

## Team Access security

- Owner identity comes from the central registry UID.
- Employee identity comes from Firebase-verified email, bound to a Firebase UID at first sign-in.
- Active status and permissions are re-read from the private Team Members sheet on each request.
- Shop scope is resolved server-side; browser-supplied shop IDs, UIDs, roles and permissions are not authoritative.
- Employee actions use explicit permissions and default-deny for unmapped actions.
- Team administration and ownership/payment-credential management remain owner-only.

## Credit Accounts

- Customer records and the credit ledger are stored in per-shop sheets.
- Sale prices and stock are read from the shop's Products sheet.
- Credit-sale request IDs are reserved before writing the sale. A timeout can leave a PENDING row that requires manual reconciliation against Sales before retry.
- Repayments reduce the ledger balance and are also recorded as money received in Money & Accounts. They are collections, not new revenue.
- Credit mutations require an online connection and are not queued for offline replay.

## Audit & Finance

- Successful router mutations attempt to append an audit event with server timestamp and verified actor.
- If audit writing fails after a mutation, the API returns success with an auditWarning so the browser does not blindly repeat the completed transaction.
- Audit logs are application-level append-only, not tamper-proof against spreadsheet owners/editors.
- Finance values are derived from ShopPilot records, not independently verified bank or M-Pesa balances.
- Employee performance reports audited activity counts, not sales-value attribution.

## Deployment sequence

1. Back up the currently deployed Apps Script project and its spreadsheet data.
2. Compare the integrated template with the live Apps Script source. Restore CONFIG and SUPPORT_EMAIL privately; do not paste secrets into GitHub.
3. Update the existing Apps Script project with the reviewed integrated source, preserving its deployment identity and access settings.
4. Deploy a new Apps Script web-app version and confirm the existing Worker APPS_SCRIPT_URL still points to the intended deployment.
5. Deploy `worker/ShopPilot-Worker-TeamAccess.js` to the existing Cloudflare Worker. Preserve its Firebase/API and Apps Script environment variables; do not add Daraja credentials.
6. Verify `GET /health` reports version 2.4.
7. Test owner profile, team list, invitation, permission update and deactivate/reactivate with a disposable shop and test employee. Also test existing product, sales, expenses, reports and money-account workflows.
8. Verify that unknown routes return 404 and that employees cannot administer the team or access another shop.

No live Apps Script or Cloudflare deployment is performed by this repository change.