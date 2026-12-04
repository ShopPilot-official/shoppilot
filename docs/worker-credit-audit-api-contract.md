# ShopPilot Credit Accounts and Audit & Finance — API contract

The Worker maps the routes below to Apps Script actions. The integrated Apps Script template contains the matching router handlers and shop-scoped spreadsheet logic. Dashboard mutations are online-only where specified.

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

## Team Access routes

| Route | Action | Purpose |
|---|---|---|
| POST /access/profile | getAccessProfile | Resolve owner/employee access profile |
| POST /team/data | getTeamData | List team members |
| POST /team/invite | inviteTeamMember | Invite an employee |
| POST /team/permissions/update | updateTeamPermissions | Update employee permissions |
| POST /team/member/status | updateTeamMemberStatus | Activate/deactivate a member |

## Data and authorization behavior

- All normal API calls require a verified Firebase ID token.
- Apps Script resolves owner/employee context and checks permissions server-side. Unknown employee actions are denied by default.
- The browser never selects the shop ID; records are stored in the resolved private shop spreadsheet.
- Credit sale prices and stock are read from the shop's Products sheet.
- Repayments are recorded in the Credit Ledger and Money Ledger. They increase cash collections but are not counted as new sales revenue.
- Finance export returns CSV content in the authenticated API response.
- Employee performance counts audited actions only.
- Finance values use recorded ShopPilot data and do not verify live bank or M-Pesa balances.
- M-Pesa/cash entries remain manually recordable through Money & Accounts. Automated Daraja/STK Push checkout, callbacks and callback secrets are not part of this integration.

## Known limitations

1. A pending credit-sale reservation after a timeout requires manual comparison with the Sales sheet before retry.
2. Spreadsheet app-level audit logging is not tamper-proof against spreadsheet owners/editors.
3. Employee membership lookup scans shop spreadsheets in the central registry and may not scale to many shops.
4. Existing sales are not reliably attributed to employees; performance is activity counts only.
5. No live integration tests have been run. Test on a disposable shop before relying on these workflows.
6. The Apps Script template's CONFIG and SUPPORT_EMAIL are placeholders and must be restored privately before deployment.

Source preparation only. No deployment has occurred.