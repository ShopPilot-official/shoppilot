/*
 * ShopPilot Team Access backend module
 * Add this file to the existing Apps Script project as TeamAccess.gs.
 * It deliberately contains no CONFIG values, credentials, or duplicate doPost().
 *
 * Integration is required: see docs/backend-team-access-integration.md.
 */

const SP_TEAM_SHEET = "Team Members";
const SP_AUDIT_SHEET = "Audit Log";
const SP_TEAM_HEADERS = [
  "Firebase UID", "Name", "Email", "Status", "Permissions JSON",
  "Invited At", "Invited By UID", "Last Seen"
];
const SP_AUDIT_HEADERS = [
  "Event ID", "Timestamp", "Actor UID", "Actor Email", "Actor Role",
  "Action", "Target", "Details JSON"
];

const SP_PERMISSION_KEYS = [
  "dashboard.view",
  "products.view", "products.create", "products.update", "products.delete",
  "sales.view", "sales.create", "sales.update", "sales.delete",
  "expenses.view", "expenses.create", "expenses.update", "expenses.delete",
  "reports.view", "reports.export",
  "accounts.view", "accounts.create", "accounts.reconcile",
  "credits.view", "credits.create_customer", "credits.update_customer",
  "credits.create_sale", "credits.record_payment", "credits.view_ledger",
  "audit.view_all", "finance.view", "finance.export",
  "finance.employee_performance",
  "settings.view", "settings.update"
];

// No employee permission is defined for ownership, subscriptions, payment
// credentials, account transfer, or team administration.
const SP_ACTION_PERMISSION = {
  getDashboardData: "dashboard.view",
  getDashboardChartData: "dashboard.view",
  getProducts: "products.view", addProduct: "products.create",
  editProduct: "products.update", deleteProduct: "products.delete",
  getSales: "sales.view", addSale: "sales.create",
  editSale: "sales.update", deleteSale: "sales.delete",
  getExpenses: "expenses.view", addExpense: "expenses.create",
  editExpense: "expenses.update", deleteExpense: "expenses.delete",
  getReports: "reports.view",
  getShopSettings: "settings.view", saveShopSettings: "settings.update",
  getAccounts: "accounts.view", addMoneyEntry: "accounts.create",
  saveReconciliation: "accounts.reconcile",
  getCreditAccounts: "credits.view",
  addCreditCustomer: "credits.create_customer",
  updateCreditCustomer: "credits.update_customer",
  addCreditSale: "credits.create_sale",
  addCreditPayment: "credits.record_payment",
  getCreditLedger: "credits.view_ledger",
  getCreditStatement: "credits.view",
  getAuditTrail: "audit.view_all",
  getFinanceSummary: "finance.view",
  exportFinanceReport: "finance.export",
  getEmployeePerformance: "finance.employee_performance"
};

function spTeamSheet_(ss, create) {
  let sh = ss.getSheetByName(SP_TEAM_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(SP_TEAM_SHEET);
    sh.getRange(1, 1, 1, SP_TEAM_HEADERS.length).setValues([SP_TEAM_HEADERS]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function spAuditSheet_(ss, create) {
  let sh = ss.getSheetByName(SP_AUDIT_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(SP_AUDIT_SHEET);
    sh.getRange(1, 1, 1, SP_AUDIT_HEADERS.length).setValues([SP_AUDIT_HEADERS]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function spRegistryRows_() {
  const registry = SpreadsheetApp.openById(CONFIG.REGISTRY_ID);
  const sh = registry.getSheets()[0];
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
}

/**
 * Resolve the shop from verified Firebase identity only.
 * Client-supplied shop IDs, roles, UIDs and permissions are never used.
 */
function resolveShopContext_(user) {
  if (!user || !user.uid || !user.email) {
    throw new Error("Verified account identity is required.");
  }

  const rows = spRegistryRows_();

  // Owner path: the registry UID is authoritative.
  const owned = rows.find(r => String(r[0]) === String(user.uid));
  if (owned) {
    if (!owned[3]) throw new Error("Shop spreadsheet ID is missing.");
    return { ss: SpreadsheetApp.openById(String(owned[3])), role: "owner",
      uid: user.uid, email: user.email, permissions: SP_PERMISSION_KEYS.slice() };
  }

  // Employee path: locate only a pending/active invitation for the verified
  // email. UID is bound on first verified sign-in and cannot later be swapped.
  const email = String(user.email).trim().toLowerCase();
  for (let i = 0; i < rows.length; i++) {
    const spreadsheetId = rows[i][3];
    if (!spreadsheetId) continue;
    const ss = SpreadsheetApp.openById(String(spreadsheetId));
    const sh = spTeamSheet_(ss, false);
    if (!sh || sh.getLastRow() < 2) continue;

    const data = sh.getRange(2, 1, sh.getLastRow() - 1, SP_TEAM_HEADERS.length).getValues();
    for (let j = 0; j < data.length; j++) {
      const row = data[j];
      if (String(row[2] || "").trim().toLowerCase() !== email) continue;

      const status = String(row[3] || "").trim();
      if (status === "Inactive" || status === "Removed") {
        throw new Error("Your ShopPilot team access is inactive. Contact the shop owner.");
      }
      if (status !== "Invited" && status !== "Active") continue;

      const storedUid = String(row[0] || "").trim();
      if (storedUid && storedUid !== String(user.uid)) {
        throw new Error("This invitation is already linked to another account.");
      }

      const lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        const liveRow = j + 2;
        const currentUid = String(sh.getRange(liveRow, 1).getValue() || "").trim();
        const currentStatus = String(sh.getRange(liveRow, 4).getValue() || "").trim();
        if (currentUid && currentUid !== String(user.uid)) {
          throw new Error("This invitation is already linked to another account.");
        }
        if (currentStatus === "Inactive" || currentStatus === "Removed") {
          throw new Error("Your ShopPilot team access is inactive. Contact the shop owner.");
        }
        sh.getRange(liveRow, 1).setValue(user.uid);
        sh.getRange(liveRow, 4).setValue("Active");
        sh.getRange(liveRow, 8).setValue(new Date());
      } finally {
        lock.releaseLock();
      }

      let permissions = [];
      try { permissions = JSON.parse(String(row[4] || "[]")); } catch (_) {}
      return { ss: ss, role: "employee", uid: user.uid, email: user.email,
        memberRow: j + 2, permissions: permissions.filter(p => SP_PERMISSION_KEYS.includes(p)) };
    }
  }

  throw new Error("No shop membership was found for this account.");
}

function enforceActionPermission_(context, action) {
  if (context.role === "owner") return;
  if (action === "getAccessProfile") return;
  const required = SP_ACTION_PERMISSION[action];
  // Default deny: any future or unclassified action is owner-only until
  // an explicit permission mapping is added and reviewed.
  if (!required || !context.permissions.includes(required)) {
    throw new Error("You do not have permission to perform this action.");
  }
}

function getAccessProfile_(context) {
  return { role: context.role, permissions: context.role === "owner" ? SP_PERMISSION_KEYS.reduce((out, key) => { out[key] = true; return out; }, {}) : context.permissions.reduce((out, key) => { out[key] = true; return out; }, {}) };
}

function getTeamData_(context) {
  if (context.role !== "owner") throw new Error("Only the shop owner can manage team access.");
  const sh = spTeamSheet_(context.ss, true);
  const last = sh.getLastRow();
  const members = last < 2 ? [] : sh.getRange(2, 1, last - 1, SP_TEAM_HEADERS.length)
    .getValues().map((r, i) => ({
      rowNumber: i + 2, uid: String(r[0] || ""), name: String(r[1] || ""),
      email: String(r[2] || ""), status: String(r[3] || ""),
      permissions: spParsePermissions_(r[4]).reduce((out, key) => { out[key] = true; return out; }, {}),
      invitedAt: r[5], lastSeen: r[7]
    }));
  return { members: members, permissionKeys: SP_PERMISSION_KEYS.slice() };
}

function spNormalizePermissions_(value) {
  // Dashboard sends { "products.view": true, ... }; older API callers may
  // send an array. Store a canonical array server-side.
  const values = Array.isArray(value) ? value :
    value && typeof value === "object"
      ? Object.keys(value).filter(key => value[key] === true)
      : [];
  return Array.from(new Set(values.filter(p => SP_PERMISSION_KEYS.includes(p))));
}

function spParsePermissions_(value) {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.filter(p => SP_PERMISSION_KEYS.includes(p)) : [];
  } catch (_) { return []; }
}

function inviteTeamMember_(context, body, actor) {
  if (context.role !== "owner") throw new Error("Only the shop owner can invite team members.");
  const name = cleanText_(body.name, "employee name", 100);
  const email = cleanText_(body.email, "employee email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  if (email === String(actor.email).toLowerCase()) throw new Error("The shop owner cannot be invited as an employee.");
  const permissions = spNormalizePermissions_(body.permissions);
  const sh = spTeamSheet_(context.ss, true);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let rowNumber;
  try {
    const last = sh.getLastRow();
    const existing = last < 2 ? [] : sh.getRange(2, 1, last - 1, SP_TEAM_HEADERS.length).getValues();
    const index = existing.findIndex(r => String(r[2] || "").trim().toLowerCase() === email);
    if (index >= 0 && ["Active", "Invited"].includes(String(existing[index][3]))) {
      throw new Error("This email already has an active or pending team invitation.");
    }
    rowNumber = index >= 0 ? index + 2 : sh.getLastRow() + 1;
    sh.getRange(rowNumber, 1, 1, SP_TEAM_HEADERS.length).setValues([[
      "", name, email, "Invited", JSON.stringify(permissions), new Date(),
      actor.uid, ""
    ]]);
  } finally { lock.releaseLock(); }

  let emailSent = false;
  try {
    const link = "https://fixitai-official.github.io/shoppilot/";
    MailApp.sendEmail({
      to: email,
      subject: "You have been invited to ShopPilot",
      body: "Hello " + name + ",\n\nYou have been invited to access a ShopPilot shop. Create or sign in to your ShopPilot account using this same verified email address: " + email + ".\n\nOpen ShopPilot: " + link + "\n\nYour access will be linked after you sign in with this verified email. Contact the shop owner if you were not expecting this invitation."
    });
    emailSent = true;
  } catch (err) {
    console.error("Team invitation email failed:", err);
  }

  return { success: true, message: emailSent
    ? "Invitation created and email sent."
    : "Invitation created, but the email could not be sent. Share the sign-in link with the invited person.",
    emailSent: emailSent };
}

function updateTeamPermissions_(context, body) {
  if (context.role !== "owner") throw new Error("Only the shop owner can change team permissions.");
  const row = Number(body.rowNumber);
  if (!Number.isInteger(row) || row < 2) throw new Error("Invalid team member.");
  const sh = spTeamSheet_(context.ss, false);
  if (!sh || row > sh.getLastRow()) throw new Error("Team member was not found.");
  const email = String(sh.getRange(row, 3).getValue() || "");
  if (!email) throw new Error("Team member was not found.");
  const email = String(body.email || "").trim().toLowerCase();
  if (!email) throw new Error("Team member email is required.");
  const last = sh.getLastRow();
  const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, SP_TEAM_HEADERS.length).getValues();
  const index = rows.findIndex(r => String(r[2] || "").trim().toLowerCase() === email);
  if (index < 0) throw new Error("Team member was not found.");
  const permissions = spNormalizePermissions_(body.permissions);
  sh.getRange(index + 2, 5).setValue(JSON.stringify(permissions));
  return { success: true, message: "Team permissions updated." };
}

function updateTeamMemberStatus_(context, body) {
  if (context.role !== "owner") throw new Error("Only the shop owner can change team member status.");
  const email = String(body.email || "").trim().toLowerCase();
  const requested = String(body.status || "").toLowerCase();
  const status = requested === "active" ? "Active" : requested === "inactive" ? "Inactive" : "";
  if (!email || !status) throw new Error("Invalid team member status request.");
  const sh = spTeamSheet_(context.ss, false);
  if (!sh) throw new Error("Team member was not found.");
  const last = sh.getLastRow();
  const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, SP_TEAM_HEADERS.length).getValues();
  const index = rows.findIndex(r => String(r[2] || "").trim().toLowerCase() === email);
  if (index < 0) throw new Error("Team member was not found.");
  sh.getRange(index + 2, 4).setValue(status);
  return { success: true, message: status === "Active"
    ? "Team member reactivated." : "Team member deactivated." };
}

function appendAuditEvent_(context, action, body, result) {
  const sh = spAuditSheet_(context.ss, true);
  const target = String(
    body && (body.sku || body.email || body.rowNumber || body.customerName) || ""
  ).slice(0, 120);
  const safeDetails = {
    success: !!result,
    target: target,
    message: result && result.message ? String(result.message).slice(0, 240) : ""
  };
  sh.appendRow([
    Utilities.getUuid(), new Date(), context.uid, context.email,
    context.role, String(action || "").slice(0, 80), target,
    JSON.stringify(safeDetails)
  ]);
}

function getAuditTrail_(context, body) {
  if (context.role !== "owner" && !context.permissions.includes("audit.view_all")) {
    throw new Error("You do not have permission to view the audit trail.");
  }
  const sh = spAuditSheet_(context.ss, true);
  const last = sh.getLastRow();
  const limit = Math.min(500, Math.max(1, Number(body.limit) || 100));
  if (last < 2) return { events: [] };
  const start = Math.max(2, last - limit + 1);
  const rows = sh.getRange(start, 1, last - start + 1, SP_AUDIT_HEADERS.length).getValues();
  return { events: rows.reverse().map(r => ({
    eventId: String(r[0]), timestamp: r[1], actorUid: String(r[2]),
    actorEmail: String(r[3]), actorRole: String(r[4]),
    action: String(r[5]), target: String(r[6]), details: String(r[7])
  })) };
}

function getFinanceSummary_(context) {
  const sales = getSalesForShop_(context.ss);
  const expenses = getExpensesForShop_(context.ss);
  const accounts = getAccountsForShop_(context.ss);
  return {
    revenue: sales.totalSales,
    grossProfit: sales.totalGrossProfit,
    expenses: expenses.totalExpenses,
    netResult: money_(sales.totalGrossProfit - expenses.totalExpenses),
    accountBalances: accounts.accounts,
    note: "Financial figures are calculated from transactions recorded in ShopPilot; they are not independently verified bank or M-Pesa balances."
  };
}
