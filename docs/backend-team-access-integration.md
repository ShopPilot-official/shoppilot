# ShopPilot backend integration — Team Access, Credit and Finance

Branch: feature/backend-team-access

## Integrated Apps Script source

`backend/ShopPilot-Code-TeamAccess.template.gs` is a consolidated source template based on the uploaded ShopPilot Apps Script source, with Team Access, audit, Credit Accounts, Finance and subscription handlers added.

**It is not a drop-in production replacement.** CONFIG values and SUPPORT_EMAIL are placeholders. Restore the live values privately from the current Apps Script project, compare every section against the deployed source, and test with a disposable shop. Never commit live credentials or spreadsheet IDs.

## Worker source

`worker/ShopPilot-Worker-TeamAccess.js` is a prepared Worker copy with Team Access, Credit Accounts, Audit and Finance routes. It retains the M-Pesa checkout and callback functions in the source supplied for this branch. The live Worker has not been checked byte-for-byte against this copy. Keep all deployed environment variables and secrets unchanged.

## Team Access security

- Owner identity comes from the central registry UID.
- Employee identity comes from Firebase-verified email, bound to a Firebase UID at first sign-in.
- Active status and permissions are re-read from the private Team Members sheet on each request.
- Shop scope is resolved server-side; browser-supplied shop IDs, UIDs, roles and permissions are not authoritative.
- Employee actions use explicit permissions and default-deny for unmapped actions.
- Team administration, subscription purchase and ownership/payment-credential management remain owner-only.
- Employee membership lookup currently scans shop spreadsheets in the central registry. This may not scale to a large number of shops.

## Credit Accounts

- Customer records and the credit ledger are stored in per-shop sheets.
- Sale prices and stock are read from the shop's Products sheet.
- The unpaid amount increases customer liability; the amount paid at checkout is already recorded on the sale and is not double-counted in the credit ledger.
- Credit-sale request IDs are reserved before writing the sale. A timeout can leave a PENDING row that requires manual reconciliation against Sales before retry.
- Repayments reduce the ledger balance and are also recorded as money received in Money & Accounts. They are collections, not new revenue.
- The dashboard credit mutations require an online connection; they are not put into the offline retry queue.

## Audit & Finance

- Successful router mutations attempt to append an audit event with server timestamp and verified actor.
- If audit writing fails after a mutation, the API returns success with an auditWarning so the browser does not blindly repeat the completed sale or expense.
- Audit logs are application-level append-only, not tamper-proof: spreadsheet owners/editors can still change the underlying sheet.
- Finance summary distinguishes sales revenue, cost of goods, expenses, outstanding credit sales and repayments collected.
- Employee performance reports audited activity counts, not sales-value attribution. Historical transactions are not reliably assigned to individual employees.
- Finance values are derived from ShopPilot records, not independently verified bank or M-Pesa balances.

## Subscription and M-Pesa

- Subscription status exposes the existing Starter/Pro trial and usage model.
- Starter limits are 25 products, 100 sales/month and 100 expenses/month; Pro has no limits.
- Monthly/yearly payment intents use the existing Daraja checkout flow.
- Callback completion requires the private Apps Script Script Property MPESA_CALLBACK_SECRET and validates the stored checkout, amount, phone and receipt before activation.
- Do not alter the live Worker environment or callback secret as part of this source review.

## Before merge or deployment

1. Compare the full template with the currently deployed Apps Script project and restore placeholders privately.
2. Compare the branch Worker with the live Worker, preserving the live M-Pesa environment and routes.
3. Run owner/employee, cross-shop, permission, credit-limit, partial-payment, idempotency, audit, finance and subscription tests on a disposable shop.
4. Run Daraja sandbox success, cancellation, duplicate callback and mismatch tests.
5. Verify all existing products, sales, expenses, reports, settings and money-account features still work.

Neither Apps Script nor Worker has been deployed by these source changes.