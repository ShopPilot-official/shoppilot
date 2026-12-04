# ShopPilot PR #17 — implementation and verification notes

Review date: 2026-12-04
Branch: `feature/backend-team-access`

## Implemented in this branch

- Integrated owner/employee context resolution into the Apps Script request router. Identity is derived from a Firebase-verified token; shop scope and permissions come from the registry and the shop's Team Members sheet.
- Added Team Access routes and dashboard workflows for invitations, permission updates and member activation/deactivation.
- Added Credit Accounts routes and dashboard workflows for customer creation/editing, credit sales, repayments, ledgers and statements.
- Added Audit & Finance routes for audit history, finance summary/export and employee activity counts.
- Added Starter/Pro subscription status and usage limits, plus the Daraja payment-intent flow.
- Kept the Apps Script template sanitized: production CONFIG values and support email must be restored privately after comparison with the deployed project.
- Added a per-payment random callback token. The payment log stores its SHA-256 hash; the Worker sends the token on callback and Apps Script clears the hash after finalization. The shared Worker-to-Apps-Script secret remains server-side.
- Corrected callback phone normalization and made checkout-reference updates lock-protected and idempotent.
- Made credit repayments recoverable across partial failures: a repayment is first reserved as `PAYMENT_PENDING`, then a uniquely marked Money Ledger receipt is posted, and only then is the credit ledger entry finalized as `PAYMENT`. Retrying the same request ID resumes safely without duplicating the receipt. A different repayment is blocked while one is pending reconciliation.
- Credit-sale reservations remain visible as `PENDING` after ambiguous failure so a second sale cannot silently duplicate a partially written sale.

## Static checks run

- All five Dashboard script blocks parse successfully.
- Integrated Apps Script template parses successfully as JavaScript.
- Cloudflare Worker parses successfully as JavaScript after accounting for its module export.
- All 37 Worker route action mappings have corresponding Apps Script router cases.
- Main branch is included in the feature branch history; GitHub reports the PR mergeable.
- These checks validate syntax and route presence, not runtime behavior against Google services or Safaricom.

## Required private configuration and external verification

1. Compare this sanitized Apps Script template against the currently deployed Apps Script source. Restore the live CONFIG values and support email privately; do not commit credentials, API keys or spreadsheet IDs.
2. Confirm the Worker branch copy matches the currently deployed Worker. Preserve and verify all existing Cloudflare environment variables.
3. Confirm the Apps Script Script Property `MPESA_CALLBACK_SECRET` matches the Worker secret.
4. Test on a disposable shop with owner and employee accounts: invitations, first verified login, permission denial, deactivation, reactivation and cross-shop isolation.
5. Test products, sales, expenses, accounts, credits, repayments, pending-repayment retry, pending-credit-sale reconciliation, audit history, finance calculations and CSV export.
6. Run Daraja sandbox tests for successful, failed, delayed, duplicate and mismatched callbacks. Confirm subscription activation occurs once and only after server-side transaction verification.
7. Check Apps Script quotas and performance for employee membership lookup, which currently scans shop spreadsheets in the central registry.

## Known design limits

- Audit history is application-level append-only, not tamper-proof against spreadsheet owners/editors.
- Employee performance is audited action counts, not sales-value attribution.
- Finance summaries use recorded ShopPilot transactions; they do not independently verify bank or M-Pesa balances.
- An interrupted credit sale may require manual comparison with the Sales sheet before its pending reservation can be safely reconciled.
- Employee lookup by email scans registered shop spreadsheets and may need a trusted index as the service scales.

## Status

The branch has passed static syntax and route-contract checks. Live Apps Script, Firebase, Google Sheets, Cloudflare and Safaricom integration tests have not been run from this repository environment.