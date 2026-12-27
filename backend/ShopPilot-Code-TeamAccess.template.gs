/* ============================================================
   SHOPPILOT — COMPLETE INTEGRATED BACKEND
   Version 2.0

   Includes:
   - Firebase authentication
   - Private spreadsheet per shop
   - Shop registry
   - Products and inventory
   - Sales and historical costs
   - Expenses
   - Dashboard calculations
   - Reports
   - Shop-specific settings
   ============================================================ */


/* ============================================================
   1. CONFIGURATION
   ============================================================ */

const CONFIG = {
  TEMPLATE_ID: "REPLACE_WITH_EXISTING_TEMPLATE_ID",
  REGISTRY_ID: "REPLACE_WITH_EXISTING_REGISTRY_ID",
  FIREBASE_API_KEY: "REPLACE_WITH_EXISTING_FIREBASE_API_KEY",
  FIRST_ROW: 5,
  LAST_ROW: 504,
  TIMEZONE: "Africa/Nairobi"
};

const SHEET_NAMES = {
  DASHBOARD: "Dashboard",
  PRODUCTS: "Products",
  SALES: "Sales",
  EXPENSES: "Expenses",
  START: "Start Here",
  SETTINGS: "Shop Settings"
};

const SUPPORT_EMAIL = "REPLACE_WITH_SUPPORT_EMAIL";
const REPORTS_SHEET_NAME = "Problem Reports";


/* ============================================================
   2. WEB APP ROUTING
   ============================================================ */

function doGet(e) {
  const page = e && e.parameter && e.parameter.page === "dashboard"
    ? "Dashboard" : "Index";
  return HtmlService.createHtmlOutputFromFile(page)
    .setTitle(page === "Dashboard" ? "ShopPilot | Dashboard" : "ShopPilot | Manage Your Business")
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}


/* ============================================================
   3. CENTRAL API ROUTER
   ============================================================ */

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error("Request body is missing.");
    }

    const body = JSON.parse(e.postData.contents);

    if (!body.idToken) {
      throw new Error("Authentication required.");
    }

    // Verify the Firebase account on every request.
    const user = verifyFirebaseUser_(body.idToken);

    // Create a private spreadsheet for a new shop.
    if (body.action === "createShop") {
      const result = createShopSpreadsheet_(user, body.shopName, body.phone);

      return jsonResponse_({
        success: true,
        message: result.message
      });
    }

    // Resolve an owner or an invited employee using verified Firebase identity.
    // Shop scope, role and permissions come only from server-side registry/team records.
    const context = resolveShopContext_(user);
    const ss = context.ss;
    enforceActionPermission_(context, body.action);

    let data;
    let message;
    let auditWarning = "";

    switch (body.action) {

      case "getDashboardData":
        data = getDashboardDataForShop_(ss);
        break;

      case "getDashboardChartData":
        data = getDashboardChartDataForShop_(ss);
        break;

      case "getProducts":
        data = getProductsForShop_(ss);
        break;

      case "getSales":
        data = getSalesForShop_(ss);
        break;

      case "getExpenses":
        data = getExpensesForShop_(ss);
        break;

      case "getReports":
        data = getReportsForShop_(ss);
        break;

      case "getShopSettings":
        data = getShopSettingsForShop_(ss);
        break;

      case "saveShopSettings":
        message = saveShopSettingsForShop_(
          ss,
          body.settings
        ).message;
        break;

      case "getShopCustomization":
        data = getShopCustomization_(ss);
        break;
      
      case "getShopAppConfiguration":
        data = getShopAppConfiguration_(ss);
        break;
      case "getActiveShopAppConfiguration":
        data = getActiveShopAppConfiguration_(ss);
        break;

      case "getShopAppConfigurationHistory":
        data = getShopAppConfigurationHistory_(ss);
        break;

      case "applyShopAppConfiguration":
        data = applyShopAppConfiguration_(context, body.configuration, body.expectedRevision);
        message = "The approved App Studio configuration was saved.";
        break;

      case "rollbackShopAppConfiguration":
        data = rollbackShopAppConfiguration_(context, body.snapshotId);
        message = "The selected App Studio configuration was restored.";
        break;

      case "saveShopCustomization":
        message = saveShopCustomization_(ss, body.customization).message;
        break;

      case "addProduct":
        enforceSubscriptionLimit_(ss, "products");
        message = addNewProductForShop_(
          ss,
          body.sku,
          body.name,
          body.category,
          body.cost,
          body.price,
          body.stock,
          body.reorder
        ).message;
        break;

      case "addSale":
        enforceSubscriptionLimit_(ss, "sales");
        message = recordNewSaleForShop_(ss, body).message;
        break;

      case "addExpense":
        enforceSubscriptionLimit_(ss, "expenses");
        message = recordNewExpenseForShop_(
          ss,
          body.category,
          body.description,
          body.amount,
          body.paymentMethod
        ).message;
        break;

      case "editProduct":
        message = updateProductForShop_(ss, body).message;
        break;

      case "editSale":
        message = updateSaleForShop_(ss, body).message;
        break;

      case "editExpense":
        message = updateExpenseForShop_(ss, body).message;
        break;

      case "deleteProduct":
        message = deleteProductForShop_(ss, body.sku).message;
        break;

      case "deleteSale":
        message = deleteSaleForShop_(ss, body.rowNumber).message;
        break;

      case "deleteExpense":
        message = deleteExpenseForShop_(ss, body.rowNumber).message;
        break;

      case "getSubscription":
        data = getSubscriptionForShop_(ss);
        break;

      case "getCreditAccounts":
        data = getCreditAccounts_(ss);
        break;

      case "addCreditCustomer":
        message = addCreditCustomer_(ss, body).message;
        break;

      case "updateCreditCustomer":
        message = updateCreditCustomer_(ss, body).message;
        break;

      case "addCreditSale":
        message = addCreditSale_(ss, body, context).message;
        break;

      case "addCreditPayment":
        message = addCreditPayment_(ss, body, context).message;
        break;

      case "getCreditLedger":
        data = getCreditLedger_(ss, body);
        break;

      case "getCreditStatement":
        data = getCreditStatement_(ss, body);
        break;

      case "getFinanceSummary":
        data = getFinanceSummary_(context, body);
        break;
      case "getBalanceSheet":
        data = getBalanceSheet_(context, body);
        break;
      case "postJournalEntry":
        message = postJournalEntry_(context, body).message;
        break;

      case "exportFinanceReport":
        data = exportFinanceReport_(context, body);
        break;

      case "getEmployeePerformance":
        data = getEmployeePerformance_(context, body);
        break;

      case "getAccessProfile":
        data = getAccessProfile_(context);
        break;

      case "getTeamData":
        data = getTeamData_(context);
        break;

      case "recordTeamPresence":
        message = recordTeamPresence_(context).message;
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

      case "getAccounts":
        data = getAccountsForShop_(ss);
        break;

      case "addMoneyEntry":
        message = addMoneyEntryForShop_(ss, body).message;
        break;

      case "saveReconciliation":
        message = saveReconciliationForShop_(ss, body).message;
        break;

      default:
        throw new Error("Unknown API action.");
    }

    const auditedActions = [
      "saveShopSettings", "addProduct", "editProduct", "deleteProduct",
      "addSale", "editSale", "deleteSale",
      "addExpense", "editExpense", "deleteExpense",
      "addMoneyEntry", "saveReconciliation",
      "inviteTeamMember", "updateTeamPermissions", "updateTeamMemberStatus",
      "saveShopCustomization", "applyShopAppConfiguration", "rollbackShopAppConfiguration",
      "addCreditCustomer", "updateCreditCustomer", "addCreditSale", "addCreditPayment", "postJournalEntry"
    ];
    if (auditedActions.includes(body.action)) {
      try {
        appendAuditEvent_(context, body.action, body, { message: message || "Completed" });
      } catch (auditError) {
        // Do not make the client retry an already-completed mutation.
        // The response makes the audit write failure visible to the owner.
        console.error("ShopPilot audit write failed:", auditError);
        auditWarning = "The change was saved, but its audit record could not be written. Contact the shop owner/support before relying on the audit log.";
      }
    }

    return jsonResponse_({
      success: true,
      ...(data !== undefined ? { data: data } : {}),
      ...(message ? { message: message } : {}),
      ...(auditWarning ? { auditWarning: auditWarning } : {})
    });

  } catch (error) {
    console.error("ShopPilot API error:", error);

    return jsonResponse_({
      success: false,
      error: error.message || "The request could not be completed."
    });
  }
}


function jsonResponse_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Receives problem reports from the public homepage and signed-in dashboard.
 * This is intentionally callable without login so visitors can report issues.
 * Reports are written to the central registry spreadsheet and emailed to support.
 */
function submitProblemReport(report) {
  const data = report && typeof report === "object" ? report : {};
  if (String(data.website || "").trim()) {
    throw new Error("Report could not be submitted."); // honeypot
  }

  const name = cleanText_(data.name, "name", 100);
  const email = cleanText_(data.email, "email", 254);
  const subject = cleanText_(data.subject, "problem title", 120);
  const details = cleanText_(data.details, "problem description", 3000);
  const page = String(data.page || "Public homepage").trim().slice(0, 100);
  const shop = String(data.shop || "").trim().slice(0, 100);
  const category = String(data.category || "problem").trim().slice(0, 30);
  const rating = data.rating === "" || data.rating == null ? "" : Math.max(1, Math.min(5, Number(data.rating) || 0));
  const preferredFeatures = String(data.preferredFeatures || "").trim().slice(0, 1000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address.");
  }

  const cache = CacheService.getScriptCache();
  const throttleKey = "problem_report_" + Utilities.base64EncodeWebSafe(email.toLowerCase()).slice(0, 80);
  if (cache.get(throttleKey)) {
    throw new Error("Please wait a minute before submitting another report.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let reportId;
  let reportRow;
  try {
    const registry = SpreadsheetApp.openById(CONFIG.REGISTRY_ID);
    let sheet = registry.getSheetByName(REPORTS_SHEET_NAME);
    if (!sheet) {
      sheet = registry.insertSheet(REPORTS_SHEET_NAME);
      sheet.appendRow(["Report ID", "Submitted At", "Type", "Name", "Email", "Shop", "Page", "Subject", "Details", "Rating", "Preferred Features", "Email Status"]);
      sheet.setFrozenRows(1);
    } else if (sheet.getLastColumn() < 12) {
      sheet.getRange(1, 1, 1, 12).setValues([["Report ID", "Submitted At", "Type", "Name", "Email", "Shop", "Page", "Subject", "Details", "Rating", "Preferred Features", "Email Status"]]);
    }
    reportId = Utilities.getUuid();
    sheet.appendRow([reportId, new Date(), category, name, email, shop, page, subject, details, rating, preferredFeatures, "Pending"]);
    reportRow = sheet.getLastRow();
    cache.put(throttleKey, "1", 60);
  } finally {
    lock.releaseLock();
  }

  let emailSent = false;
  let emailError = "";
  try {
    const message = [
      "A new ShopPilot message was submitted.",
      "Type: " + category,
      "Report ID: " + reportId,
      "Name: " + name,
      "Email: " + email,
      "Shop: " + (shop || "Not provided"),
      "Page: " + page,
      "Submitted: " + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd HH:mm:ss"),
      "",
      "Subject: " + subject,
      "Rating: " + (rating || "Not provided"),
      "Preferred features: " + (preferredFeatures || "Not provided"),
      "",
      details
    ].join("\n");
    MailApp.sendEmail({
      to: SUPPORT_EMAIL,
      subject: "ShopPilot " + (category === "contact" ? "Contact" : category === "feedback" ? "Feedback" : "Problem Report") + ": " + subject,
      body: message,
      name: "ShopPilot Support",
      replyTo: email
    });
    emailSent = true;
  } catch (error) {
    emailError = error && error.message ? error.message : "Email delivery failed.";
    console.error("Problem report email failed:", emailError);
  }

  // Update the log with the actual notification status.
  try {
    const sheet = SpreadsheetApp.openById(CONFIG.REGISTRY_ID).getSheetByName(REPORTS_SHEET_NAME);
    if (reportRow > 1) sheet.getRange(reportRow, 12).setValue(emailSent ? "Sent" : "Email failed: " + emailError.slice(0, 180));
  } catch (error) {
    console.error("Could not update report email status:", error);
  }

  return {
    success: true,
    reportId: reportId,
    emailSent: emailSent,
    message: emailSent
      ? "Your report was submitted successfully."
      : "Your report was saved, but the email notification could not be sent yet."
  };
}

/** Run once manually in Apps Script to authorize report logging and email. */
function authorizeProblemReports() {
  SpreadsheetApp.openById(CONFIG.REGISTRY_ID).getName();
  MailApp.getRemainingDailyQuota();
  return "Problem report permissions authorized.";
}


/* ============================================================
   4. FIREBASE AUTHENTICATION
   ============================================================ */

function verifyFirebaseUser_(idToken) {
  if (!idToken) {
    throw new Error("Authentication required.");
  }

  const endpoint =
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
    encodeURIComponent(CONFIG.FIREBASE_API_KEY);

  const response = UrlFetchApp.fetch(endpoint, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({
      idToken: idToken
    }),
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    console.error(
      "Firebase verification failed:",
      response.getResponseCode()
    );

    throw new Error("Your login session could not be verified.");
  }

  const result = JSON.parse(response.getContentText());
  const account = result.users && result.users[0];

  if (!account || !account.localId) {
    throw new Error("Invalid account.");
  }

  if (!account.emailVerified || account.disabled) {
    throw new Error("A verified, active account is required.");
  }

  return {
    uid: account.localId,
    email: account.email || "",
    displayName: account.displayName || ""
  };
}


/* ============================================================
   5. PRIVATE SHOP REGISTRY
   ============================================================ */

function getShopSpreadsheet_(uid) {
  if (!uid) {
    throw new Error("User identity is missing.");
  }

  const registry = SpreadsheetApp.openById(CONFIG.REGISTRY_ID);
  const sheet = registry.getSheets()[0];

  if (!sheet) {
    throw new Error("Shop registry is unavailable.");
  }

  const lastRow = sheet.getLastRow();

  if (lastRow < 2) {
    return null;
  }

  const records = sheet.getRange(2, 1, lastRow - 1, 5).getValues();

  for (let i = 0; i < records.length; i++) {
    if (String(records[i][0]) === String(uid)) {
      const spreadsheetId = records[i][3];

      if (!spreadsheetId) {
        throw new Error("Shop spreadsheet ID is missing.");
      }

      return SpreadsheetApp.openById(String(spreadsheetId));
    }
  }

  return null;
}


function createShopSpreadsheet_(user, shopName, phone) {
  if (!user || !user.uid || !user.email) {
    throw new Error("Verified account details are required.");
  }

  const name = cleanText_(shopName, "shop name", 80);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  let newFile = null;

  try {
    const existing = getShopSpreadsheet_(user.uid);

    if (existing) {
      return {
        success: true,
        spreadsheetId: existing.getId(),
        message: "Your private shop is already set up."
      };
    }

    const template = DriveApp.getFileById(CONFIG.TEMPLATE_ID);

    newFile = template.makeCopy(name + " - ShopPilot");

    const spreadsheetId = newFile.getId();

    // Confirm the copy is accessible before registering it.
    SpreadsheetApp.openById(spreadsheetId);

    const newShopSpreadsheet = SpreadsheetApp.openById(spreadsheetId);

    // Seed the private shop profile so the dashboard and receipts use the
    // actual shop name instead of template/demo text.
    saveShopSettingsForShop_(newShopSpreadsheet, {
      shopName: name,
      ownerName: user.displayName || "",
      email: user.email,
      phone: String(phone || "").trim().slice(0, 40),
      currency: "KSh",
      reorderLevel: 5,
      lowStockNotifications: true
    });

    const registry = SpreadsheetApp.openById(CONFIG.REGISTRY_ID);
    const registrySheet = registry.getSheets()[0];

    registrySheet.appendRow([
      user.uid,
      name,
      user.email,
      spreadsheetId,
      new Date()
    ]);

    return {
      success: true,
      spreadsheetId: spreadsheetId,
      message: "Your private shop has been created."
    };

  } catch (error) {
    if (newFile) {
      try {
        newFile.setTrashed(true);
      } catch (cleanupError) {
        console.error("Cleanup failed:", cleanupError);
      }
    }

    throw error;

  } finally {
    lock.releaseLock();
  }
}


/* ============================================================
   6. GENERAL HELPERS
   ============================================================ */

function getSheet_(ss, name) {
  const sheet = ss.getSheetByName(name);

  if (!sheet) {
    throw new Error(name + " sheet was not found.");
  }

  return sheet;
}


function cleanText_(value, label, maxLength) {
  const text = String(
    value === undefined || value === null ? "" : value
  ).trim();

  if (!text || text.length > maxLength) {
    throw new Error("Enter a valid " + label + ".");
  }

  return text;
}


function validNumber_(value, label, minimum) {
  const number = Number(value);

  if (!Number.isFinite(number) || number < minimum) {
    throw new Error("Enter a valid " + label + ".");
  }

  return number;
}


function nextEmptyRow_(sheet, column) {
  const start = CONFIG.FIRST_ROW;
  const end = CONFIG.LAST_ROW;

  const values = sheet
    .getRange(start, column, end - start + 1, 1)
    .getValues();

  for (let i = 0; i < values.length; i++) {
    if (values[i][0] === "" || values[i][0] === null) {
      return start + i;
    }
  }

  throw new Error("The sheet has reached its data limit.");
}


function money_(value) {
  return Math.round(
    (Number(value || 0) + Number.EPSILON) * 100
  ) / 100;
}


function dateKey_(value) {
  if (!value) return null;

  const date = value instanceof Date ? value : new Date(value);

  if (isNaN(date.getTime())) return null;

  return Utilities.formatDate(
    date,
    CONFIG.TIMEZONE,
    "yyyy-MM-dd"
  );
}


/* ============================================================
   7. PRODUCTS AND INVENTORY
   Columns A:J:
   SKU, Name, Category, Cost, Selling Price,
   Opening Stock, Stock Added, Qty Sold,
   Stock On Hand, Reorder Level
   ============================================================ */

function getProductsForShop_(ss) {
  const sheet = getSheet_(ss, SHEET_NAMES.PRODUCTS);

  const values = sheet.getRange("A5:J504").getValues();

  const products = values
    .map((row, index) => ({ row, rowNumber: index + CONFIG.FIRST_ROW }))
    .filter(item => item.row[0] !== "" && item.row[1] !== "")
    .map(item => {
      const row = item.row;
      return {
        rowNumber: item.rowNumber,
        sku: String(row[0]),
        name: row[1],
        productName: row[1],
        category: row[2],
        costPrice: Number(row[3]) || 0,
        sellingPrice: Number(row[4]) || 0,
        openingStock: Number(row[5]) || 0,
        stockAdded: Number(row[6]) || 0,
        qtySold: Number(row[7]) || 0,
        stockOnHand: Number(row[8]) || 0,
        reorderLevel: Number(row[9]) || 0
      };
    });

  return {
    products: products,
    totalProducts: products.length
  };
}


function addNewProductForShop_(
  ss, sku, name, category, cost, price, stock, reorder
) {
  const sheet = getSheet_(ss, SHEET_NAMES.PRODUCTS);

  const cleanSku = cleanText_(sku, "SKU", 40);
  const cleanName = cleanText_(name, "product name", 100);
  const cleanCategory = cleanText_(category, "category", 60);

  const costPrice = validNumber_(cost, "cost price", 0);
  const sellingPrice = validNumber_(price, "selling price", 0);
  const openingStock = validNumber_(stock, "opening stock", 0);
  const reorderLevel = validNumber_(reorder, "reorder level", 0);

  const existing = sheet.getRange("A5:A504").getValues();

  if (existing.some(row =>
    String(row[0]).trim().toLowerCase() === cleanSku.toLowerCase()
  )) {
    throw new Error("A product with this SKU already exists.");
  }

  const row = nextEmptyRow_(sheet, 1);

  // Preserve formula columns H and I.
  sheet.getRange(row, 1, 1, 7).setValues([[
    cleanSku,
    cleanName,
    cleanCategory,
    costPrice,
    sellingPrice,
    openingStock,
    0
  ]]);

  sheet.getRange(row, 10).setValue(reorderLevel);

  SpreadsheetApp.flush();

  return {
    success: true,
    message: "Product added successfully."
  };
}


/* ============================================================
   8. SALES
   Columns A:H:
   Date, SKU, Product Name, Quantity, Unit Price,
   Sales Total, Unit Cost, Gross Profit
   ============================================================ */

function getSalesForShop_(ss) {
  const sheet = getSheet_(ss, SHEET_NAMES.SALES);
  // Keep buyer and checkout identifiers available even when the original
  // template was created before customer tracking was added.
  if (!sheet.getRange("N4").getValue()) sheet.getRange("N4").setValue("Customer Name");
  if (!sheet.getRange("O4").getValue()) sheet.getRange("O4").setValue("Sale ID");

  const values = sheet.getRange("A5:O504").getValues();

  let totalSales = 0;
  let totalGrossProfit = 0;

  const sales = values
    .map((row, index) => ({ row, rowNumber: index + CONFIG.FIRST_ROW }))
    .filter(item => item.row[0] !== "" && item.row[1] !== "")
    .map(item => {
      const row = item.row;
      const salesTotal = Number(row[5]) || 0;
      const grossProfit = Number(row[7]) || 0;

      totalSales += salesTotal;
      totalGrossProfit += grossProfit;

      return {
        rowNumber: item.rowNumber,
        date: row[0],
        sku: row[1],
        productName: row[2],
        quantity: Number(row[3]) || 0,
        unitPrice: Number(row[4]) || 0,
        salesTotal: salesTotal,
        unitCost: Number(row[6]) || 0,
        grossProfit: grossProfit,
        paymentMethod: String(row[8] || "Unassigned"),
        amountPaid: Number(row[9]) || 0,
        outstanding: Math.max(0, Number(row[10]) || 0),
        paymentStatus: String(row[11] || (Number(row[9]) > 0 ? "Paid" : "Unassigned")),
        paymentNote: String(row[12] || ""),
        customerName: String(row[13] || "Walk-in Customer"),
        saleId: String(row[14] || ("ROW-" + (item.rowNumber)))
      };
    });

  return {
    sales: sales,
    totalSales: money_(totalSales),
    totalGrossProfit: money_(totalGrossProfit)
  };
}


/**
 * Records a multi-item cart as one Sales row per SKU.
 * The client supplies {customerName, items:[{sku,name,price,quantity}],
 * paymentMethod, amountPaid, paymentNote, timestamp}. Each checkout gets
 * one Sale ID; each line item stores the same customer and Sale ID.
 * Product stock and unit cost are read from the shop sheet.
 */
function recordNewSaleForShop_(ss, payload, legacyQuantity, legacyPrice,
                               legacyPaymentMethod, legacyAmountPaid, legacyPaymentNote) {
  let request;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    request = payload;
  } else {
    request = {
      items: [{ sku: payload, quantity: legacyQuantity, price: legacyPrice }],
      paymentMethod: legacyPaymentMethod,
      amountPaid: legacyAmountPaid,
      paymentNote: legacyPaymentNote
    };
  }

  const items = Array.isArray(request.items) ? request.items : [];
  if (!items.length) throw new Error("Your cart is empty.");

  const customerInput = String(request.customerName || "").trim();
  if (!customerInput) throw new Error("Enter the customer's name before checkout.");
  if (customerInput.length > 100) throw new Error("Customer name must be 100 characters or fewer.");
  const paymentMethod = cleanText_(request.paymentMethod, "payment method", 40);
  const paymentNote = String(request.paymentNote || "").trim().slice(0, 100);
  if (paymentMethod === "Other" && !paymentNote) {
    throw new Error("Specify the other payment method.");
  }

  const timestamp = request.timestamp ? new Date(request.timestamp) : new Date();
  if (isNaN(timestamp.getTime())) throw new Error("Invalid sale date.");

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    const productsSheet = getSheet_(ss, SHEET_NAMES.PRODUCTS);
    const productRows = productsSheet.getRange("A5:J504").getValues();
    const validated = [];
    const seen = {};

    items.forEach(item => {
      const sku = cleanText_(item.sku, "product SKU", 40);
      const quantity = validNumber_(item.quantity, "quantity", 1);
      if (!Number.isInteger(quantity)) throw new Error("Sale quantities must be whole numbers.");

      const productIndex = productRows.findIndex(row =>
        String(row[0]).trim().toLowerCase() === sku.toLowerCase()
      );
      if (productIndex < 0) throw new Error("Product " + sku + " was not found.");

      const product = productRows[productIndex];
      const available = Math.max(0, Number(product[8]) || 0);
      const alreadyRequested = seen[sku] || 0;
      if (quantity + alreadyRequested > available) {
        throw new Error("Not enough stock for " + String(product[1] || sku) +
          ". Available: " + available + ".");
      }
      seen[sku] = alreadyRequested + quantity;

      const unitPrice = validNumber_(
        item.price !== undefined ? item.price : product[4],
        "selling price", 0.01
      );
      const unitCost = validNumber_(product[3], "product cost price", 0);
      validated.push({
        sku: sku,
        name: String(product[1] || item.name || sku),
        quantity: quantity,
        price: money_(unitPrice),
        cost: money_(unitCost),
        lineTotal: money_(quantity * unitPrice)
      });
    });

    const total = money_(validated.reduce((sum, item) => sum + item.lineTotal, 0));
    const tendered = request.amountPaid === undefined || request.amountPaid === ""
      ? total
      : validNumber_(request.amountPaid, "amount paid", 0);
    // Amount credited to the account is capped at the sale total; any excess
    // is change returned to the customer and is not shop revenue.
    let remainingPaid = Math.min(tendered, total);

    const salesSheet = getSheet_(ss, SHEET_NAMES.SALES);
    if (!salesSheet.getRange("N4").getValue()) salesSheet.getRange("N4").setValue("Customer Name");
    if (!salesSheet.getRange("O4").getValue()) salesSheet.getRange("O4").setValue("Sale ID");
    // Reuse the first spelling/capitalization already stored for this customer.
    const priorCustomers = salesSheet.getRange("N5:N504").getValues().flat();
    const normalizedCustomer = customerInput.toLocaleLowerCase();
    const existingCustomer = priorCustomers.find(name => String(name || "").trim().toLocaleLowerCase() === normalizedCustomer);
    const customerName = existingCustomer ? String(existingCustomer).trim() : customerInput;
    const saleId = Utilities.getUuid();
    const columnA = salesSheet.getRange("A5:A504").getValues();
    const freeRows = [];
    for (let i = 0; i < columnA.length; i++) {
      if (columnA[i][0] === "" || columnA[i][0] === null) freeRows.push(i + CONFIG.FIRST_ROW);
    }
    if (freeRows.length < validated.length) {
      throw new Error("There is not enough space to record this sale.");
    }

    validated.forEach((item, index) => {
      const rowNumber = freeRows[index];
      const linePaid = money_(Math.min(item.lineTotal, remainingPaid));
      remainingPaid = money_(remainingPaid - linePaid);
      const outstanding = money_(item.lineTotal - linePaid);
      const status = outstanding <= 0 ? "Paid" : linePaid > 0 ? "Partial" : "Unpaid";

      // Write input cells only. Columns C, F and H are template formula
      // columns and must remain formula-driven, as expected by edit/delete.
      salesSheet.getRange(rowNumber, 1, 1, 2).setValues([[timestamp, item.sku]]);
      salesSheet.getRange(rowNumber, 4, 1, 2).setValues([[item.quantity, item.price]]);
      salesSheet.getRange(rowNumber, 7).setValue(item.cost);
      salesSheet.getRange(rowNumber, 9, 1, 7).setValues([[
        paymentMethod, linePaid, outstanding, status, paymentNote, customerName, saleId
      ]]);

      const nameCell = salesSheet.getRange(rowNumber, 3);
      if (!nameCell.getFormula()) {
        nameCell.setFormula('=IFERROR(VLOOKUP(B' + rowNumber + ',Products!A:B,2,FALSE),"")');
      }
      const totalCell = salesSheet.getRange(rowNumber, 6);
      if (!totalCell.getFormula()) {
        totalCell.setFormula('=IFERROR(D' + rowNumber + '*E' + rowNumber + ',0)');
      }
      const profitCell = salesSheet.getRange(rowNumber, 8);
      if (!profitCell.getFormula()) {
        profitCell.setFormula('=IFERROR((E' + rowNumber + '-G' + rowNumber + ')*D' + rowNumber + ',0)');
      }
    });

    SpreadsheetApp.flush();

    return {
      success: true,
      message: "Checkout complete for " + customerName + ". Recorded " + validated.length +
        " item(s) totaling KSh " + total.toFixed(2) + ".",
      customerName: customerName,
      saleId: saleId,
      totalSales: total,
      amountRecorded: money_(Math.min(tendered, total)),
      change: money_(Math.max(0, tendered - total)),
      timestamp: timestamp
    };
  } finally {
    lock.releaseLock();
  }
}

// Safe alias so any old triggers route directly to the multi-item checkout
function recordSale() {
  checkoutCart();
}

async function checkoutCart() {
  const btn = document.getElementById("recordSaleBtn");
  const paymentMethod = document.getElementById("salePaymentMethod")?.value;
  const amountPaid = document.getElementById("saleAmountPaid")?.value;
  const paymentNote = document.getElementById("salePaymentNote")?.value.trim();

  // Clear any existing error messages
  setMsg("saleMessage", "");

  if (!currentCart.length) {
    setMsg("saleMessage", "Cart is empty. Add items before checking out.", true);
    return;
  }

  if (!paymentMethod || amountPaid === "") {
    setMsg("saleMessage", "Please select a payment method and enter the amount paid.", true);
    return;
  }

  if (paymentMethod === "Other" && !paymentNote) {
    setMsg("saleMessage", "Please specify the 'Other' payment method.", true);
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Processing Checkout...';
  }
  setMsg("saleMessage", "Processing checkout & recording transaction...");

  try {
    let grandTotal = currentCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const saleTimestamp = new Date().toISOString();

    const result = await apiCall("/sales/add", {
      items: currentCart,
      paymentMethod,
      amountPaid: Number(amountPaid),
      paymentNote,
      timestamp: saleTimestamp
    });

    setMsg("saleMessage", result.message || "Sale completed successfully!");
    
    openCartReceiptModal(currentCart, grandTotal, Number(amountPaid), paymentMethod, saleTimestamp);

    currentCart = [];
    renderCart();
    
    // Clear form inputs safely
    const pm = document.getElementById("salePaymentMethod"); if (pm) pm.value = "";
    const ap = document.getElementById("saleAmountPaid"); if (ap) ap.value = "";
    const pn = document.getElementById("salePaymentNote"); if (pn) pn.value = "";
    const bs = document.getElementById("saleBarcodeScan"); if (bs) bs.value = "";
    const ss = document.getElementById("saleSku"); if (ss) ss.value = "";
    const sq = document.getElementById("saleQuantity"); if (sq) sq.value = "1";
    toggleOtherField("salePaymentMethod", "saleOtherWrap", "salePaymentNote");

    await Promise.all([loadSales(), loadProducts()]);
  } catch (error) {
    setMsg("saleMessage", error.message || "Could not complete checkout.", true);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = "Complete Checkout & Print";
    }
  }
}


/* ============================================================
   9. EXPENSES
   Columns A:E:
   Date, Category, Description, Amount, Payment Method
   ============================================================ */

function getExpensesForShop_(ss) {
  const sheet = getSheet_(ss, SHEET_NAMES.EXPENSES);

  const values = sheet.getRange("A5:E504").getValues();

  let totalExpenses = 0;

  const expenses = values
    .map((row, index) => ({ row, rowNumber: index + CONFIG.FIRST_ROW }))
    .filter(item => item.row[0] !== "" && item.row[2] !== "")
    .map(item => {
      const row = item.row;
      const amount = Number(row[3]) || 0;

      totalExpenses += amount;

      return {
        rowNumber: item.rowNumber,
        date: row[0],
        category: row[1],
        description: row[2],
        amount: amount,
        paymentMethod: row[4]
      };
    });

  return {
    expenses: expenses,
    totalExpenses: money_(totalExpenses)
  };
}


function recordNewExpenseForShop_(
  ss, category, description, amount, paymentMethod
) {
  const sheet = getSheet_(ss, SHEET_NAMES.EXPENSES);

  const cleanCategory = cleanText_(category, "expense category", 60);
  const cleanDescription = cleanText_(description, "description", 200);
  const cleanPayment = cleanText_(paymentMethod, "payment method", 60);
  const expenseAmount = validNumber_(amount, "expense amount", 0.01);

  const row = nextEmptyRow_(sheet, 1);

  sheet.getRange(row, 1, 1, 5).setValues([[
    new Date(),
    cleanCategory,
    cleanDescription,
    expenseAmount,
    cleanPayment
  ]]);

  return {
    success: true,
    message: "Expense recorded successfully."
  };
}


/* ============================================================
   10. DASHBOARD DATA
   ============================================================ */

function getDashboardDataForShop_(ss) {
  const sales = getSalesForShop_(ss);
  const expenses = getExpensesForShop_(ss);
  const products = getProductsForShop_(ss);

  const revenue = sales.totalSales;
  const totalExpenses = expenses.totalExpenses;
  const grossProfit = sales.totalGrossProfit;
  const netResult = money_(grossProfit - totalExpenses);

  const lowStock = products.products.filter(product =>
    product.stockOnHand <= product.reorderLevel
  );

  return {
    // Main KPI values
    revenue: revenue,
    totalRevenue: revenue,
    totalSales: revenue,

    grossProfit: grossProfit,

    expenses: totalExpenses,
    totalExpenses: totalExpenses,
    dashboardExpenses: totalExpenses,

    netResult: netResult,
    estimatedNetResult: netResult,

    totalProducts: products.totalProducts,

    stockAlerts: lowStock.length,
    lowStockItems: lowStock.length,

    currency: getShopSettingsForShop_(ss).currency
  };
}


function getDashboardChartDataForShop_(ss) {
  const sales = getSalesForShop_(ss).sales;
  const totals = {};
  sales.forEach(sale => {
    const key = dateKey_(sale.date);
    if (!key) return;
    totals[key] = (totals[key] || 0) + Number(sale.salesTotal || 0);
  });

  const points = Object.keys(totals)
    .sort()
    .slice(-14)
    .map(date => ({
      label: date.slice(5),
      value: money_(totals[date])
    }));

  return { points: points };
}


/* ============================================================
   11. REPORTS
   ============================================================ */

function getReportsForShop_(ss) {
  const salesData = getSalesForShop_(ss);
  const expensesData = getExpensesForShop_(ss);
  const productsData = getProductsForShop_(ss);

  const dailyTotals = {};
  const productTotals = {};

  salesData.sales.forEach(sale => {
    const key = dateKey_(sale.date);

    if (!key) return;

    dailyTotals[key] =
      (dailyTotals[key] || 0) + sale.salesTotal;

    const sku = String(sale.sku);

    if (!productTotals[sku]) {
      productTotals[sku] = {
        sku: sku,
        productName: sale.productName,
        quantitySold: 0,
        revenue: 0,
        grossProfit: 0
      };
    }

    productTotals[sku].quantitySold += sale.quantity;
    productTotals[sku].revenue += sale.salesTotal;
    productTotals[sku].grossProfit += sale.grossProfit;
  });

  const dailySales = Object.keys(dailyTotals)
    .sort()
    .map(date => ({
      date: date,
      revenue: money_(dailyTotals[date]),
      sales: money_(dailyTotals[date]),
      total: money_(dailyTotals[date])
    }));

  const productPerformance = Object.values(productTotals)
    .map(item => ({
      sku: item.sku,
      productName: item.productName,
      quantitySold: item.quantitySold,
      revenue: money_(item.revenue),
      grossProfit: money_(item.grossProfit)
    }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    dailySales: dailySales,
    productPerformance: productPerformance,
    totalRevenue: salesData.totalSales,
    totalExpenses: expensesData.totalExpenses,
    grossProfit: salesData.totalGrossProfit,
    netResult: money_(
      salesData.totalGrossProfit - expensesData.totalExpenses
    ),
    totalProducts: productsData.totalProducts
  };
}


/* ============================================================
   12. SHOP SETTINGS
   Stored separately in each shop's spreadsheet.
   ============================================================ */

function getOrCreateSettingsSheet_(ss) {
  let sheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.SETTINGS);

    sheet.getRange("A1:B4").setValues([
      ["Setting", "Value"],
      ["Currency", "KSh"],
      ["Reorder Level", 5],
      ["Notifications", true]
    ]);

    sheet.setFrozenRows(1);
  }

  return sheet;
}


function getShopSettingsForShop_(ss) {
  const sheet = getOrCreateSettingsSheet_(ss);
  const values = sheet.getRange("A2:B100").getValues();
  const settings = {
    shopName: "", ownerName: "", phone: "", email: "",
    currency: "KSh", reorderLevel: 5, lowStockNotifications: true,
    notifications: true
  };
  values.forEach(row => {
    const key = String(row[0] || "").trim().toLowerCase();
    const value = row[1];
    if (key === "shop name") settings.shopName = String(value || "");
    if (key === "owner name") settings.ownerName = String(value || "");
    if (key === "phone") settings.phone = String(value || "");
    if (key === "email") settings.email = String(value || "");
    if (key === "currency") settings.currency = String(value || "KSh");
    if (key === "reorder level") settings.reorderLevel = Number(value) || 5;
    if (key === "low stock notifications" || key === "notifications") {
      settings.lowStockNotifications = value === true || String(value).toLowerCase() === "true";
      settings.notifications = settings.lowStockNotifications;
    }
  });
  return settings;
}

const SP_CUSTOMIZATION_SHEET = "App Customization";
const SP_CUSTOMIZATION_HEADERS = ["Setting", "Value"];
function getShopCustomizationSheet_(ss) {
  let sh=ss.getSheetByName(SP_CUSTOMIZATION_SHEET);
  if(!sh){sh=ss.insertSheet(SP_CUSTOMIZATION_SHEET);sh.getRange(1,1,1,SP_CUSTOMIZATION_HEADERS.length).setValues([SP_CUSTOMIZATION_HEADERS]);sh.setFrozenRows(1);}
  return sh;
}
function getShopCustomization_(ss) {
  const sh=getShopCustomizationSheet_(ss),raw=sh.getLastRow()<2?"":sh.getRange(2,2).getValue();let saved={};
  try{saved=raw?JSON.parse(String(raw)):{};}catch(_){}
  const widgets=saved.widgets&&typeof saved.widgets==="object"?saved.widgets:{};
  return {customization:{theme:saved.theme==="light"?"light":"dark",accent:["blue","green","purple","orange"].includes(saved.accent)?saved.accent:"blue",compact:saved.compact===true,widgets:{revenue:widgets.revenue!==false,grossProfit:widgets.grossProfit!==false,expenses:widgets.expenses!==false,products:widgets.products!==false}}};
}
function saveShopCustomization_(ss,value) {
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Workspace customization is invalid.");
  const current=getShopCustomization_(ss).customization,widgets=value.widgets&&typeof value.widgets==="object"?value.widgets:{};
  const customization={theme:value.theme==="light"?"light":"dark",accent:["blue","green","purple","orange"].includes(value.accent)?value.accent:"blue",compact:value.compact===true,widgets:{revenue:widgets.revenue===undefined?current.widgets.revenue:widgets.revenue===true,grossProfit:widgets.grossProfit===undefined?current.widgets.grossProfit:widgets.grossProfit===true,expenses:widgets.expenses===undefined?current.widgets.expenses:widgets.expenses===true,products:widgets.products===undefined?current.widgets.products:widgets.products===true}};
  const sh=getShopCustomizationSheet_(ss);sh.getRange(2,1,1,2).setValues([["workspace",JSON.stringify(customization)]]);
  return {success:true,message:"Workspace customization saved."};
}
 
// Read-only manifest of the live ShopPilot release plus the shop's real sheet schema.
// This is a comparison baseline only; it does not apply a generated blueprint.
const SP_APP_CONFIGURATION_VERSION = "shoppilot-workspace-2026-12";
const SP_APP_BASELINE_PAGES = [
  "Overview", "Products", "Record Sale", "Expenses", "Reports",
  "Money & Accounts", "Credit Accounts", "Audit & Finance",
  "Team Access", "Settings"
];
const SP_APP_BASELINE_MODULES = [
  "Dashboard", "Products & Inventory", "Sales & Checkout", "Expenses",
  "Reports", "Money & Accounts", "Credit Accounts", "Audit & Finance",
  "Employee Access", "Settings"
];
const SP_APP_BASELINE_WORKFLOWS = [
  "Record sales and update inventory quantities.",
  "Create and edit product catalogue records.",
  "Record and report business expenses.",
  "Review sales, stock and financial reports.",
  "Record money entries and reconcile account balances.",
  "Manage customer credit sales and payments.",
  "Control employee access with role-based permissions.",
  "Review audit activity and employee performance.",
  "Save shop settings and workspace appearance preferences."
];
function getShopAppConfiguration_(ss) {
  const excluded = new Set([
    "app customization", "shop settings", "team members", "audit log",
    "start here", "dashboard"
  ]);
  const dataEntities = ss.getSheets()
    .filter(sheet => !excluded.has(String(sheet.getName()).trim().toLowerCase()))
    .map(sheet => {
      const lastColumn = Math.min(Math.max(sheet.getLastColumn(), 1), 40);
      const maxRow = Math.min(Math.max(sheet.getLastRow(), 1), 10);
      let fields = [];
      if (sheet.getLastRow() > 0 && sheet.getLastColumn() > 0) {
        const rows = sheet.getRange(1, 1, maxRow, lastColumn).getDisplayValues();
        const headerRow = rows.find(row => row.map(value => String(value || "").trim()).filter(Boolean).length >= 2) || [];
        fields = headerRow.map(value => String(value || "").trim()).filter(Boolean).slice(0, 40);
      }
      return { name: sheet.getName(), fields: fields };
    });
  const active = spReadActiveAppConfig_(ss);
  const baseline = active.configuration || {
    appName: "ShopPilot",
    summary: "Current ShopPilot workspace",
    pages: SP_APP_BASELINE_PAGES.slice(),
    modules: SP_APP_BASELINE_MODULES.slice(),
    dataEntities: dataEntities,
    workflows: SP_APP_BASELINE_WORKFLOWS.slice()
  };
  return {
    configuration: {
      source: "live-workspace",
      version: active.revision || SP_APP_CONFIGURATION_VERSION,
      updatedAt: active.configuration ? (active.savedAt || new Date().toISOString()) : new Date().toISOString(),
      pages: baseline.pages || [],
      modules: baseline.modules || [],
      dataEntities: baseline.dataEntities || dataEntities,
      workflows: baseline.workflows || []
    }
  };
}



/* ============================================================
   APP STUDIO CONFIGURATION STORE
   Stores declarative blueprints only. It never executes code,
   changes core business sheets, or changes existing workflows.
   ============================================================ */
const SP_APP_CONFIG_SHEET = "App Studio Config";
const SP_APP_HISTORY_SHEET = "App Studio History";
const SP_APP_CONFIG_HEADERS = ["Key", "Value"];
const SP_APP_HISTORY_HEADERS = ["Snapshot ID", "Created At", "Actor UID", "Actor Email", "Action", "Configuration JSON"];

function spAppConfigSheet_(ss) {
  let sh = ss.getSheetByName(SP_APP_CONFIG_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SP_APP_CONFIG_SHEET);
    sh.getRange(1, 1, 1, SP_APP_CONFIG_HEADERS.length).setValues([SP_APP_CONFIG_HEADERS]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function spAppHistorySheet_(ss) {
  let sh = ss.getSheetByName(SP_APP_HISTORY_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SP_APP_HISTORY_SHEET);
    sh.getRange(1, 1, 1, SP_APP_HISTORY_HEADERS.length).setValues([SP_APP_HISTORY_HEADERS]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function spValidateAppConfiguration_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("App configuration is invalid.");
  const clean = (value, label, max) => {
    const text = String(value == null ? "" : value).trim();
    if (!text || text.length > max) throw new Error(label + " is required and must be under " + max + " characters.");
    return text;
  };
  const list = (value, label, maxItems, maxLength) => {
    if (!Array.isArray(value) || value.length > maxItems) throw new Error(label + " must be a list of up to " + maxItems + " items.");
    const seen = new Set();
    return value.map(item => {
      const name = clean(typeof item === "string" ? item : item && item.name, label + " item", maxLength);
      const key = name.toLowerCase();
      if (seen.has(key)) throw new Error(label + " contains duplicate items.");
      seen.add(key);
      return name;
    });
  };
  const pages = list(input.pages, "Pages", 40, 80);
  const modules = list(input.modules, "Modules", 40, 80);
  if (!Array.isArray(input.dataEntities) || input.dataEntities.length > 40) throw new Error("Data entities must contain up to 40 items.");
  const entityNames = new Set();
  const dataEntities = input.dataEntities.map(entity => {
    if (!entity || typeof entity !== "object" || Array.isArray(entity)) throw new Error("A data entity is invalid.");
    const name = clean(entity.name, "Entity name", 80);
    if (entityNames.has(name.toLowerCase())) throw new Error("Data entities contain duplicate names.");
    entityNames.add(name.toLowerCase());
    const fields = list(entity.fields || [], "Entity fields", 40, 80);
    return { name: name, fields: fields };
  });
  const workflows = list(input.workflows, "Workflows", 80, 500);
  const config = {
    schemaVersion: 1,
    appName: clean(input.appName, "Application name", 100),
    summary: String(input.summary || "").trim().slice(0, 1000),
    pages: pages,
    modules: modules,
    dataEntities: dataEntities,
    workflows: workflows
  };
  if (JSON.stringify(config).length > 90000) throw new Error("This configuration is too large to save.");
  return config;
}
function spReadActiveAppConfig_(ss) {
  const sh = spAppConfigSheet_(ss);
  const raw = sh.getLastRow() >= 2 ? String(sh.getRange(2, 2).getValue() || "") : "";
  if (!raw) return { configuration: null, revision: "" };
  let saved;
  try { saved = JSON.parse(raw); } catch (_) { throw new Error("The saved App Studio configuration is unreadable. No changes were made."); }
  return { configuration: saved.configuration || null, revision: String(saved.revision || "") };
}
function getActiveShopAppConfiguration_(ss) {
  const active = spReadActiveAppConfig_(ss);
  return { activeConfiguration: active.configuration, revision: active.revision };
}
function getShopAppConfigurationHistory_(ss) {
  const sh = spAppHistorySheet_(ss);
  const last = sh.getLastRow();
  if (last < 2) return { snapshots: [] };
  const start = Math.max(2, last - 19);
  const rows = sh.getRange(start, 1, last - start + 1, SP_APP_HISTORY_HEADERS.length).getValues().reverse();
  return { snapshots: rows.map(row => ({
    id: String(row[0]), createdAt: row[1] instanceof Date ? row[1].toISOString() : String(row[1]),
    action: String(row[4] || ""), configuration: (() => { try { const c = JSON.parse(String(row[5] || "{}")); return { appName: String(c.appName || "Saved app") }; } catch (_) { return { appName: "Saved app" }; } })()
  })) };
}
function spSaveAppConfigSnapshot_(ss, context, action, configuration) {
  if (!configuration) return "";
  const sh = spAppHistorySheet_(ss);
  const id = Utilities.getUuid();
  sh.appendRow([id, new Date(), context.uid, context.email, action, JSON.stringify(configuration)]);
  const excess = sh.getLastRow() - 101;
  if (excess > 0) sh.deleteRows(2, excess);
  return id;
}
function applyShopAppConfiguration_(context, input, expectedRevision) {
  if (!context || context.role !== "owner") throw new Error("Only the shop owner can save an App Studio configuration.");
  const configuration = spValidateAppConfiguration_(input);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const current = spReadActiveAppConfig_(context.ss);
    if (String(expectedRevision || "") !== current.revision) throw new Error("The active configuration changed since this preview. Reload the preview before saving.");
    const snapshotId = spSaveAppConfigSnapshot_(context.ss, context, "before-apply", current.configuration);
    const revision = Utilities.getUuid();
    const record = { revision: revision, savedAt: new Date().toISOString(), savedBy: context.email, configuration: configuration };
    const sh = spAppConfigSheet_(context.ss);
    sh.getRange(2, 1, 1, 2).setValues([["active", JSON.stringify(record)]]);
    SpreadsheetApp.flush();
    return { revision: revision, snapshotId: snapshotId, savedAt: record.savedAt, configuration: configuration };
  } finally {
    lock.releaseLock();
  }
}
function rollbackShopAppConfiguration_(context, snapshotId) {
  if (!context || context.role !== "owner") throw new Error("Only the shop owner can restore an App Studio configuration.");
  const id = String(snapshotId || "").trim();
  if (!id || id.length > 80) throw new Error("A valid snapshot is required.");
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const history = spAppHistorySheet_(context.ss);
    const last = history.getLastRow();
    if (last < 2) throw new Error("No saved configuration snapshots were found.");
    const rows = history.getRange(2, 1, last - 1, SP_APP_HISTORY_HEADERS.length).getValues();
    const selected = rows.find(row => String(row[0]) === id);
    if (!selected) throw new Error("The selected snapshot was not found.");
    let restored;
    try { restored = spValidateAppConfiguration_(JSON.parse(String(selected[5] || "{}"))); }
    catch (_) { throw new Error("The selected snapshot is invalid and cannot be restored."); }
    const current = spReadActiveAppConfig_(context.ss);
    const safetySnapshotId = spSaveAppConfigSnapshot_(context.ss, context, "before-rollback", current.configuration);
    const revision = Utilities.getUuid();
    const record = { revision: revision, savedAt: new Date().toISOString(), savedBy: context.email, configuration: restored };
    spAppConfigSheet_(context.ss).getRange(2, 1, 1, 2).setValues([["active", JSON.stringify(record)]]);
    SpreadsheetApp.flush();
    return { revision: revision, safetySnapshotId: safetySnapshotId, configuration: restored };
  } finally {
    lock.releaseLock();
  }
}

function saveShopSettingsForShop_(ss, settings) {
  if (!settings || typeof settings !== "object") throw new Error("Settings information is missing.");
  const sheet = getOrCreateSettingsSheet_(ss);
  const current = getShopSettingsForShop_(ss);
  const currencies = ["KSh", "USD", "GBP", "EUR", "UGX", "TZS"];
  const requestedCurrency = settings.currency === undefined ? current.currency : settings.currency;
  const currency = currencies.includes(requestedCurrency) ? requestedCurrency : "KSh";
  const requestedReorder = settings.reorderLevel === undefined ? current.reorderLevel : settings.reorderLevel;
  const reorderLevel = validNumber_(requestedReorder, "reorder level", 0);
  if (!Number.isInteger(reorderLevel)) throw new Error("Reorder level must be a whole number.");
  const lowStockNotifications = settings.lowStockNotifications === undefined
    ? current.lowStockNotifications : settings.lowStockNotifications === true;
  const labels = {
    "Shop Name": cleanText_(settings.shopName || "My Shop", "business name", 100),
    "Owner Name": String(settings.ownerName || "").trim().slice(0, 100),
    "Phone": String(settings.phone || "").trim().slice(0, 40),
    "Email": String(settings.email || "").trim().slice(0, 120),
    "Currency": currency,
    "Reorder Level": reorderLevel,
    "Low Stock Notifications": lowStockNotifications
  };
  const existing = sheet.getRange("A2:A100").getValues();
  Object.keys(labels).forEach(label => {
    let targetRow = -1;
    for (let i = 0; i < existing.length; i++) {
      const existingLabel = String(existing[i][0]).trim();
      if (existingLabel === label || (label === "Low Stock Notifications" && existingLabel === "Notifications")) {
        targetRow = i + 2; break;
      }
    }
    if (targetRow === -1) { targetRow = nextEmptyRow_(sheet, 1); sheet.getRange(targetRow, 1).setValue(label); }
    sheet.getRange(targetRow, 2).setValue(labels[label]);
  });
  return { success: true, message: "Settings saved successfully." };
}

/* ============================================================
   13. SAFE RECORD DELETION
   ============================================================ */
function updateProductForShop_(ss, body) {
  if (!body || typeof body !== "object") throw new Error("Product details are missing.");
  const cleanSku = cleanText_(body.sku, "SKU", 40);
  const cleanName = cleanText_(body.name, "product name", 100);
  const cleanCategory = cleanText_(body.category, "category", 60);
  const costPrice = validNumber_(body.cost, "cost price", 0);
  const sellingPrice = validNumber_(body.price, "selling price", 0.01);
  const targetStock = validNumber_(body.stock, "current stock", 0);
  const reorderLevel = validNumber_(body.reorder, "reorder level", 0);
  if (!Number.isInteger(targetStock) || !Number.isInteger(reorderLevel)) {
    throw new Error("Current stock and reorder level must be whole numbers.");
  }

  const sheet = getSheet_(ss, SHEET_NAMES.PRODUCTS);
  const rows = sheet.getRange("A5:J504").getValues();
  const index = rows.findIndex(row => String(row[0]).trim().toLowerCase() === cleanSku.toLowerCase());
  if (index < 0) throw new Error("Product was not found.");

  const rowNumber = index + CONFIG.FIRST_ROW;
  const row = rows[index];
  const openingStock = Math.max(0, Number(row[5]) || 0);
  const qtySold = Math.max(0, Number(row[7]) || 0);

  // Keep the formula-driven stock balance equal to the requested current stock.
  // Preserve opening stock where possible; if necessary, reset its baseline.
  let newOpeningStock = openingStock;
  let newStockAdded = targetStock + qtySold - newOpeningStock;
  if (newStockAdded < 0) {
    newOpeningStock = targetStock + qtySold;
    newStockAdded = 0;
  }

  sheet.getRange(rowNumber, 2, 1, 4).setValues([[
    cleanName, cleanCategory, costPrice, sellingPrice
  ]]);
  sheet.getRange(rowNumber, 6, 1, 2).setValues([[
    newOpeningStock, newStockAdded
  ]]);
  sheet.getRange(rowNumber, 10).setValue(reorderLevel);
  SpreadsheetApp.flush();

  return {
    success: true,
    message: "Product updated. Current stock and product details have been saved; sales history remains intact."
  };
}


function updateSaleForShop_(ss, body) {
  const rowNumber = Number(body.rowNumber);
  if (!Number.isInteger(rowNumber) || rowNumber < CONFIG.FIRST_ROW || rowNumber > CONFIG.LAST_ROW) throw new Error("Invalid sale record.");
  const salesSheet = getSheet_(ss, SHEET_NAMES.SALES);
  const row = salesSheet.getRange(rowNumber, 1, 1, 13).getValues()[0];
  if (!row[0] || !row[1]) throw new Error("Sale record was not found.");
  const qty = validNumber_(body.quantity, "quantity", 1);
  const price = validNumber_(body.price, "unit price", 0.01);
  if (!Number.isInteger(qty)) throw new Error("Quantity must be a whole number.");
  const date = new Date(String(body.date || "") + "T12:00:00");
  if (isNaN(date.getTime())) throw new Error("Enter a valid sale date.");

  const sku = String(row[1]);
  const productsSheet = getSheet_(ss, SHEET_NAMES.PRODUCTS);
  const productRows = productsSheet.getRange("A5:J504").getValues();
  const productIndex = productRows.findIndex(p => String(p[0]).trim().toLowerCase() === sku.trim().toLowerCase());
  if (productIndex < 0) throw new Error("This product no longer exists, so its sale quantity cannot be changed. Restore the product first.");
  const oldQty = Number(row[3]) || 0;
  const currentStock = Number(productRows[productIndex][8]) || 0;
  const availableAfterRestoringOldSale = currentStock + oldQty;
  if (qty > availableAfterRestoringOldSale) throw new Error("Not enough stock for that corrected quantity.");

  // Change only input cells. Formula columns C, F and H remain intact.
  salesSheet.getRange(rowNumber, 1).setValue(date);
  salesSheet.getRange(rowNumber, 4, 1, 2).setValues([[qty, price]]);
  const total = money_(qty * price);
  const method = String(body.paymentMethod || row[8] || "Unassigned");
  const paid = body.amountPaid === undefined ? (Number(row[9]) || 0) : validNumber_(body.amountPaid, "amount paid", 0);
  if (paid > total) throw new Error("Amount paid cannot exceed the sale total.");
  const note = String(body.paymentNote || row[12] || "").trim().slice(0,100);
  if (method === "Other" && !note) throw new Error("Specify the other payment method.");
  const outstanding = money_(total - paid);
  const status = method === "Unassigned" ? "Unassigned" : outstanding <= 0 ? "Paid" : paid > 0 ? "Partial" : "Unpaid";
  salesSheet.getRange(rowNumber, 9, 1, 5).setValues([[method, paid, outstanding, status, note]]);
  SpreadsheetApp.flush();
  return { success: true, message: "Sale updated and inventory recalculated." };
}

function updateExpenseForShop_(ss, body) {
  const rowNumber = Number(body.rowNumber);
  if (!Number.isInteger(rowNumber) || rowNumber < CONFIG.FIRST_ROW || rowNumber > CONFIG.LAST_ROW) throw new Error("Invalid expense record.");
  const sheet = getSheet_(ss, SHEET_NAMES.EXPENSES);
  const existing = sheet.getRange(rowNumber, 1, 1, 5).getValues()[0];
  if (!existing[0] || !existing[2]) throw new Error("Expense record was not found.");
  const date = new Date(String(body.date || "") + "T12:00:00");
  if (isNaN(date.getTime())) throw new Error("Enter a valid expense date.");
  const category = cleanText_(body.category, "expense category", 60);
  const description = cleanText_(body.description, "description", 200);
  const amount = validNumber_(body.amount, "expense amount", 0.01);
  const paymentMethod = cleanText_(body.paymentMethod, "payment method", 60);
  sheet.getRange(rowNumber, 1, 1, 5).setValues([[date, category, description, amount, paymentMethod]]);
  SpreadsheetApp.flush();
  return { success: true, message: "Expense updated." };
}

function deleteProductForShop_(ss, sku) {
  const cleanSku = cleanText_(sku, "SKU", 40);
  const productsSheet = getSheet_(ss, SHEET_NAMES.PRODUCTS);
  const productRows = productsSheet.getRange("A5:J504").getValues();
  const index = productRows.findIndex(row => String(row[0]).trim().toLowerCase() === cleanSku.toLowerCase());
  if (index < 0) throw new Error("Product was not found.");
  const sheetRow = index + CONFIG.FIRST_ROW;
  const productName = String(productRows[index][1] || cleanSku);
  // Preserve names in old sales records before removing the product.
  const salesSheet = getSheet_(ss, SHEET_NAMES.SALES);
  const salesRows = salesSheet.getRange("A5:H504").getValues();
  salesRows.forEach((row, i) => {
    if (row[0] && String(row[1]).trim().toLowerCase() === cleanSku.toLowerCase()) {
      salesSheet.getRange(i + CONFIG.FIRST_ROW, 3).setValue(String(row[2] || productName));
    }
  });
  // Keep inventory formula columns H and I intact.
  productsSheet.getRange(sheetRow, 1, 1, 7).clearContent();
  productsSheet.getRange(sheetRow, 10).clearContent();
  SpreadsheetApp.flush();
  return { success: true, message: "Product deleted. Existing sales history has been retained." };
}

function deleteSaleForShop_(ss, rowNumber) {
  const row = Number(rowNumber);
  if (!Number.isInteger(row) || row < CONFIG.FIRST_ROW || row > CONFIG.LAST_ROW) throw new Error("Invalid sale record.");
  const sheet = getSheet_(ss, SHEET_NAMES.SALES);
  const values = sheet.getRange(row, 1, 1, 8).getValues()[0];
  if (!values[0] || !values[1]) throw new Error("Sale record was not found or has already been deleted.");
  // Clear input cells only; keep template formula columns C, F and H.
  sheet.getRange(row, 1, 1, 2).clearContent();
  sheet.getRange(row, 4, 1, 2).clearContent();
  sheet.getRange(row, 7).clearContent();
  sheet.getRange(row, 9, 1, 5).clearContent();
  SpreadsheetApp.flush();
  return { success: true, message: "Sale deleted and inventory totals recalculated." };
}

function deleteExpenseForShop_(ss, rowNumber) {
  const row = Number(rowNumber);
  if (!Number.isInteger(row) || row < CONFIG.FIRST_ROW || row > CONFIG.LAST_ROW) throw new Error("Invalid expense record.");
  const sheet = getSheet_(ss, SHEET_NAMES.EXPENSES);
  const values = sheet.getRange(row, 1, 1, 5).getValues()[0];
  if (!values[0] || !values[2]) throw new Error("Expense record was not found or has already been deleted.");
  sheet.getRange(row, 1, 1, 5).clearContent();
  return { success: true, message: "Expense deleted." };
}


/* ============================================================
   MONEY & ACCOUNTS — derived from source transactions
   Sales and Expenses remain the authoritative records. Only manual
   adjustments are stored in Money Ledger, preventing double counting.
   ============================================================ */
function getOrCreateMoneyLedger_(ss) {
  let sh = ss.getSheetByName("Money Ledger");
  if (!sh) {
    sh = ss.insertSheet("Money Ledger");
    sh.getRange(1,1,1,8).setValues([["Date","Direction","Category","Description","Amount","Payment Method","Transaction Code","Notes"]]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function getOrCreateReconciliation_(ss) {
  let sh = ss.getSheetByName("Balance Checks");
  if (!sh) {
    sh = ss.insertSheet("Balance Checks");
    sh.getRange(1,1,1,5).setValues([["Checked At","Payment Method","Expected Balance","Actual Balance","Variance"]]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function getAccountsForShop_(ss) {
  const methods = ["Cash","M-Pesa","Bank","Other","Unassigned"];
  const totals = {};
  const daily = {};
  const day = (value) => { const key=dateKey_(value); if(!key)return null; if(!daily[key])daily[key]={date:key,received:0,spent:0,net:0}; return daily[key]; };
  methods.forEach(m => totals[m] = { received:0, spent:0, expected:0, actual:null, variance:null });
  const sales = getSheet_(ss,SHEET_NAMES.SALES).getRange("A5:M504").getValues();
  sales.forEach(r => {
    if (!r[0] || !r[1]) return;
    const method = String(r[8] || "Unassigned");
    if (!totals[method]) totals[method] = {received:0,spent:0,expected:0,actual:null,variance:null};
    const paid=Number(r[9])||0; totals[method].received += paid;
    const d=day(r[0]); if(d)d.received+=paid;
  });
  const expenses = getSheet_(ss,SHEET_NAMES.EXPENSES).getRange("A5:E504").getValues();
  expenses.forEach(r => {
    if (!r[0] || !r[2]) return;
    const method = String(r[4] || "Unassigned");
    if (!totals[method]) totals[method] = {received:0,spent:0,expected:0,actual:null,variance:null};
    const spent=Number(r[3])||0; totals[method].spent += spent;
    const d=day(r[0]); if(d)d.spent+=spent;
  });
  const ledger = getOrCreateMoneyLedger_(ss);
  if (ledger.getLastRow() >= 2) ledger.getRange(2,1,ledger.getLastRow()-1,8).getValues().forEach(r => {
    if (!r[0]) return;
    const method = String(r[5] || "Other");
    if (!totals[method]) totals[method] = {received:0,spent:0,expected:0,actual:null,variance:null};
    const amount=Number(r[4])||0; const d=day(r[0]);
    if (String(r[1]) === "IN") { totals[method].received += amount; if(d)d.received+=amount; }
    else { totals[method].spent += amount; if(d)d.spent+=amount; }
  });
  Object.keys(totals).forEach(m => totals[m].expected = money_(totals[m].received - totals[m].spent));
  const checks = getOrCreateReconciliation_(ss);
  const latest = {};
  if (checks.getLastRow() >= 2) checks.getRange(2,1,checks.getLastRow()-1,5).getValues().forEach(r => { if (r[1]) latest[String(r[1])] = {actual:Number(r[3])||0, checkedAt:r[0]}; });
  Object.keys(totals).forEach(m => {
    if (latest[m]) { totals[m].actual=latest[m].actual; totals[m].variance=money_(latest[m].actual-totals[m].expected); totals[m].checkedAt=latest[m].checkedAt; }
  });
  const entries = ledger.getLastRow() < 2 ? [] : ledger.getRange(2,1,ledger.getLastRow()-1,8).getValues().map((r,i)=>({rowNumber:i+2,date:r[0],direction:r[1],category:r[2],description:r[3],amount:Number(r[4])||0,paymentMethod:r[5],transactionCode:r[6],notes:r[7]})).reverse();
  const dailyCashFlow=Object.values(daily).map(d=>({date:d.date,received:money_(d.received),spent:money_(d.spent),net:money_(d.received-d.spent)})).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30);
  return {accounts:totals, entries, dailyCashFlow, note:"Balances are estimates based only on transactions recorded in ShopPilot. M-Pesa and bank balances are not verified live."};
}
function addMoneyEntryForShop_(ss, body) {
  const direction = String(body.direction || "").toUpperCase();
  if (!["IN","OUT"].includes(direction)) throw new Error("Choose money received or money spent.");
  const category = cleanText_(body.category,"category",60);
  const description = cleanText_(body.description,"description",200);
  const amount = validNumber_(body.amount,"amount",0.01);
  const method = cleanText_(body.paymentMethod,"payment method",40);
  const date = body.date ? new Date(String(body.date)+"T12:00:00") : new Date();
  if (isNaN(date.getTime())) throw new Error("Enter a valid date.");
  const code = String(body.transactionCode||"").trim().slice(0,60);
  const notes = String(body.notes||"").trim().slice(0,200);
  const sh = getOrCreateMoneyLedger_(ss);
  sh.appendRow([date,direction,category,description,amount,method,code,notes]);
  return {success:true,message:"Money entry recorded."};
}
function saveReconciliationForShop_(ss, body) {
  const method = cleanText_(body.paymentMethod,"payment method",40);
  const actual = validNumber_(body.actualBalance,"actual balance",0);
  const accounts = getAccountsForShop_(ss);
  const expected = accounts.accounts[method] ? accounts.accounts[method].expected : 0;
  getOrCreateReconciliation_(ss).appendRow([new Date(),method,expected,actual,money_(actual-expected)]);
  return {success:true,message:"Actual balance saved for reconciliation."};
}

/* ============================================================
   16. MANUAL AUTHORIZATION
   Run once from the Apps Script editor if permissions are
   requested. Do not expose this function through the frontend.
   ============================================================ */

function authorizeDriveAccess() {
  DriveApp.getFileById(CONFIG.TEMPLATE_ID).getName();
  SpreadsheetApp.openById(CONFIG.REGISTRY_ID).getName();

  return "ShopPilot permissions authorized.";
}
function forceDriveAuthorization() {
  const templateId = CONFIG.TEMPLATE_ID;

  // Access the ShopPilot master template
  const template = DriveApp.getFileById(templateId);

  // Create a temporary copy to trigger the required Drive permission
  const testCopy = template.makeCopy(
    "ShopPilot Authorization Test"
  );

  // Delete the temporary copy by moving it to Trash
  testCopy.setTrashed(true);

  Logger.log("Google Drive authorization successful.");
}

/* ============================================================
   TEAM ACCESS MODULE — integrated from backend/ShopPilot-TeamAccess.gs
   ============================================================ */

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
  getShopCustomization: "settings.view", saveShopCustomization: "settings.update",
  getShopAppConfiguration: "settings.view",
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

  // Fail closed if an email is invited to multiple shops. A future shop
  // selector must use a server-issued membership identifier, not a client
  // supplied spreadsheet ID.
  const email = String(user.email).trim().toLowerCase();
  const matches = [];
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
      if (status === "Invited" || status === "Active" ||
          status === "Inactive" || status === "Removed") {
        matches.push({ ss: ss, sheet: sh, row: row, rowNumber: j + 2, status: status });
      }
    }
  }

  if (!matches.length) throw new Error("No shop membership was found for this account.");
  if (matches.length > 1) {
    throw new Error("This email is associated with more than one shop. Ask the shop owners to resolve duplicate invitations before signing in.");
  }

  const match = matches[0];
  if (match.status === "Inactive" || match.status === "Removed") {
    throw new Error("Your ShopPilot team access is inactive. Contact the shop owner.");
  }

  const storedUid = String(match.row[0] || "").trim();
  if (storedUid && storedUid !== String(user.uid)) {
    throw new Error("This invitation is already linked to another account.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const currentUid = String(match.sheet.getRange(match.rowNumber, 1).getValue() || "").trim();
    const currentStatus = String(match.sheet.getRange(match.rowNumber, 4).getValue() || "").trim();
    if (currentUid && currentUid !== String(user.uid)) {
      throw new Error("This invitation is already linked to another account.");
    }
    if (currentStatus === "Inactive" || currentStatus === "Removed") {
      throw new Error("Your ShopPilot team access is inactive. Contact the shop owner.");
    }
    if (currentStatus !== "Invited" && currentStatus !== "Active") {
      throw new Error("This invitation is no longer active.");
    }
    match.sheet.getRange(match.rowNumber, 1).setValue(user.uid);
    match.sheet.getRange(match.rowNumber, 4).setValue("Active");
    match.sheet.getRange(match.rowNumber, 8).setValue(new Date());
  } finally {
    lock.releaseLock();
  }

  let permissions = [];
  try { permissions = JSON.parse(String(match.row[4] || "[]")); } catch (_) {}
  return { ss: match.ss, role: "employee", uid: user.uid, email: user.email,
    memberRow: match.rowNumber, permissions: permissions.filter(p => SP_PERMISSION_KEYS.includes(p)) };
}

function enforceActionPermission_(context, action) {
  if (context.role === "owner") return;
  if (action === "getAccessProfile" || action === "recordTeamPresence") return;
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
    const link = "https://shoppilot-official.github.io/shoppilot/";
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

function recordTeamPresence_(context) {
  if (context.role !== "employee" || !context.memberRow) throw new Error("Employee presence can only be recorded for an active team member.");
  const sh = spTeamSheet_(context.ss, false);
  if (!sh) throw new Error("Team membership was not found.");
  const row = context.memberRow;
  if (String(sh.getRange(row, 4).getValue() || "") !== "Active") throw new Error("Team access is not active.");
  sh.getRange(row, 8).setValue(new Date());
  return { success: true, message: "Presence updated." };
}

function updateTeamPermissions_(context, body) {
  if (context.role !== "owner") throw new Error("Only the shop owner can change team permissions.");
  const email = String(body.email || "").trim().toLowerCase();
  const sh = spTeamSheet_(context.ss, false);
  if (!email) throw new Error("Team member email is required.");
  if (!sh) throw new Error("Team member was not found.");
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
    body && (body.sku || body.email || body.rowNumber || body.customerName || body.customerId) || ""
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



/* ============================================================
   17. SUBSCRIPTIONS, CREDIT ACCOUNTS AND FINANCE
   All records are scoped to the already-resolved private shop.
   ============================================================ */

function initializeSubscription_(ss) {
  let sh = ss.getSheetByName("Subscription");
  if (!sh) {
    sh = ss.insertSheet("Subscription");
    sh.getRange("A1:I1").setValues([[
      "Plan", "Status", "Trial Start", "Trial End", "Period Start",
      "Period End", "Updated At", "Last Payment Checkout ID", "Last Receipt"
    ]]);
    sh.setFrozenRows(1);
  } else if (!sh.getRange("H1").getValue()) {
    sh.getRange("H1:I1").setValues([["Last Payment Checkout ID", "Last Receipt"]]);
  }
  if (!sh.getRange("A2").getValue()) {
    const now = new Date();
    sh.getRange("A2:G2").setValues([[
      "Starter", "trial", now, new Date(now.getTime() + 7 * 86400000),
      "", "", now
    ]]);
  }
  return sh;
}

function getSubscriptionForShop_(ss) {
  const sh = initializeSubscription_(ss);
  const row = sh.getRange("A2:G2").getValues()[0];
  const now = new Date();
  const plan = String(row[0] || "Starter");
  const status = String(row[1] || "starter").toLowerCase();
  const trialEnd = row[3] instanceof Date ? row[3] : null;
  const periodEnd = row[5] instanceof Date ? row[5] : null;
  const trialActive = status === "trial" && trialEnd && trialEnd.getTime() > now.getTime();
  const paidActive = status === "active" && periodEnd && periodEnd.getTime() > now.getTime();
  const isPro = Boolean(trialActive || paidActive);
  const month = Utilities.formatDate(now, CONFIG.TIMEZONE, "yyyy-MM");
  const sales = getSalesForShop_(ss).sales.filter(x =>
    x.date && Utilities.formatDate(new Date(x.date), CONFIG.TIMEZONE, "yyyy-MM") === month
  ).length;
  const expenses = getExpensesForShop_(ss).expenses.filter(x =>
    x.date && Utilities.formatDate(new Date(x.date), CONFIG.TIMEZONE, "yyyy-MM") === month
  ).length;
  return {
    plan: isPro ? (trialActive ? "Pro Trial" : plan) : "Starter",
    status: trialActive ? "trial" : (paidActive ? "active" : "starter"),
    isPro: isPro,
    trialEndsAt: trialEnd ? trialEnd.toISOString() : null,
    currentPeriodEndsAt: periodEnd ? periodEnd.toISOString() : null,
    limits: {
      products: isPro ? null : 25,
      salesPerMonth: isPro ? null : 100,
      expensesPerMonth: isPro ? null : 100
    },
    usage: {
      products: getProductsForShop_(ss).totalProducts,
      salesThisMonth: sales,
      expensesThisMonth: expenses
    }
  };
}

const SP_CREDIT_CUSTOMERS = "Credit Customers";
const SP_CREDIT_LEDGER = "Credit Ledger";
const SP_CREDIT_CUSTOMER_HEADERS = [
  "Customer ID", "Name", "Phone", "Credit Limit", "Created At", "Status"
];
const SP_CREDIT_LEDGER_HEADERS = [
  "Entry ID", "Request ID", "Timestamp", "Customer ID", "Type",
  "Amount", "Sale ID", "Payment Method", "Reference", "Notes",
  "Actor UID", "Actor Email"
];

function spCreditSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  return sh;
}

function spCreditCustomers_(ss) {
  return spCreditSheet_(ss, SP_CREDIT_CUSTOMERS, SP_CREDIT_CUSTOMER_HEADERS);
}
function spCreditLedger_(ss) {
  return spCreditSheet_(ss, SP_CREDIT_LEDGER, SP_CREDIT_LEDGER_HEADERS);
}
function spCreditRows_(ss) {
  const sh = spCreditCustomers_(ss);
  return sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, SP_CREDIT_CUSTOMER_HEADERS.length).getValues();
}
function spCreditLedgerRows_(ss) {
  const sh = spCreditLedger_(ss);
  return sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, SP_CREDIT_LEDGER_HEADERS.length).getValues();
}
function spFindCreditCustomer_(ss, customerId) {
  const id = cleanText_(customerId, "customer ID", 80);
  const rows = spCreditRows_(ss);
  const index = rows.findIndex(r => String(r[0]) === id);
  if (index < 0) throw new Error("Credit customer was not found.");
  return { row: index + 2, values: rows[index] };
}
function spCreditBalance_(ledgerRows, customerId) {
  let balance = 0, totalCredit = 0, totalPaid = 0, lastActivityAt = null;
  ledgerRows.forEach(r => {
    if (String(r[3]) !== String(customerId)) return;
    const amount = Number(r[5]) || 0;
    if (String(r[4]) === "CREDIT_SALE" || String(r[4]) === "PENDING") { balance += amount; totalCredit += amount; }
    if (String(r[4]) === "PAYMENT") { balance -= amount; totalPaid += amount; }
    if (r[2] && (!lastActivityAt || new Date(r[2]).getTime() > new Date(lastActivityAt).getTime())) lastActivityAt = r[2];
  });
  return { balance: money_(Math.max(0, balance)), totalCredit: money_(totalCredit), totalPaid: money_(totalPaid), lastActivityAt: lastActivityAt };
}
function spRequestAlreadyUsed_(ledgerRows, requestId) {
  const id = String(requestId || "").trim();
  return id && ledgerRows.some(r => String(r[1] || "") === id);
}

function getCreditAccounts_(ss) {
  const customers = spCreditRows_(ss);
  const ledger = spCreditLedgerRows_(ss);
  let outstanding = 0, paymentsReceived = 0;
  const list = customers.map(r => {
    const balance = spCreditBalance_(ledger, r[0]);
    outstanding += balance.balance;
    paymentsReceived += balance.totalPaid;
    return {
      customerId: String(r[0]), name: String(r[1] || ""), phone: String(r[2] || ""),
      creditLimit: Number(r[3]) || 0, totalCredit: balance.totalCredit,
      totalPaid: balance.totalPaid, balance: balance.balance,
      lastActivityAt: balance.lastActivityAt, status: String(r[5] || "Active")
    };
  }).filter(c => c.status !== "Removed");
  return {
    summary: { outstanding: money_(outstanding), customerCount: list.length, paymentsReceived: money_(paymentsReceived) },
    customers: list
  };
}

function addCreditCustomer_(ss, body) {
  const name = cleanText_(body.name, "customer name", 100);
  const phone = String(body.phone || "").trim().slice(0, 40);
  const limit = body.creditLimit === undefined || body.creditLimit === "" ? 0 : validNumber_(body.creditLimit, "credit limit", 0);
  const sh = spCreditCustomers_(ss);
  const rows = spCreditRows_(ss);
  if (rows.some(r => String(r[1] || "").trim().toLowerCase() === name.toLowerCase() && String(r[5]) !== "Removed")) {
    throw new Error("A customer with this name already exists. Use the existing customer account.");
  }
  sh.appendRow([Utilities.getUuid(), name, phone, money_(limit), new Date(), "Active"]);
  return { success: true, message: "Credit customer added." };
}

function updateCreditCustomer_(ss, body) {
  const found = spFindCreditCustomer_(ss, body.customerId);
  const name = body.name === undefined ? String(found.values[1]) : cleanText_(body.name, "customer name", 100);
  const phone = body.phone === undefined ? String(found.values[2] || "") : String(body.phone || "").trim().slice(0, 40);
  const limit = body.creditLimit === undefined ? Number(found.values[3]) || 0 : validNumber_(body.creditLimit, "credit limit", 0);
  const status = body.status === undefined ? String(found.values[5] || "Active") : String(body.status);
  if (!["Active", "Inactive"].includes(status)) throw new Error("Choose a valid customer status.");
  const balance = spCreditBalance_(spCreditLedgerRows_(ss), body.customerId).balance;
  if (limit > 0 && limit < balance) throw new Error("Credit limit cannot be lower than the customer's current outstanding balance.");
  spCreditCustomers_(ss).getRange(found.row, 2, 1, 5).setValues([[name, phone, money_(limit), found.values[4], status]]);
  return { success: true, message: "Credit customer updated." };
}

function addCreditSale_(ss, body, context) {
  enforceSubscriptionLimit_(ss, "sales");
  const requestId = cleanText_(body.requestId, "request ID", 100);
  const customer = spFindCreditCustomer_(ss, body.customerId);
  if (String(customer.values[5] || "Active") !== "Active") throw new Error("This customer account is inactive.");
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new Error("Add at least one product to the credit sale.");

  const productRows = getSheet_(ss, SHEET_NAMES.PRODUCTS).getRange("A5:J504").getValues();
  let total = 0;
  const verifiedItems = items.map(item => {
    const sku = cleanText_(item.sku, "product SKU", 40);
    const qty = validNumber_(item.quantity, "quantity", 1);
    if (!Number.isInteger(qty)) throw new Error("Sale quantities must be whole numbers.");
    const row = productRows.find(r => String(r[0]).trim().toLowerCase() === sku.toLowerCase());
    if (!row) throw new Error("Product " + sku + " was not found.");
    const unitPrice = validNumber_(row[4], "selling price", 0.01);
    total += qty * unitPrice;
    return { sku: sku, quantity: qty, price: unitPrice };
  });
  total = money_(total);
  const paidNow = body.amountPaidNow === undefined || body.amountPaidNow === "" ? 0 : validNumber_(body.amountPaidNow, "amount paid now", 0);
  if (paidNow > total) throw new Error("Amount paid now cannot exceed the sale total.");
  // Reserve the idempotency key and enforce the credit limit under the same
  // script lock so concurrent checkouts cannot both spend the same limit.
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let reservationRow;
  try {
    const ledgerRows = spCreditLedgerRows_(ss);
    if (spRequestAlreadyUsed_(ledgerRows, requestId)) throw new Error("This credit sale request was already processed or is being processed.");
    if (ledgerRows.some(r => String(r[3]) === String(body.customerId) && String(r[4]) === "PENDING")) {
      throw new Error("This customer has a credit sale awaiting reconciliation. Resolve the pending sale before creating another credit sale.");
    }
    const current = spCreditBalance_(ledgerRows, body.customerId).balance;
    const limit = Number(customer.values[3]) || 0;
    if (limit > 0 && current + total - paidNow > limit) throw new Error("This sale would exceed the customer's credit limit.");
    const ledgerSheet = spCreditLedger_(ss);
    reservationRow = ledgerSheet.getLastRow() + 1;
    ledgerSheet.getRange(reservationRow, 1, 1, SP_CREDIT_LEDGER_HEADERS.length).setValues([[
      Utilities.getUuid(), requestId, new Date(), body.customerId, "PENDING",
      money_(total - paidNow), "", "", "", "Sale reservation — reconcile if left pending",
      context.uid, context.email
    ]]);
  } finally { lock.releaseLock(); }

  try {
    const saleResult = recordNewSaleForShop_(ss, {
      customerName: String(customer.values[1]),
      items: verifiedItems,
      paymentMethod: paidNow > 0 ? cleanText_(body.paymentMethod || "Cash", "payment method", 40) : "Credit",
      amountPaid: paidNow,
      paymentNote: String(body.notes || "").trim().slice(0, 100)
    });
    const saleId = saleResult.saleId || "";
    spCreditLedger_(ss).getRange(reservationRow, 5, 1, 3).setValues([[
      "CREDIT_SALE", money_(total - paidNow), saleId
    ]]);
    return { success: true, message: saleResult.message || "Credit sale recorded." };
  } catch (error) {
    // Keep the reservation PENDING on every ambiguous failure. Apps Script
    // may have written some sale rows before an exception; retaining the
    // reservation blocks duplicate retries until a human reconciles Sales.
    const row = spCreditLedger_(ss).getRange(reservationRow, 1, 1, SP_CREDIT_LEDGER_HEADERS.length).getValues()[0];
    if (String(row[4]) === "PENDING") {
      spCreditLedger_(ss).getRange(reservationRow, 10).setValue(
        "Reconciliation required after error: " + String(error.message || error).slice(0, 150)
      );
    }
    throw error;
  }
}

function addCreditPayment_(ss, body, context) {
  const requestId = cleanText_(body.requestId, "request ID", 100);
  const customerId = cleanText_(body.customerId, "customer ID", 80);
  const amount = money_(validNumber_(body.amount, "payment amount", 0.01));
  const method = cleanText_(body.paymentMethod, "payment method", 40);
  if (!["Cash", "M-Pesa", "Bank", "Other"].includes(method)) throw new Error("Choose a valid payment method.");
  const reference = String(body.reference || "").trim().slice(0, 80);
  const notes = String(body.notes || "").trim().slice(0, 200);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const customer = spFindCreditCustomer_(ss, customerId);
    const ledgerSheet = spCreditLedger_(ss);
    const ledgerRows = spCreditLedgerRows_(ss);
    if (ledgerRows.some(r => String(r[3]) === customerId && String(r[4]) === "PENDING")) {
      throw new Error("This customer has a credit sale awaiting reconciliation. Resolve the pending sale before recording a repayment.");
    }
    const pendingPayment = ledgerRows.find(r =>
      String(r[3]) === customerId && String(r[4]) === "PAYMENT_PENDING"
    );
    if (pendingPayment && String(pendingPayment[1]) !== requestId) {
      throw new Error("This customer has a repayment awaiting reconciliation. Retry its original request before recording another payment.");
    }

    let existingIndex = ledgerRows.findIndex(r => String(r[1]) === requestId);
    let entryId;
    let ledgerRow;
    if (existingIndex >= 0) {
      ledgerRow = ledgerRows[existingIndex];
      if (String(ledgerRow[4]) === "PAYMENT") throw new Error("This payment request was already processed.");
      if (String(ledgerRow[4]) !== "PAYMENT_PENDING") throw new Error("This request ID is already used by another credit transaction.");
      if (String(ledgerRow[3]) !== customerId || money_(Number(ledgerRow[5]) || 0) !== amount ||
          String(ledgerRow[7]) !== method || String(ledgerRow[8] || "") !== reference) {
        throw new Error("This payment request ID is already reserved for different payment details.");
      }
      entryId = String(ledgerRow[0]);
    } else {
      const balance = spCreditBalance_(ledgerRows, customerId).balance;
      if (amount > balance) throw new Error("Payment cannot exceed the outstanding balance.");
      entryId = Utilities.getUuid();
      const paidAt = new Date();
      ledgerSheet.appendRow([
        entryId, requestId, paidAt, customerId, "PAYMENT_PENDING",
        amount, "", method, reference, notes, context.uid, context.email
      ]);
      existingIndex = ledgerSheet.getLastRow() - 2;
    }

    // Use a deterministic marker so a retry can detect whether the cash
    // receipt was already written before a previous execution was interrupted.
    const moneySheet = getOrCreateMoneyLedger_(ss);
    const marker = "SPCREDIT:" + entryId;
    const moneyLast = moneySheet.getLastRow();
    const moneyRows = moneyLast < 2 ? [] : moneySheet.getRange(2, 1, moneyLast - 1, 8).getValues();
    const alreadyPosted = moneyRows.some(r => String(r[6] || "") === marker);
    if (!alreadyPosted) {
      moneySheet.appendRow([
        ledgerRows[existingIndex]?.[2] || new Date(), "IN", "Credit repayment",
        "Repayment from " + String(customer.values[1]), amount, method, marker,
        [reference ? "Customer reference: " + reference : "", notes].filter(Boolean).join(" | ")
      ]);
    }

    // Finalize only after the matching money receipt exists. If this write
    // fails, retrying the same request ID finds the marker and safely resumes.
    ledgerSheet.getRange(existingIndex + 2, 5).setValue("PAYMENT");
    return { success: true, message: "Credit payment recorded." };
  } finally {
    lock.releaseLock();
  }
}

function getCreditLedger_(ss, body) {
  const customerId = cleanText_(body.customerId, "customer ID", 80);
  spFindCreditCustomer_(ss, customerId);
  const range = spDateRange_(body || {});
  const allRows = spCreditLedgerRows_(ss).filter(r => String(r[3]) === customerId);
  let balance = 0;
  const allEntries = allRows.map(r => {
    if (String(r[4]) === "CREDIT_SALE" || String(r[4]) === "PENDING") balance += Number(r[5]) || 0;
    if (String(r[4]) === "PAYMENT") balance -= Number(r[5]) || 0;
    return {
      entryId: String(r[0]), timestamp: r[2], type: String(r[4]),
      amount: Number(r[5]) || 0, saleId: String(r[6] || ""),
      paymentMethod: String(r[7] || ""), reference: String(r[8] || ""),
      notes: String(r[9] || ""), balance: money_(Math.max(0, balance))
    };
  });
  const entries = allEntries.filter(entry => spWithinRange_(entry.timestamp, range));
  return { customerId: customerId, entries: entries, balance: money_(Math.max(0, balance)) };
}

function getCreditStatement_(ss, body) {
  const customer = spFindCreditCustomer_(ss, body.customerId);
  const ledger = getCreditLedger_(ss, body);
  return {
    customer: { customerId: String(customer.values[0]), name: String(customer.values[1]), phone: String(customer.values[2] || "") },
    entries: ledger.entries,
    balance: ledger.balance,
    generatedAt: new Date().toISOString()
  };
}

function spDateRange_(body) {
  const from = body.from ? new Date(String(body.from) + "T00:00:00") : null;
  const to = body.to ? new Date(String(body.to) + "T23:59:59") : null;
  if (from && isNaN(from.getTime())) throw new Error("Invalid start date.");
  if (to && isNaN(to.getTime())) throw new Error("Invalid end date.");
  if (from && to && from > to) throw new Error("Start date must be before end date.");
  return { from: from, to: to };
}
function spWithinRange_(value, range) {
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return false;
  return (!range.from || d >= range.from) && (!range.to || d <= range.to);
}

const SP_COA_SHEET = "Accounting Chart";
const SP_JOURNAL_SHEET = "Accounting Journal";
const SP_COA_HEADERS = ["Code", "Account Name", "Type", "Normal Balance", "Active", "Created At"];
const SP_JOURNAL_HEADERS = ["Entry ID", "Date", "Description", "Reference", "Debit Account", "Credit Account", "Amount", "Created By", "Created At"];

function spAccountingSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function spEnsureAccountingChart_(ss) {
  const sh = spAccountingSheet_(ss, SP_COA_SHEET, SP_COA_HEADERS);
  if (sh.getLastRow() < 2) {
    const now = new Date();
    const rows = [
      ["1000","Cash","Asset","DEBIT",true,now],
      ["1010","M-Pesa","Asset","DEBIT",true,now],
      ["1020","Bank","Asset","DEBIT",true,now],
      ["1100","Accounts Receivable","Asset","DEBIT",true,now],
      ["1200","Inventory","Asset","DEBIT",true,now],
      ["1500","Property & Equipment","Asset","DEBIT",true,now],
      ["2000","Accounts Payable","Liability","CREDIT",true,now],
      ["2100","Customer Deposits Held","Liability","CREDIT",true,now],
      ["3000","Owner Capital","Equity","CREDIT",true,now],
      ["3100","Retained Earnings","Equity","CREDIT",true,now]
    ];
    sh.getRange(2,1,rows.length,SP_COA_HEADERS.length).setValues(rows);
  }
  return sh;
}

function spEnsureAccountingAccount_(ss, code, name, type, normal) {
  const sh = spEnsureAccountingChart_(ss);
  const rows = sh.getLastRow() < 2 ? [] : sh.getRange(2,1,sh.getLastRow()-1,SP_COA_HEADERS.length).getValues();
  if (!rows.some(r => String(r[0]) === String(code))) {
    sh.appendRow([String(code),name,type,normal,true,new Date()]);
  }
}

function spPaymentAccountCode_(method) {
  const m = String(method || "").trim().toLowerCase();
  if (m === "cash") return "1000";
  if (m === "m-pesa" || m === "mpesa") return "1010";
  if (m === "bank") return "1020";
  return "1000";
}

/*
 * Rebuild the generated source journal from authoritative ShopPilot records.
 * It is intentionally separate from the owner's manual journal so each refresh
 * is idempotent and edits/deletes automatically replace prior generated lines.
 */
function spRebuildOperationalJournal_(ss) {
  const sh = spAccountingSheet_(ss,"Accounting Auto Journal",SP_JOURNAL_HEADERS);
  const rows = [];
  const add = (date,description,reference,debit,credit,amount) => {
    const n = money_(Number(amount)||0);
    if (n < 0.005) return;
    rows.push([Utilities.getUuid(),date || new Date(),description,String(reference||"").slice(0,80),debit,credit,n,"ShopPilot system",new Date()]);
  };
  spEnsureAccountingAccount_(ss,"4000","Sales Revenue","Income","CREDIT");
  spEnsureAccountingAccount_(ss,"5000","Cost of Goods Sold","Expense","DEBIT");
  spEnsureAccountingAccount_(ss,"6000","Operating Expenses","Expense","DEBIT");
  spEnsureAccountingAccount_(ss,"4100","Other Income","Income","CREDIT");

  const sales = getSheet_(ss,SHEET_NAMES.SALES).getRange("A5:O504").getValues();
  let cumulativeCogs = 0;
  sales.forEach((r,i) => {
    if (!r[0] || !r[1]) return;
    const date = r[0], ref = "SALE-ROW-" + (i + CONFIG.FIRST_ROW);
    const total = money_(Number(r[5])||0), paid = Math.min(total,Math.max(0,Number(r[9])||0));
    const outstanding = money_(Math.max(0,total-paid));
    const method = spPaymentAccountCode_(r[8]);
    if (paid > 0) add(date,"Sale receipt",ref,method,"4000",paid);
    if (outstanding > 0) add(date,"Unpaid sale / receivable",ref,"1100","4000",outstanding);
    const cogs = money_((Number(r[6])||0)*(Number(r[3])||0));
    if (cogs > 0) {
      cumulativeCogs = money_(cumulativeCogs+cogs);
      add(date,"Cost of goods sold",ref,"5000","1200",cogs);
    }
  });
  // Reconstruct the opening inventory basis from current on-hand stock plus
  // the recorded cost of units already sold. This keeps inventory from going
  // negative while clearly exposing the need for a proper purchase ledger.
  const productRows = getSheet_(ss,SHEET_NAMES.PRODUCTS).getRange("A5:J504").getValues();
  const currentInventory = money_(productRows.reduce((sum,r) =>
    sum + Math.max(0,Number(r[8])||0)*Math.max(0,Number(r[3])||0),0));
  const inventoryBasis = money_(currentInventory+cumulativeCogs);
  if (inventoryBasis > 0) add(new Date(0),"Opening inventory basis","SYSTEM:OPENING-INVENTORY","1200","3000",inventoryBasis);

  const expenses = getSheet_(ss,SHEET_NAMES.EXPENSES).getRange("A5:E504").getValues();
  expenses.forEach((r,i) => {
    if (!r[0] || !r[2]) return;
    add(r[0],String(r[1]||"Operating expense")+": "+String(r[2]||""),"EXP-ROW-"+(i+CONFIG.FIRST_ROW),"6000",spPaymentAccountCode_(r[4]),r[3]);
  });

  const moneySheet = getOrCreateMoneyLedger_(ss);
  if (moneySheet.getLastRow() >= 2) {
    moneySheet.getRange(2,1,moneySheet.getLastRow()-1,8).getValues().forEach((r,i) => {
      if (!r[0] || !(Number(r[4]) > 0)) return;
      const direction = String(r[1]||"").toUpperCase();
      const method = spPaymentAccountCode_(r[5]);
      const marker = String(r[6]||"");
      const ref = marker || "MONEY-ROW-"+(i+2);
      if (marker.indexOf("SPCREDIT:") === 0) {
        add(r[0],"Customer credit repayment",ref,method,"1100",r[4]);
      } else if (direction === "IN") {
        add(r[0],String(r[2]||"Other income")+": "+String(r[3]||""),ref,method,"4100",r[4]);
      } else if (direction === "OUT") {
        add(r[0],String(r[2]||"Money spent")+": "+String(r[3]||""),ref,"6000",method,r[4]);
      }
    });
  }

  if (sh.getLastRow() > 1) sh.getRange(2,1,sh.getLastRow()-1,SP_JOURNAL_HEADERS.length).clearContent();
  if (rows.length) sh.getRange(2,1,rows.length,SP_JOURNAL_HEADERS.length).setValues(rows);
  return rows.length;
}

function getBalanceSheet_(context, body) {
  const ss = context.ss;
  const chart = spEnsureAccountingChart_(ss);
  spRebuildOperationalJournal_(ss);
  const manual = spAccountingSheet_(ss,SP_JOURNAL_SHEET,SP_JOURNAL_HEADERS);
  const automatic = spAccountingSheet_(ss,"Accounting Auto Journal",SP_JOURNAL_HEADERS);
  const accounts = chart.getLastRow() < 2 ? [] : chart.getRange(2,1,chart.getLastRow()-1,SP_COA_HEADERS.length).getValues()
    .filter(r => r[0] && r[4] !== false)
    .map(r => ({code:String(r[0]),name:String(r[1]),type:String(r[2]),normal:String(r[3]).toUpperCase()}));
  const byCode = Object.fromEntries(accounts.map(a => [a.code,{...a,debits:0,credits:0,balance:0}]));
  [manual,automatic].forEach(journal => {
    if (journal.getLastRow() < 2) return;
    journal.getRange(2,1,journal.getLastRow()-1,SP_JOURNAL_HEADERS.length).getValues().forEach(r => {
      if (!r[0]) return;
      const date = r[1] instanceof Date ? r[1] : new Date(r[1]);
      if (body && body.asOf && !isNaN(date.getTime()) && date > new Date(String(body.asOf)+"T23:59:59")) return;
      const debit = byCode[String(r[4])], credit = byCode[String(r[5])], amount = Number(r[6]) || 0;
      if (debit) debit.debits += amount;
      if (credit) credit.credits += amount;
    });
  });
  Object.values(byCode).forEach(a => a.balance = money_(a.normal === "DEBIT" ? a.debits-a.credits : a.credits-a.debits));
  const group = type => Object.values(byCode).filter(a => a.type === type).map(a => ({code:a.code,name:a.name,balance:a.balance})).filter(a => Math.abs(a.balance) >= 0.005);
  const assets = group("Asset"), liabilities = group("Liability"), equity = group("Equity");
  const income = group("Income"), expenses = group("Expense");
  const total = rows => money_(rows.reduce((n,a)=>n+a.balance,0));
  const netIncome = money_(total(income)-total(expenses));
  const totalAssets = total(assets), totalLiabilities = total(liabilities);
  const totalEquity = money_(total(equity)+netIncome);
  const equityWithEarnings = equity.slice();
  if (Math.abs(netIncome) >= 0.005) equityWithEarnings.push({code:"CURRENT-PERIOD",name:"Current period earnings",balance:netIncome});
  return {
    asOf: body && body.asOf || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd"),
    assets, liabilities, equity:equityWithEarnings,
    totalAssets, totalLiabilities, totalEquity,
    totalLiabilitiesAndEquity: money_(totalLiabilities+totalEquity),
    difference: money_(totalAssets-totalLiabilities-totalEquity),
    balanced: Math.abs(totalAssets-totalLiabilities-totalEquity) < 0.01,
    accounts: accounts.map(a=>({code:a.code,name:a.name,type:a.type,normalBalance:a.normal})),
    generatedEntries: automatic.getLastRow() > 1 ? automatic.getLastRow()-1 : 0,
    note: "Includes recorded sales, unpaid sales, cost of goods sold, recorded expenses, credit repayments and manual money-ledger entries. Opening inventory is estimated from current on-hand quantities and recorded unit costs plus recorded COGS; enter supplier purchases and opening cash/bank balances for a fully reconciled statement."
  };
}

function postJournalEntry_(context, body) {
  if (!context || context.role !== "owner") throw new Error("Only the shop owner can post accounting journal entries.");
  const debitCode = cleanText_(body.debitAccount,"debit account",20);
  const creditCode = cleanText_(body.creditAccount,"credit account",20);
  if (debitCode === creditCode) throw new Error("Debit and credit accounts must be different.");
  const amount = validNumber_(body.amount,"amount",0.01);
  const description = cleanText_(body.description,"description",200);
  const dateText = String(body.date || "").trim();
  const date = dateText ? new Date(dateText+"T12:00:00") : new Date();
  if (isNaN(date.getTime())) throw new Error("Enter a valid journal date.");
  const chart = spEnsureAccountingChart_(context.ss);
  const rows = chart.getLastRow() < 2 ? [] : chart.getRange(2,1,chart.getLastRow()-1,SP_COA_HEADERS.length).getValues();
  const active = new Set(rows.filter(r=>r[4]!==false).map(r=>String(r[0])));
  if (!active.has(debitCode) || !active.has(creditCode)) throw new Error("Select two active accounts from the chart of accounts.");
  const journal = spAccountingSheet_(context.ss,SP_JOURNAL_SHEET,SP_JOURNAL_HEADERS);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const id = Utilities.getUuid();
    journal.appendRow([id,date,description,String(body.reference||"").trim().slice(0,80),debitCode,creditCode,money_(amount),context.email,new Date()]);
    SpreadsheetApp.flush();
    return {success:true,message:"Balanced journal entry posted.",entryId:id};
  } finally { lock.releaseLock(); }
}

function getFinanceSummary_(context, body) {
  const ss = context.ss;
  const range = spDateRange_(body || {});
  const sales = getSalesForShop_(ss).sales.filter(s => spWithinRange_(s.date, range));
  const expenses = getExpensesForShop_(ss).expenses.filter(e => spWithinRange_(e.date, range));
  let revenue = 0, cogs = 0, cashReceived = 0;
  const paymentMethods = {};
  sales.forEach(s => {
    revenue += Number(s.salesTotal) || 0;
    cogs += (Number(s.salesTotal) || 0) - (Number(s.grossProfit) || 0);
    const paid = Number(s.amountPaid) || 0;
    cashReceived += paid;
    const method = String(s.paymentMethod || "Unassigned");
    paymentMethods[method] = (paymentMethods[method] || 0) + paid;
  });
  const creditRows = spCreditLedgerRows_(ss).filter(r =>
    String(r[4]) === "PAYMENT" && spWithinRange_(r[2], range)
  );
  let creditRepayments = 0;
  creditRows.forEach(r => {
    const amount = Number(r[5]) || 0;
    creditRepayments += amount;
    const method = String(r[7] || "Other");
    paymentMethods[method] = (paymentMethods[method] || 0) + amount;
  });
  const expenseTotal = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const grossProfit = money_(revenue - cogs);
  return {
    period: { from: body.from || null, to: body.to || null },
    revenue: money_(revenue), costOfGoodsSold: money_(cogs), grossProfit: grossProfit,
    expenses: money_(expenseTotal), netResult: money_(grossProfit - expenseTotal),
    cashReceived: money_(cashReceived), creditRepayments: money_(creditRepayments),
    totalCashCollections: money_(cashReceived + creditRepayments),
    currentOutstandingCredit: money_(getCreditAccounts_(ss).summary.outstanding),
    paymentMethods: Object.keys(paymentMethods).reduce((o, k) => { o[k] = money_(paymentMethods[k]); return o; }, {}),
    note: "Revenue includes sales recorded in the selected period, including unpaid credit sales. Credit repayments are cash collections, not new revenue. Cash and provider balances are not independently verified."
  };
}

function exportFinanceReport_(context, body) {
  if (context.role !== "owner" && !context.permissions.includes("finance.export")) throw new Error("You do not have permission to export finance reports.");
  const summary = getFinanceSummary_(context, body || {});
  const rows = [
    ["Metric", "Amount"],
    ["Revenue", summary.revenue],
    ["Cost of goods sold", summary.costOfGoodsSold],
    ["Gross profit", summary.grossProfit],
    ["Expenses", summary.expenses],
    ["Net result", summary.netResult],
    ["Cash received from sales", summary.cashReceived],
    ["Current outstanding credit", summary.currentOutstandingCredit]
  ];
  Object.keys(summary.paymentMethods).forEach(k => rows.push(["Payments received - " + k, summary.paymentMethods[k]]));
  const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
  return { filename: "shoppilot-finance-" + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyyMMdd-HHmm") + ".csv", mimeType: "text/csv", csv: csv, summary: summary };
}

function getEmployeePerformance_(context, body) {
  if (context.role !== "owner" && !context.permissions.includes("finance.employee_performance")) {
    throw new Error("You do not have permission to view employee activity.");
  }
  const range = spDateRange_(body || {});
  const sh = spAuditSheet_(context.ss, false);
  if (!sh || sh.getLastRow() < 2) return { employees: [], note: "No employee audit activity is available for this period." };
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, SP_AUDIT_HEADERS.length).getValues();
  const byActor = {};
  rows.forEach(r => {
    if (!spWithinRange_(r[1], range)) return;
    const uid = String(r[2] || "");
    if (!uid || String(r[4]) !== "employee") return;
    // Employees may view only their own activity; only the owner can filter
    // or view other team members' activity.
    if (context.role !== "owner" && uid !== context.uid) return;
    if (context.role === "owner" && body.actorUid && String(body.actorUid) !== uid) return;
    if (!byActor[uid]) byActor[uid] = {
      uid: uid, email: String(r[3] || ""), activityCount: 0,
      salesActions: 0, expenseActions: 0, lastActiveAt: r[1]
    };
    byActor[uid].activityCount++;
    if (String(r[5]) === "addSale" || String(r[5]) === "addCreditSale") byActor[uid].salesActions++;
    if (String(r[5]) === "addExpense") byActor[uid].expenseActions++;
    if (new Date(r[1]).getTime() > new Date(byActor[uid].lastActiveAt).getTime()) byActor[uid].lastActiveAt = r[1];
  });
  return {
    employees: Object.values(byActor),
    note: context.role === "owner"
      ? "Activity counts are based on successful audited actions, not transaction value. Historical activity before audit logging is excluded."
      : "Only your own audited activity is shown. These are action counts, not transaction value."
  };
}


/* ============================================================
   18. SUBSCRIPTION LIMITS AND VERIFIED M-PESA PAYMENTS
   ============================================================ */
function enforceSubscriptionLimit_(ss, type) {
  const sub = getSubscriptionForShop_(ss);
  if (sub.isPro) return;
  const limits = { products: 25, sales: 100, expenses: 100 };
  const usage = { products: sub.usage.products, sales: sub.usage.salesThisMonth, expenses: sub.usage.expensesThisMonth };
  if (usage[type] >= limits[type]) throw new Error("Starter plan limit reached. Upgrade to ShopPilot Pro to continue.");
}

