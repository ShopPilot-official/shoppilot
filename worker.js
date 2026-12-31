export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Cache-Control": "no-store"
    };

    const respond = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...cors, "Content-Type": "application/json" }
      });

    if (request.method === "OPTIONS")
      return new Response(null, { headers: cors });

    const url = new URL(request.url);

    if (url.pathname === "/health" && request.method === "GET") {
      return respond({ status: "online", service: "ShopPilot API", version: "2.5" });
    }

    if (request.method !== "POST")
      return respond({ success: false, error: "Not found." }, 404);

    if (url.pathname === "/auth/verify") {
      const auth = await authenticate(request, env);
      if (!auth.ok)
        return respond({ authenticated: false, error: auth.error }, auth.status);
      return respond({
        authenticated: true,
        uid: auth.user.localId,
        email: auth.user.email || "",
        displayName: auth.user.displayName || ""
      });
    }

    if (url.pathname === "/shop/create") {
      const auth = await authenticate(request, env);
      if (!auth.ok)
        return respond({ success: false, error: auth.error }, auth.status);
      let body;
      try { body = await request.json(); }
      catch { return respond({ success: false, error: "Invalid request body." }, 400); }
      const result = await callAppsScript(env, {
        action: "createShop", idToken: auth.token, shopName: body.shopName
      });
      return respond(result.data, result.status);
    }

    if (url.pathname === "/ai/business/ask") {
      const auth = await authenticate(request, env);
      if (!auth.ok)
        return respond({ success: false, error: auth.error }, auth.status);

      let body = {};
      try { body = await request.json(); }
      catch { return respond({ success: false, error: "Invalid request body." }, 400); }

      const question = String(body.question || "").trim();
      if (!question || question.length > 2500)
        return respond({ success: false, error: "Enter a question of up to 2,500 characters." }, 400);

      const history = Array.isArray(body.history) ? body.history.slice(-8).map(item => ({
        role: item?.role === "assistant" ? "assistant" : "user",
        content: String(item?.content || "").slice(0, 1800)
      })) : [];
      const result = await answerShopBusinessQuestion(env, auth.token, question, history);
      return respond(result.data, result.status);
    }

    const routeActions = {
      "/dashboard/data": "getDashboardData",
      "/dashboard/chart-data": "getDashboardChartData",
      "/products/data": "getProducts",
      "/products/add": "addProduct",
      "/products/edit": "editProduct",
      "/products/delete": "deleteProduct",
      "/sales/data": "getSales",
      "/sales/add": "addSale",
      "/sales/edit": "editSale",
      "/sales/delete": "deleteSale",
      "/expenses/data": "getExpenses",
      "/expenses/add": "addExpense",
      "/expenses/edit": "editExpense",
      "/expenses/delete": "deleteExpense",
      "/reports/data": "getReports",
      "/settings/data": "getShopSettings",
      "/settings/save": "saveShopSettings",
      "/customization/data": "getShopCustomization",
      "/customization/save": "saveShopCustomization",
      "/app/configuration": "getShopAppConfiguration",
      "/app/configuration/active": "getActiveShopAppConfiguration",
      "/app/configuration/history": "getShopAppConfigurationHistory",
      "/app/configuration/apply": "applyShopAppConfiguration",
      "/app/configuration/rollback": "rollbackShopAppConfiguration",
      "/accounts/data": "getAccounts",
      "/accounts/entry": "addMoneyEntry",
      "/accounts/reconcile": "saveReconciliation",
      "/subscription/data": "getSubscription",
      "/access/profile": "getAccessProfile",
      "/team/data": "getTeamData",
      "/team/presence/ping": "recordTeamPresence",
      "/team/invite": "inviteTeamMember",
      "/team/permissions/update": "updateTeamPermissions",
      "/team/member/status": "updateTeamMemberStatus",
      "/credits/data": "getCreditAccounts",
      "/credits/customer/add": "addCreditCustomer",
      "/credits/customer/update": "updateCreditCustomer",
      "/credits/sale/add": "addCreditSale",
      "/credits/payment/add": "addCreditPayment",
      "/credits/ledger": "getCreditLedger",
      "/credits/statement": "getCreditStatement",
      "/audit/data": "getAuditTrail",
      "/finance/summary": "getFinanceSummary",
      "/finance/balance-sheet": "getBalanceSheet",
      "/finance/journal-entry": "postJournalEntry",
      "/finance/export": "exportFinanceReport",
      "/finance/employee-performance": "getEmployeePerformance"
    };

    const action = routeActions[url.pathname];
    if (!action)
      return respond({ success: false, error: "Not found." }, 404);

    const auth = await authenticate(request, env);
    if (!auth.ok)
      return respond({ success: false, error: auth.error }, auth.status);

    let body = {};
    try { body = await request.json(); }
    catch { return respond({ success: false, error: "Invalid request body." }, 400); }

    const result = await callAppsScript(env, {
      ...body, action, idToken: auth.token
    });
    return respond(result.data, result.status);
  }
};

async function answerShopBusinessQuestion(env, idToken, question, history = []) {
  // Fetch only the datasets relevant to the question. The old implementation
  // hit Apps Script with ten simultaneous requests for every single AI prompt.
  const q = String(question || "").toLowerCase();
  const sources = [["dashboard", "getDashboardData"]];
  const add = (key, action) => {
    if (!sources.some(item => item[0] === key)) sources.push([key, action]);
  };

  if (/stock|inventor|product|restock|sku/.test(q)) {
    add("products", "getProducts");
  } else if (/sale|revenue|income|customer|transaction/.test(q)) {
    add("sales", "getSales");
    add("products", "getProducts");
  } else if (/expense|spend|cost|supplier/.test(q)) {
    add("expenses", "getExpenses");
  } else if (/balance sheet|asset|liabilit|equity|finance|cash|profit|bank|account/.test(q)) {
    add("financeSummary", "getFinanceSummary");
    add("balanceSheet", "getBalanceSheet");
    add("accounts", "getAccounts");
  } else if (/credit|debt|owing|owed|loan|repayment/.test(q)) {
    add("creditAccounts", "getCreditAccounts");
  } else if (/report|weekly|monthly|daily|management/.test(q)) {
    add("sales", "getSales");
    add("expenses", "getExpenses");
    add("reports", "getReports");
  } else {
    add("sales", "getSales");
    add("expenses", "getExpenses");
    add("products", "getProducts");
  }

  const results = await Promise.all(sources.map(async ([key, action]) => {
    const response = await callAppsScript(env, { action, idToken });
    return [key, response.status === 200 && response.data?.success !== false
      ? limitShopData(response.data)
      : { unavailable: true, reason: response.data?.error || "Data unavailable" }];
  }));

  const businessData = Object.fromEntries(results);
  const available = Object.values(businessData).some(value => !value?.unavailable);
  if (!available) {
    return {
      status: 502,
      data: { success: false, error: "ShopPilot could not load your business records. Please try again." }
    };
  }

  return {
    status: 200,
    data: {
      success: true,
      answer: buildFreeBusinessAnswer(question, businessData),
      readOnly: true,
      mode: "free-data",
      generatedAt: new Date().toISOString()
    }
  };
}

function buildFreeBusinessAnswer(question, businessData) {
  const q = String(question || "").toLowerCase();
  const unwrap = value => {
    let v = value;
    for (let i = 0; i < 3 && v && typeof v === "object" && !Array.isArray(v); i++) {
      if (v.data && typeof v.data === "object") v = v.data;
      else break;
    }
    return v;
  };
  const get = key => unwrap(businessData && businessData[key]);
  const money = value => {
    const n = Number(value);
    return Number.isFinite(n) ? "KSh " + n.toLocaleString("en-KE", {maximumFractionDigits: 2}) : "Not available";
  };
  const pick = (obj, keys) => {
    if (!obj || typeof obj !== "object") return undefined;
    for (const key of keys) if (obj[key] !== undefined && obj[key] !== null && obj[key] !== "") return obj[key];
    return undefined;
  };
  const lines = [];
  const addMetric = (label, obj, keys, isMoney = true) => {
    const v = pick(obj, keys);
    if (v !== undefined) lines.push("• " + label + ": " + (isMoney ? money(v) : Number(v).toLocaleString("en-KE")));
  };
  const addList = (label, value, nameKeys) => {
    const v = get(value);
    if (!v || v.unavailable) { lines.push("• " + label + ": No data available."); return; }
    const list = Array.isArray(v) ? v : (Array.isArray(v.items) ? v.items : (Array.isArray(v.data) ? v.data : null));
    if (list) {
      lines.push(label + ": " + list.length + " record(s).");
      list.slice(0, 5).forEach((item, i) => {
        const name = pick(item, nameKeys || ["name","productName","product","item","description","customerName"]);
        const qty = pick(item, ["quantity","stock","currentStock"]);
        lines.push("  " + (i + 1) + ". " + String(name || "Record") + (qty !== undefined ? " — quantity " + qty : ""));
      });
    } else if (typeof v === "object") {
      const count = pick(v, ["totalProducts","count","total","totalItems"]);
      lines.push(label + (count !== undefined ? ": " + count + " record(s)." : ": Records are available."));
    } else lines.push(label + ": " + String(v));
  };

  const dashboard = get("dashboard") || {};
  const finance = get("financeSummary") || {};
  const balance = get("balanceSheet") || {};
  const products = get("products");
  const sales = get("sales");
  const expenses = get("expenses");
  const reports = get("reports");
  const accounts = get("accounts");
  const source = Object.assign({}, dashboard, finance);
  const heading = "Here’s your ShopPilot business snapshot";
  if (/stock|inventor|product|restock/.test(q)) {
    lines.push("Inventory");
    addMetric("Products recorded", source, ["totalProducts","productCount"], false);
    addMetric("Low-stock alerts", source, ["stockAlerts","lowStockItems"], false);
    addList("Product records", "products", ["name","productName","product","item"]);
    lines.push("Tip: Review products with low quantities and update their reorder levels.");
  } else if (/expense|spend|cost/.test(q)) {
    lines.push("Expenses");
    addMetric("Total expenses", source, ["expenses","totalExpenses","dashboardExpenses"]);
    addList("Expense records", "expenses", ["category","description","name"]);
    lines.push("Tip: Compare each expense category with sales to identify costs that may need attention.");
  } else if (/sale|revenue|income|customer/.test(q)) {
    lines.push("Sales performance");
    addMetric("Revenue", source, ["revenue","totalRevenue","totalSales"]);
    addMetric("Gross profit", source, ["grossProfit"]);
    addMetric("Sales records", source, ["salesCount","totalTransactions"], false);
    addList("Recent sales", "sales", ["customerName","customer","productName","description"]);
  } else if (/balance sheet|asset|liabilit|equity|finance|cash|profit/.test(q)) {
    lines.push("Financial overview");
    addMetric("Revenue", source, ["revenue","totalRevenue"]);
    addMetric("Gross profit", source, ["grossProfit"]);
    addMetric("Expenses", source, ["expenses","totalExpenses"]);
    addMetric("Estimated net result", source, ["netResult","estimatedNetResult"]);
    addMetric("Assets", balance, ["totalAssets","assets"]);
    addMetric("Liabilities", balance, ["totalLiabilities","liabilities"]);
    addMetric("Equity", balance, ["totalEquity","equity"]);
    if (!lines.some(x => /Revenue|Gross profit|Expenses|net result|Assets|Liabilities|Equity/.test(x))) lines.push("Your finance records are available, but the returned summary did not include recognised totals.");
  } else if (/report|weekly|monthly|daily/.test(q)) {
    lines.push("Management report");
    addMetric("Revenue", source, ["revenue","totalRevenue"]);
    addMetric("Gross profit", source, ["grossProfit"]);
    addMetric("Expenses", source, ["expenses","totalExpenses"]);
    addMetric("Net result", source, ["netResult","estimatedNetResult"]);
    addList("Sales", "sales", ["customerName","productName","description"]);
    addList("Expenses", "expenses", ["category","description","name"]);
  } else {
    lines.push("Business performance");
    addMetric("Revenue", source, ["revenue","totalRevenue","totalSales"]);
    addMetric("Gross profit", source, ["grossProfit"]);
    addMetric("Expenses", source, ["expenses","totalExpenses"]);
    addMetric("Estimated net result", source, ["netResult","estimatedNetResult"]);
    addMetric("Products", source, ["totalProducts"], false);
    addMetric("Stock alerts", source, ["stockAlerts","lowStockItems"], false);
    if (lines.length === 1) lines.push("Your shop data is connected, but the dashboard summary did not return recognised figures. Open Reports or Money & Accounts to review the detailed records.");
  }

  const numeric = lines.filter(x => /KSh /.test(x));
  if (numeric.length >= 2 && /how.*going|business overview|overview|doing|performance/.test(q)) {
    const net = pick(source, ["netResult","estimatedNetResult"]);
    if (net !== undefined) lines.push(Number(net) >= 0
      ? "Quick read: Your recorded net result is positive."
      : "Quick read: Your recorded net result is negative. Review expenses and margins.");
  }
  return heading + "\n\n" + lines.join("\n") +
    "\n\nThese figures come from your ShopPilot records. This free mode formats your data into a readable snapshot; it does not invent missing figures or modify your records.";
}
function limitShopData(value, depth = 0) {
  if (depth > 5 || value == null) return value;
  if (Array.isArray(value)) return value.slice(0, 100).map(item => limitShopData(item, depth + 1));
  if (typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (/token|password|secret|email|phone|mobile|address|authorization/i.test(key)) continue;
      out[key] = limitShopData(item, depth + 1);
    }
    return out;
  }
  if (typeof value === "string") return value.slice(0, 1200);
  return value;
}

async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token)
    return { ok: false, status: 401, error: "Authentication required." };
  if (!env.FIREBASE_API_KEY)
    return { ok: false, status: 503, error: "Authentication service is not configured." };

  try {
    const response = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(env.FIREBASE_API_KEY),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token })
      }
    );
    if (!response.ok)
      return { ok: false, status: 401, error: "Invalid or expired login." };

    const data = await response.json();
    const user = data.users?.[0];
    if (!user || !user.emailVerified || user.disabled)
      return { ok: false, status: 403, error: "A verified, active account is required." };

    return { ok: true, token, user };
  } catch {
    return { ok: false, status: 503, error: "Authentication service unavailable." };
  }
}

async function callAppsScript(env, payload) {
  if (!env.APPS_SCRIPT_URL) {
    return {
      status: 503,
      data: { success: false, error: "Apps Script endpoint is not configured." }
    };
  }

  try {
    const response = await fetch(env.APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });
    const data = await response.json();
    if (!data.success) {
      return {
        status: 400,
        data: { success: false, error: data.error || "Shop service request failed." }
      };
    }
    return { status: 200, data };
  } catch {
    return {
      status: 502,
      data: { success: false, error: "Could not connect to the ShopPilot data service." }
    };
  }
}
