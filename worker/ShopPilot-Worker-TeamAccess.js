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
      return respond({
        status: "online",
        service: "ShopPilot API",
        version: "2.4"
      });
    }

    if (request.method !== "POST")
      return respond({ success: false, error: "Not found." }, 404);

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

      // Team Access
      "/access/profile": "getAccessProfile",
      "/team/data": "getTeamData",
      "/team/presence/ping": "recordTeamPresence",
      "/team/invite": "inviteTeamMember",
      "/team/permissions/update": "updateTeamPermissions",
      "/team/member/status": "updateTeamMemberStatus",

      // Credit Accounts
      "/credits/data": "getCreditAccounts",
      "/credits/customer/add": "addCreditCustomer",
      "/credits/customer/update": "updateCreditCustomer",
      "/credits/sale/add": "addCreditSale",
      "/credits/payment/add": "addCreditPayment",
      "/credits/ledger": "getCreditLedger",
      "/credits/statement": "getCreditStatement",

      // Audit & Finance
      "/audit/data": "getAuditTrail",
      "/finance/summary": "getFinanceSummary",
      "/finance/balance-sheet": "getBalanceSheet",
      "/finance/journal-entry": "postJournalEntry",
      "/finance/export": "exportFinanceReport",
      "/finance/employee-performance": "getEmployeePerformance"
    };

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
      try {
        body = await request.json();
      } catch {
        return respond({ success: false, error: "Invalid request body." }, 400);
      }

      const result = await callAppsScript(env, {
        action: "createShop",
        idToken: auth.token,
        shopName: body.shopName
      });

      return respond(result.data, result.status);
    }


    const action = routeActions[url.pathname];

    if (!action)
      return respond({ success: false, error: "Not found." }, 404);

    const auth = await authenticate(request, env);

    if (!auth.ok)
      return respond({ success: false, error: auth.error }, auth.status);

    let body = {};

    try {
      body = await request.json();
    } catch {
      return respond({ success: false, error: "Invalid request body." }, 400);
    }

    const result = await callAppsScript(env, {
      ...body,
      action,
      idToken: auth.token
    });

    return respond(result.data, result.status);
  }
};

async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ")
    ? header.slice(7).trim()
    : "";

  if (!token)
    return {
      ok: false,
      status: 401,
      error: "Authentication required."
    };

  if (!env.FIREBASE_API_KEY)
    return {
      ok: false,
      status: 503,
      error: "Authentication service is not configured."
    };

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token })
      }
    );

    if (!response.ok)
      return {
        ok: false,
        status: 401,
        error: "Invalid or expired login."
      };

    const data = await response.json();
    const user = data.users?.[0];

    if (!user || !user.emailVerified || user.disabled)
      return {
        ok: false,
        status: 403,
        error: "A verified, active account is required."
      };

    return { ok: true, token, user };

  } catch {
    return {
      ok: false,
      status: 503,
      error: "Authentication service unavailable."
    };
  }
}

async function callAppsScript(env, payload) {
  if (!env.APPS_SCRIPT_URL)
    return {
      status: 503,
      data: {
        success: false,
        error: "Apps Script endpoint is not configured."
      }
    };

  try {
    const response = await fetch(env.APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });

    const data = await response.json();

    if (!data.success)
      return {
        status: 400,
        data: {
          success: false,
          error: data.error || "Shop service request failed."
        }
      };

    return { status: 200, data };

  } catch {
    return {
      status: 502,
      data: {
        success: false,
        error: "Could not connect to the ShopPilot data service."
      }
    };
  }
}

