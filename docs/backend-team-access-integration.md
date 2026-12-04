# ShopPilot backend Team Access integration

Branch: `feature/backend-team-access`

## Files added

- `backend/ShopPilot-TeamAccess.gs` — isolated Apps Script module. It does not replace the existing `Code.gs` or contain your live CONFIG values.
- `worker/ShopPilot-Worker-TeamAccess.js` — copy of the existing Worker v2.2 with the five Team Access routes added and health version changed to 2.3.

Neither file has been deployed. Do not replace the live Apps Script or Worker yet.

## Required Apps Script router integration

Add `backend/ShopPilot-TeamAccess.gs` as a new `.gs` file in the existing Apps Script project. Keep the current `Code.gs`, `CONFIG`, `doGet()`, Firebase verification and M-Pesa functions.

In `doPost(e)`, retain the existing JSON parsing, ID-token requirement, and:

```js
const user = verifyFirebaseUser_(body.idToken);
```

Keep the `createShop` special case immediately after Firebase verification. For all other actions, replace the owner-only lookup:

```js
const ss = getShopSpreadsheet_(user.uid);
if (!ss) {
  throw new Error("No shop found. Please create your shop first.");
}
```

with:

```js
const context = resolveShopContext_(user);
const ss = context.ss;
enforceActionPermission_(context, body.action);
```

Then add these cases to the existing `switch (body.action)`:

```js
case "getAccessProfile":
  data = getAccessProfile_(context);
  break;

case "getTeamData":
  data = getTeamData_(context);
  break;

case "inviteTeamMember":
  message = inviteTeamMember_(context, body, user).message;
  break;

case "updateTeamPermissions":
  message = updateTeamPermissions_(context, body).message;
  break;

case "updateTeamMemberStatus":
  message = updateTeamMemberStatus_(context, body).message;
  break;

case "getAuditTrail":
  data = getAuditTrail_(context, body);
  break;

case "getFinanceSummary":
  data = getFinanceSummary_(context);
  break;
```

The module returns an access profile with `role` and a permission object, matching the dashboard's `/access/profile` expectation. Team invitation, permission update and status requests accept the dashboard's existing `email` and `permissions` object payloads.

## Authorization behavior

- Owner identity is derived from the existing registry UID.
- Employees are matched to an invitation by the email returned by Firebase after server-side token verification. A verified email is bound to one Firebase UID on first sign-in.
- An employee's active status and permissions are re-read from the shop's private Team Members sheet for every request. Deactivation therefore blocks the next request.
- Shop spreadsheet selection comes from the server-side registry/membership records, never a browser-supplied shop ID.
- Owner-only team management remains owner-only.
- Employee permissions use a default-deny mapping. Unmapped actions are denied until deliberately assigned a permission.
- Employee permissions do not include subscription/payment credential management or shop ownership actions.

## Important work still required before activation

1. **Wire audit events into the existing mutation flow.** The module creates an append-only Audit Log and provides `appendAuditEvent_`, but the existing router must call it after each successful business mutation. Do not claim all activity is audited until this is wired and verified.
2. Add granular credit and finance permissions to the existing credit/finance routes as those implementations are added. The current module maps their planned actions, but it does not implement the Credit Accounts ledger or finance export/employee performance endpoints.
3. Resolve the existing Dashboard's role and permission handling against this profile response before deploying.
4. Test owner access, invited employee first login, wrong email, UID rebind attempts, inactive employee, missing permissions, cross-shop access and all existing owner actions on a disposable test shop.
5. Review Apps Script execution quotas and spreadsheet scale. Employee lookup currently scans the central registry's shop spreadsheets by invitation email; for larger deployments, add a server-managed employee-to-shop index with integrity checks.

## Worker routes added

- `POST /access/profile` → `getAccessProfile`
- `POST /team/data` → `getTeamData`
- `POST /team/invite` → `inviteTeamMember`
- `POST /team/permissions/update` → `updateTeamPermissions`
- `POST /team/member/status` → `updateTeamMemberStatus`

The Worker continues to authenticate the Firebase bearer token and forward the ID token to Apps Script. Existing routes, Daraja checkout and callback functions are unchanged in the prepared copy.

## Security and deployment

- Never commit the real Apps Script `CONFIG` values, Firebase API key, spreadsheet IDs, or payment secrets to GitHub.
- Keep the existing Worker environment variables and secrets unchanged.
- Do not deploy until the router integration, audit wiring, permission coverage, and source review are complete.
- Keep the existing Apps Script Web App URL and Worker URL when deploying a reviewed version.
- This is source preparation only; it is not live or tested.
