# Credit Accounts & Audit Finance — implementation notes

## Scope
Add the Credit Accounts and Audit & Finance dashboard sections without changing existing inventory, sales, expense, or money-account behavior.

## Frontend files
- `Dashboard.html`: navigation and page sections for Credit Accounts and Audit & Finance.
- `docs/worker-credit-audit-api-contract.md`: route contract, security requirements, data fields and activation checklist.

## Credit Accounts behavior to implement
- Customer directory with name, phone and optional credit limit.
- Credit sale recording with server-side product/stock/price validation.
- Full and partial repayments, with server-calculated outstanding balance.
- Customer ledger, statement, last activity and overdue status.
- Every mutation idempotent and recorded in the audit trail.

## Audit & Finance behavior to implement
- Append-only server audit events with verified actor UID and server timestamp.
- Financial summaries by day/week/month, including revenue, COGS, gross profit, expenses, net result and payment channel totals.
- CSV export with shop-level authorization.
- Employee performance based on verified account identities and date filters.
- Corrections represented as new events, never silent deletion of history.

## Important integration boundary
The current Worker source is not present in this repository. Do not invent storage structures or activate fake client-side persistence. Implement the backend against the existing Worker storage model first, then connect the UI. The dashboard controls remain disabled until the corresponding server routes are deployed and verified.

## Acceptance tests
- Cross-shop reads/writes are denied.
- Employee permission checks are enforced by the Worker.
- Duplicate request IDs do not duplicate mutations.
- Partial repayment decreases balance correctly.
- Invalid, negative and unauthorized payments are rejected.
- Audit events are written with the authenticated actor and server time.
- Audit events cannot be updated or deleted through application routes.
- Existing records remain unchanged.
