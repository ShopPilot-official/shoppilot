# App Studio live configuration baseline

This change adds a read-only comparison baseline for ShopPilot App Studio previews.

## What it does

- Adds the authenticated `POST /app/configuration` Worker route.
- Routes the request to Apps Script as `getShopAppConfiguration`.
- Uses the current ShopPilot release manifest for live navigation and module names.
- Reads real sheet names and detected header fields from the signed-in shop's private spreadsheet.
- Compares the editable App Studio blueprint with that baseline and labels items Added, Existing, Modified (entity fields), or Removed.
- Does not create sheets, apply a blueprint, alter permissions, or modify sales, stock, expenses, customers, or other business records.

The baseline is read-only. It is a comparison of the currently shipped ShopPilot workspace structure and the shop's actual spreadsheet schema; it is not an app-configuration deployment engine.

## Deployment order

These components deploy separately. Merging this PR only publishes the GitHub Pages frontend.

1. **Apps Script:** In the existing deployed ShopPilot Apps Script project, merge the changes from `backend/ShopPilot-Code-TeamAccess.template.gs` into the existing integrated backend. Preserve the live `CONFIG` values and all existing functions. Add the `getShopAppConfiguration` switch case, the `getShopAppConfiguration: "settings.view"` permission mapping, and the `SP_APP_...` constants plus `getShopAppConfiguration_()` helper. Deploy a new Apps Script web-app version.
2. **Cloudflare Worker:** Update the existing Worker from `worker/ShopPilot-Worker-TeamAccess.js` and deploy it. Preserve its existing environment bindings and secrets.
3. **GitHub Pages:** Merge the PR after reviewing. Pages publishes the frontend automatically.

## Verification

Sign in to a shop, open App Studio, generate a blueprint, and continue to Preview. The preview should load the active baseline and show status labels. If the endpoint is not deployed yet, the preview reports that it could not load the baseline rather than pretending a comparison succeeded.

For a new release that changes ShopPilot navigation or core modules, update `SP_APP_BASELINE_PAGES` and `SP_APP_BASELINE_MODULES` in the Apps Script backend template to match the shipped dashboard.
