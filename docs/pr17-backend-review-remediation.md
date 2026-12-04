# PR #17 backend review — remediation status

Review date: 2026-12-04
Branch: feature/backend-team-access

## Source changes prepared
- Removed duplicate permission-map entry and redundant email validation.
- Added Apps Script router cases and handlers for subscription status, Credit Accounts, finance summary/export and employee activity reporting.
- Added per-shop Credit Customers and Credit Ledger sheets, server-calculated balances, customer credit limits, partial repayments, request-ID duplicate protection, and a visible pending state for interrupted credit-sale processing.
- Added Starter/Pro subscription status and usage calculations, Starter usage checks on product/sale/expense creation, and the existing verified Daraja payment-intent/callback flow. Callback completion requires the Apps Script Script Property secret and validates amount, phone and receipt before activation.
- Finance summary distinguishes sales revenue from cash collected and credit repayments. Employee performance reports audited action counts, not sales-value attribution.
- Preserved the existing Worker checkout/callback source in the branch; no Worker replacement or deployment was performed.

## Static checks performed
- Confirmed each of the 12 Worker action mappings for subscription, credit, audit and finance has a corresponding Apps Script switch case and handler.
- Confirmed the integrated source contains the payment-intent, callback verification and subscription activation functions.
- Fixed a missing Apps Script router mapping for `createPaymentIntent` and `updatePaymentIntent`; both are owner-only by default and now have matching Worker routes.
- Compared the branch Worker with the Worker source uploaded on 2026-12-04: the existing route, Firebase authentication, checkout and callback code is retained; the branch adds Team Access, Credit Accounts, Audit & Finance routes and updates the health version. This comparison does not prove the uploaded file matches the live deployed Worker.
- Static route check: all 37 Worker route actions have matching Apps Script switch cases. Dashboard script blocks and the integrated Apps Script template pass JavaScript syntax parsing.
- Added a guard preventing repayments while a customer's credit-sale reservation remains `PENDING`; finance now reports current outstanding credit separately from period revenue.
- Confirmed the duplicate permission key is gone.

## Additional hardening in this review
- Employee membership resolution now fails closed when a verified email is associated with multiple shops; it will not silently choose the first registry match.
- Credit sales and repayments are blocked for a customer with an unresolved `PENDING` credit-sale reservation.
- M-Pesa callbacks now use a per-payment random token in the callback path. Apps Script stores only its SHA-256 hash and clears it after a successful or failed finalization. The Worker still authenticates its internal Apps Script completion request with the shared callback secret. Callback activation is serialized and checks the exact order amount, normalized phone, valid receipt format, and receipt reuse. The per-payment URL token remains a bearer credential while pending; keep edge/provider URL logging restricted.
- Dashboard Credit Accounts now includes an edit action for customer name, phone, credit limit and active/inactive status.
- Fixed an escaped-whitespace regex in payment callback phone comparison and made payment-intent checkout-reference updates lock-protected and idempotent.
- Replaced the shared secret in the externally registered callback URL with a per-payment UUID token; only its hash is stored in the payment log and the token is invalidated after finalization.
- Rechecked the current branch: 37 Worker API routes map to Apps Script switch cases; all 60 permission controls in the dashboard use known server permission keys; dashboard script blocks, Worker and Apps Script template pass JavaScript syntax parsing; no duplicate HTML IDs were found.

## Still not production-ready
1. Configuration and live-source parity: template CONFIG and SUPPORT_EMAIL remain placeholders. Compare against the deployed Apps Script source and restore live values privately; never commit secrets.
2. Worker parity: the branch Worker is a prepared copy. It has not been compared byte-for-byte with the live deployed Worker. Keep all live environment variables and M-Pesa settings unchanged.
3. No live integration tests: no disposable-shop tests have been run. Verify owner/employee access, cross-shop isolation, permissions, customer credit limits, partial repayments, duplicate requests, pending credit-sale recovery, subscriptions, successful/failed/duplicate Daraja callbacks, and all existing product/sales/expense/account flows.
4. Credit-sale recovery: an interrupted sale can leave a visible PENDING ledger reservation. It must be reconciled against the Sales sheet before retrying; do not simply delete the reservation.
5. Audit integrity: the application only appends events, but Google Sheets owners/editors can still alter the sheet. This is not tamper-proof immutable storage. Audit failures return a warning after the business mutation to avoid accidental duplicate retries.
6. Employee lookup scale: employee membership resolution currently scans shop spreadsheets in the registry. This may become slow or exceed Apps Script quotas as the number of shops grows; add a trusted indexed lookup before scaling.
7. Finance accuracy boundaries: existing sales are not consistently attributed to employees. Employee performance is therefore activity counts only. Historical credit repayment records begin when the Credit Ledger is introduced. Finance summary is based on recorded transactions, not verified provider balances.
8. Live integration and configuration: the dashboard routes are connected to the Worker contract, but this repository review cannot execute Apps Script against Google Sheets, Firebase, Cloudflare or Safaricom. CONFIG, SUPPORT_EMAIL, Apps Script Script Properties, Worker secrets and the deployed source must be reconciled privately before a controlled staging deployment. Test the subscription checkout and callback end-to-end before enabling paid upgrades.

## Status
The branch contains the integrated dashboard, Worker routes and Apps Script template, with static syntax, route and permission-key checks completed. PR #17 remains a draft and is **not approved for merge or deployment**. Live source parity, private configuration restoration, disposable-shop tests, and M-Pesa staging tests remain mandatory. No production deployment has been performed.