# PR #17 backend review — remediation status

Review date: 2026-12-04
Branch: `feature/backend-team-access`

## Safe cleanup completed
- Removed the duplicate `getDashboardChartData` permission-map key from both the integrated Apps Script template and standalone Team Access module.
- Removed a redundant duplicate email validation branch in the integrated template.

## Blocking issues — do not merge or deploy

1. **The integrated Apps Script router is incomplete.** The Worker has routes for `/subscription/data`, all Credit Accounts endpoints, and Finance endpoints, but the Apps Script switch in the integrated template has no corresponding handlers. Requests routed to these actions will return `Unknown API action`. These endpoints must be implemented and tested before claiming the features work.
2. **The template is not a drop-in replacement.** Its `CONFIG` values and support email are placeholders. The live values must only be restored privately in the existing Apps Script project; never commit secrets.
3. **Team Access is not yet production-verified.** Employee lookup scans shop spreadsheets in the registry on each request. This needs bounded lookup/indexing and tests for multiple invitations, duplicate email membership, UID binding, deactivation, and cross-shop isolation.
4. **Audit logging is not proven append-only.** The module appends events, but spreadsheet protections/retention and coverage need verification. Some actions and non-router changes may not be captured. Audit failures currently produce warnings after the business mutation has already succeeded.
5. **Worker parity is unverified.** The Worker copy must be compared with the deployed Worker before replacement. Preserve the existing M-Pesa checkout and callback configuration and test callbacks independently.
6. **No live integration tests have been run.** Use a disposable test shop and verify owner/employee behavior, permission denial, invitation binding, deactivation, every existing product/sales/expense/account action, and M-Pesa before deployment.

## Required before merge
- Implement missing subscription, credit and finance handlers (or remove routes/UI until implemented).
- Review the full Apps Script and Worker diffs against the currently deployed versions.
- Add a test plan and record successful disposable-shop test results.
- Confirm all configuration values remain out of GitHub.

**Status: NOT READY FOR REVIEW, MERGE, OR DEPLOYMENT.**
