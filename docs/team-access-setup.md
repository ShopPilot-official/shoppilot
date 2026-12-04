# Team Access backend setup

This branch contains the Team Access dashboard UI. The server-side implementation is prepared separately and is not deployed.

## Apps Script integration

Use the prepared `ShopPilot-Apps-Script-TeamAccess-v1.gs` file as a reference. It is a full copy of the existing Apps Script backend with the Team Access additions. Before using it, preserve the real values already present in your existing `CONFIG` and `SUPPORT_EMAIL`; the prepared copy deliberately replaces those values with placeholders.

The integration changes:
- `doPost` resolves the authenticated user as either the shop owner or an invited employee.
- Shop membership is found from the shop's private `Team Members` sheet, using the verified Firebase email and UID.
- Each employee request rechecks membership status and permissions.
- Owner-only team management actions are protected server-side.
- Invitations are email-based. Employees create their own Firebase account and verify the same email; ShopPilot does not generate or store passwords.
- The server records successful API activity in a shop-specific `Audit Log` sheet.

## Worker routes to add

| Route | Apps Script action |
|---|---|
| `POST /access/profile` | `getAccessProfile` |
| `POST /team/data` | `getTeamData` |
| `POST /team/invite` | `inviteTeamMember` |
| `POST /team/permissions/update` | `updateTeamPermissions` |
| `POST /team/member/status` | `updateTeamMemberStatus` |

The Worker must continue authenticating the Firebase bearer token and forwarding that verified token to Apps Script. Do not trust a UID, shop ID, role, or permission set sent by the browser.

## Important deployment notes

- This is not yet deployed or live-tested.
- The current Apps Script backend uses the authenticated Firebase UID to find the owner's shop. Team Access extends that lookup and must be installed as one coordinated change.
- The dashboard currently permits offline mode only for owners. Employees need an online membership check so deactivation and permission changes take effect.
- The existing M-Pesa checkout and callback code must remain unchanged.
- Do not commit Firebase private keys, service-account credentials, or live configuration secrets.
- Review the generated code carefully before replacing the deployed Apps Script project.
