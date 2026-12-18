# App Studio safe configuration saving

This feature adds a versioned, owner-controlled store for declarative App Studio blueprints.

## What Save configuration does

- Validates the blueprint structure and enforces size/item limits.
- Requires the verified shop owner on the server; employee requests are denied by the default-deny permission policy and an explicit owner check.
- Uses a script lock and expected-revision check to prevent overlapping or stale saves.
- Saves a backup of the previous saved blueprint before replacing it.
- Stores the approved blueprint in a dedicated `App Studio Config` sheet.
- Stores up to 100 version snapshots in a dedicated `App Studio History` sheet.
- Supports owner-only restore. The current version is backed up before restoring an older version.
- Uses the saved blueprint as the comparison baseline for subsequent App Studio previews.
- Writes apply/restore actions to the existing audit log.

## Important scope boundary

This stores the approved blueprint as a declarative configuration record. It does **not** execute generated code, create business tables, dynamically generate working pages/modules, change navigation, or alter sales, inventory, expenses, customers, money accounts, or existing ShopPilot workflows. The interface states this clearly. A future runtime-renderer project is required before saved blueprints can dynamically transform the application.

## Deployment

The three services deploy separately:

1. Merge the Apps Script changes from `backend/ShopPilot-Code-TeamAccess.template.gs` into the existing integrated Apps Script project. Preserve live CONFIG values and all current functions. Deploy a new web-app version.
2. Deploy `worker/ShopPilot-Worker-TeamAccess.js` to the existing Cloudflare Worker. Preserve existing secrets and environment bindings.
3. Merge the PR to publish `Dashboard.html` through GitHub Pages.

## Verification checklist

- Owner can save a valid configuration.
- Employee cannot save or restore, even if they call the endpoint directly.
- A second save creates a server-side backup of the previous configuration.
- Restore creates a safety backup before replacing the current saved configuration.
- Stale expected revisions are rejected.
- Invalid, oversized, duplicate, or malformed structures are rejected.
- No existing business sheets or business records are modified.
- App Studio preview compares against the saved blueprint after the first save.

The code changes have been reviewed statically in the repository; live deployment and runtime verification still need to be completed in the user's Apps Script, Cloudflare Worker, and ShopPilot app.
