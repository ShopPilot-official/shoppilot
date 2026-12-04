# ShopPilot Credit Accounts and Audit & Finance — API contract

Branch: feature/backend-team-access

The Worker already maps these HTTP paths to Apps Script actions. The integrated Apps Script template now contains the matching router handlers and shop-scoped spreadsheet logic. The dashboard calls these routes online; credit mutations and CSV export are intentionally not queued for offline replay.

## Routes

| Route | Action | Purpose |
|---|---|---|
| POST /credits/data | getCreditAccounts | Customer balances and totals |
| POST /credits/customer/add | addCreditCustomer | Create a customer |
| POST /credits/customer/update | updateCreditCustomer | Update contact details, credit limit or status |
| POST /credits/sale/add | addCreditSale | Record a sale against a customer account |
| POST /credits/payment/add | addCreditPayment | Record a full or partial repayment |
| POST /credits/ledger | getCreditLedger | Read a customer's ledger |
| POST /credits/statement | getCreditStatement | Read a customer statement |
| POST /audit/data | getAuditTrail | Read recent audit events |
| POST /finance/summary | getFinanceSummary | Revenue, COGS, profit, expenses and collections |
| POST /finance/export | exportFinanceReport | Download a CSV summary |
| POST /finance/employee-performance | getEmployeePerformance | Employee audited activity counts |
| POST /subscription/data | getSubscription | Subscription state and usage |

## Data behavior

- All records are stored in the already-resolved private shop spreadsheet. The browser never selects the shop ID.
- Credit sale prices and stock are read from the shop's Products sheet. Only the unpaid amount is posted to the customer liability ledger.
- Credit-sale requests reserve a unique request ID before recording the sale. If execution is interrupted, a visible PENDING ledger row remains for manual reconciliation; do not delete it or blindly retry.
- Repayments are recorded in the Credit Ledger and Money Ledger. They increase cash collections but are not counted as new sales revenue.
- The ledger stores server timestamps and verified actor UID/email. It has no application update/delete route.
- Finance export returns CSV content in the authenticated API response; the dashboard creates a local download.
- Employee performance counts audited actions only. It does not claim verified sales-value attribution because historical sales are not consistently linked to individual employees.
- Subscription status uses a 7-day Pro trial, Starter limits of 25 products, 100 sales/month and 100 expenses/month, and the existing monthly/yearly Pro payment intents.
- The existing Worker M-Pesa callback verifies the transaction with Daraja STK Query before sending a secret-authenticated completion request to Apps Script. The real callback secret remains in Apps Script Script Properties.

## Authorization

- Every normal API call requires the existing verified Firebase ID token.
- The Apps Script resolves owner/employee context and checks the action permission server-side. Unknown employee actions are denied by default.
- Team administration and subscription purchase remain owner-only.
- Finance export is owner-only unless the caller has finance.export. Employee performance is owner-only. Audit data requires owner status or audit.view_all.
- The callback completion action bypasses Firebase only because it requires the private MPESA_CALLBACK_SECRET in Apps Script Script Properties and validates the stored checkout, amount, phone and receipt.

## Known limitations — do not call this production-verified

1. A pending credit-sale reservation after a timeout requires manual comparison with the Sales sheet before retry.
2. Google Sheets app-level append-only audit logging is not tamper-proof against spreadsheet owners/editors.
3. Employee membership lookup scans shop spreadsheets in the central registry and may not scale to many shops.
4. Existing sales are not reliably attributed to employees; performance is activity counts only.
5. Finance numbers use recorded ShopPilot data and do not verify live bank or M-Pesa balances.
6. No disposable-shop integration tests or live Daraja callback tests have been run.
7. The template's CONFIG and SUPPORT_EMAIL remain placeholders and must be restored privately after comparison with the deployed Apps Script project.

## Required tests before merge/deploy

- Owner and employee sign-in; wrong email; UID rebind; deactivation; cross-shop isolation.
- Each permission denied when absent and allowed when granted.
- Duplicate credit sale/payment request IDs; partial payment; full payment; overpayment; credit limit; invalid stock and price changes.
- Reconcile PENDING credit-sale rows after simulated interruption.
- Credit repayment appears in Money & Accounts and cash collections without increasing revenue.
- Finance date filters and CSV output.
- Existing product, sale, expense, report, settings and account workflows.
- Daraja sandbox success, cancellation, duplicate callback and mismatched amount/phone/receipt.

Source preparation only. No deployment has occurred.