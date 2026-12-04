# ShopPilot Credit Accounts and Audit & Finance — Worker API Contract

This document defines the backend work required to activate the dashboard sections added in this branch. The dashboard deliberately keeps write controls disabled until these routes exist; it must not imply that records have been saved when the Worker does not support them.

## Shared rules

- Every route is authenticated with the existing Firebase ID token in `Authorization: Bearer <token>`.
- Resolve the Firebase UID on the server. Never accept a client-supplied owner UID, actor UID, role, permission set, balance, audit timestamp, or shop ID as authoritative.
- Resolve the caller's shop membership and permissions from trusted server-side records.
- Scope every database query by the authenticated user's shop.
- Use server-generated timestamps (UTC ISO 8601) and server-calculated totals.
- Accept an idempotency `requestId` for every mutation. Replaying the same request must not create a second credit sale, payment, or audit event.
- Return a consistent envelope: `{ "success": true, "data": {} }`; errors return `{ "success": false, "error": "..." }`.
- Validate amounts as finite non-negative numbers, require positive amounts for payments/credit sales, and reject overpayments unless the product explicitly supports customer credit balances.
- Do not expose secrets, full tokens, or unnecessary personal information in audit details.

## Credit Accounts

### `POST /credits/data`
Return the shop's customer credit accounts and summary totals.

Response data:
- `summary.outstanding`
- `summary.customerCount`
- `summary.paymentsReceived`
- `customers[]`: `customerId`, `name`, `phone`, `creditLimit`, `totalCredit`, `totalPaid`, `balance`, `lastActivityAt`, `status`

### `POST /credits/customer/add`
Create a customer account. Payload: `name`, optional `phone`, optional `creditLimit`.

### `POST /credits/customer/update`
Update customer contact details or credit limit. Payload: `customerId` and permitted fields. Do not rewrite historical ledger entries.

### `POST /credits/sale/add`
Record a credit sale. Payload: `customerId`, `items[]` (SKU/product reference and quantity), optional `amountPaidNow`, optional `paymentMethod`, optional `notes`. The Worker must verify product prices and stock using the shop's current records, calculate totals, and atomically record the sale, stock movement, credit ledger entry and audit event. Only the unpaid amount increases the customer's balance.

### `POST /credits/payment/add`
Record a full or partial repayment. Payload: `customerId`, `amount`, `paymentMethod` (Cash, M-Pesa, Bank or Other), optional `reference`, optional `notes`. The Worker calculates the new balance and records an immutable payment/ledger entry and audit event.

### `POST /credits/ledger`
Payload: `customerId`, optional `from`, `to`. Return the customer's chronological credit sales, repayments, adjustments and running balance. Do not allow clients to edit or delete ledger rows.

### `POST /credits/statement`
Payload: `customerId`, optional `from`, `to`. Return a printable/exportable statement derived from ledger entries.

## Audit & Finance

### `POST /audit/data`
Payload: optional `from`, `to`, `actorUid`, `actionType`, `search`, and pagination cursor. Return audit events ordered newest first. The server must enforce whether the caller may view all team activity or only their own.

Each event should include: `eventId`, `occurredAt` (server timestamp), `actorUid`, `actorDisplayName`, `actionType`, `entityType`, `entityId`, `summary`, and safe before/after change metadata where appropriate.

### `POST /finance/summary`
Payload: `period` (`day`, `week`, or `month`), `from`, `to`. Return server-calculated revenue, cost of goods sold, gross profit, expenses, net result, and payment-method totals (Cash, M-Pesa, Bank, Other). Clearly define treatment of refunds, voids, unpaid credit sales and repayments to avoid double-counting.

### `POST /finance/export`
Payload: `format` (`csv`), `from`, `to`, and report type. Authorize export server-side and return a generated CSV or a short-lived authorized download reference. Never expose another shop's records.

### `POST /finance/employee-performance`
Payload: `from`, `to`, optional `actorUid`. Return per-employee verified sales totals, transaction counts and activity counts. Only include actions linked to authenticated team identities.

## Audit integrity and authorization requirements

1. Write audit events in the same database transaction as the business mutation whenever the storage layer supports transactions. If not, use a durable outbox and reconciliation process so successful business writes cannot silently lose their audit event.
2. Audit events are append-only. Do not implement client-facing update/delete routes for audit events. Corrections are new events referencing the original event/record.
3. Derive actor identity from the verified token and server-side membership. Ignore actor identity supplied in request JSON.
4. Check permissions on every route, not just by hiding dashboard buttons. Owners may view all shop activity; employees may only access data explicitly allowed by the owner's permission settings.
5. A credit payment must be idempotent and atomically update the ledger/balance. Never trust a balance sent by the browser.
6. Preserve existing sales, expenses, products and account records. Do not migrate or rewrite existing records as part of enabling these features.
7. Add automated tests for cross-shop access denial, missing permissions, duplicate request IDs, invalid amounts, partial payments, overpayments, immutable audit events and audit creation on failed/successful mutations.

## Activation checklist

- [ ] Implement the routes above in the Cloudflare Worker using its existing storage model.
- [ ] Confirm the storage schema and shop/owner relationship before writing migrations.
- [ ] Add server-side role/permission checks and append-only audit storage.
- [ ] Add integration tests against a disposable test shop.
- [ ] Connect the dashboard forms and tables to these routes.
- [ ] Enable controls only after the Worker routes are deployed and verified.
