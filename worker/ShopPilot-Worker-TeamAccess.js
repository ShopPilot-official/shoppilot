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
        version: "2.3"
      });
    }

    const callbackPrefix = "/payments/callback/";
    if (url.pathname.startsWith(callbackPrefix) && request.method === "POST") {
      const callbackToken = url.pathname.slice(callbackPrefix.length);
      if (!/^[0-9a-f-]{36}$/i.test(callbackToken)) {
        return respond({ ResultCode: 0, ResultDesc: "Callback authorization failed." }, 403);
      }
      return handleMpesaCallback(request, env, respond, callbackToken);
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
      "/accounts/data": "getAccounts",
      "/accounts/entry": "addMoneyEntry",
      "/accounts/reconcile": "saveReconciliation",
      "/subscription/data": "getSubscription",

      // Team Access
      "/access/profile": "getAccessProfile",
      "/team/data": "getTeamData",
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

    if (url.pathname === "/subscription/checkout") {
      return startMpesaCheckout(request, env, respond);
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

function mpesaBase(env) {
  return env.MPESA_ENVIRONMENT === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
}

async function getMpesaToken(env) {
  if (!env.MPESA_CONSUMER_KEY || !env.MPESA_CONSUMER_SECRET)
    throw new Error("M-Pesa is not configured yet.");

  const credentials = btoa(
    `${env.MPESA_CONSUMER_KEY}:${env.MPESA_CONSUMER_SECRET}`
  );

  const response = await fetch(
    `${mpesaBase(env)}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: { Authorization: `Basic ${credentials}` }
    }
  );

  const data = await response.json();

  if (!response.ok || !data.access_token)
    throw new Error("Could not authenticate with Safaricom Daraja.");

  return data.access_token;
}

function mpesaTimestamp() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));

  return `${p.year}${p.month}${p.day}${p.hour}${p.minute}${p.second}`;
}

function normalizeKenyanPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");

  if (/^0[17]\d{8}$/.test(digits))
    return `254${digits.slice(1)}`;

  if (/^254[17]\d{8}$/.test(digits))
    return digits;

  throw new Error("Enter a valid Kenyan M-Pesa number.");
}

async function startMpesaCheckout(request, env, respond) {
  const auth = await authenticate(request, env);

  if (!auth.ok)
    return respond({ success: false, error: auth.error }, auth.status);

  let body;

  try {
    body = await request.json();
  } catch {
    return respond({ success: false, error: "Invalid request body." }, 400);
  }

  const plan = body.plan;

  if (!["monthly", "yearly"].includes(plan))
    return respond({ success: false, error: "Choose a valid subscription plan." }, 400);

  let phone;

  try {
    phone = normalizeKenyanPhone(body.phone);
  } catch (e) {
    return respond({ success: false, error: e.message }, 400);
  }

  if (
    !env.MPESA_CONSUMER_KEY ||
    !env.MPESA_CONSUMER_SECRET ||
    !env.MPESA_SHORTCODE ||
    !env.MPESA_PASSKEY ||
    !env.MPESA_CALLBACK_SECRET
  ) {
    return respond({
      success: false,
      error: "M-Pesa checkout is not configured yet."
    }, 503);
  }

  const intent = await callAppsScript(env, {
    action: "createPaymentIntent",
    idToken: auth.token,
    plan,
    phone
  });

  if (intent.status !== 200 || !intent.data.data?.intentRef)
    return respond(intent.data, intent.status);

  const payment = intent.data.data;

  try {
    const accessToken = await getMpesaToken(env);
    const timestamp = mpesaTimestamp();
    const shortcode = String(env.MPESA_SHORTCODE);
    const password = btoa(
      `${shortcode}${env.MPESA_PASSKEY}${timestamp}`
    );

    if (!/^[0-9a-f-]{36}$/i.test(String(payment.callbackToken || ""))) {
      throw new Error("Secure payment callback token is missing.");
    }
    const callbackUrl = new URL(
      "/payments/callback/" + encodeURIComponent(payment.callbackToken),
      request.url
    );

    const transactionType =
      env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline";

    const payload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: transactionType,
      Amount: payment.amount,
      PartyA: phone,
      PartyB: String(env.MPESA_PARTY_B || shortcode),
      PhoneNumber: phone,
      CallBackURL: callbackUrl.toString(),
      AccountReference: "ShopPilot",
      TransactionDesc: plan === "yearly"
        ? "ShopPilot Pro Yearly"
        : "ShopPilot Pro Monthly"
    };

    const response = await fetch(
      `${mpesaBase(env)}/mpesa/stkpush/v1/processrequest`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    const result = await response.json();

    if (
      !response.ok ||
      String(result.ResponseCode) !== "0" ||
      !result.CheckoutRequestID
    ) {
      return respond({
        success: false,
        error: result.errorMessage ||
          result.ResponseDescription ||
          "Safaricom did not accept the payment request."
      }, 502);
    }

    const saved = await callAppsScript(env, {
      action: "updatePaymentIntent",
      idToken: auth.token,
      intentRef: payment.intentRef,
      checkoutRequestId: result.CheckoutRequestID,
      merchantRequestId: result.MerchantRequestID
    });

    if (saved.status !== 200)
      return respond({
        success: false,
        error: "Payment prompt was sent, but ShopPilot could not save its reference."
      }, 502);

    return respond({
      success: true,
      message: "M-Pesa payment prompt sent. Complete it on your phone, then refresh subscription status.",
      checkoutRequestId: result.CheckoutRequestID
    });

  } catch (e) {
    return respond({
      success: false,
      error: e.message || "M-Pesa checkout could not be started."
    }, 502);
  }
}

async function handleMpesaCallback(request, env, respond, callbackToken) {
  try {
    const body = await request.json();
    const callback = body?.Body?.stkCallback;

    if (!callback?.CheckoutRequestID)
      return respond({
        ResultCode: 0,
        ResultDesc: "Callback received."
      });

    const checkoutRequestId = callback.CheckoutRequestID;
    const callbackCode = String(callback.ResultCode);
    const metadata = callback.CallbackMetadata?.Item || [];

    const getMeta = name =>
      metadata.find(x => x.Name === name)?.Value;

    const token = await getMpesaToken(env);
    const timestamp = mpesaTimestamp();
    const shortcode = String(env.MPESA_SHORTCODE || "");
    const password = btoa(
      `${shortcode}${env.MPESA_PASSKEY}${timestamp}`
    );

    const queryResponse = await fetch(
      `${mpesaBase(env)}/mpesa/stkpushquery/v1/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          BusinessShortCode: shortcode,
          Password: password,
          Timestamp: timestamp,
          CheckoutRequestID: checkoutRequestId
        })
      }
    );

    const query = await queryResponse.json();

    if (!queryResponse.ok || String(query.ResponseCode) !== "0")
      return respond({
        ResultCode: 0,
        ResultDesc: "Callback received; transaction verification is pending."
      });

    const queryCode = String(query.ResultCode ?? "");

    if (queryCode !== callbackCode)
      return respond({
        ResultCode: 0,
        ResultDesc: "Callback result did not match Daraja query."
      });

    const success = queryCode === "0";

    if (
      success &&
      (!getMeta("MpesaReceiptNumber") ||
       Number(getMeta("Amount")) <= 0)
    ) {
      return respond({
        ResultCode: 0,
        ResultDesc: "Payment metadata incomplete; manual review required."
      });
    }

    const internal = await fetch(env.APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "completePayment",
        callbackSecret: env.MPESA_CALLBACK_SECRET,
        callbackToken: callbackToken,
        checkoutRequestId,
        success,
        amount: getMeta("Amount"),
        phoneNumber: getMeta("PhoneNumber"),
        receipt: getMeta("MpesaReceiptNumber"),
        resultCode: queryCode
      }),
      redirect: "follow"
    });

    const result = await internal.json();

    if (!internal.ok || !result.success)
      return respond({
        ResultCode: 0,
        ResultDesc: "Callback received; ShopPilot could not finalize it yet."
      });

    return respond({
      ResultCode: 0,
      ResultDesc: "Accepted."
    });

  } catch {
    return respond({
      ResultCode: 0,
      ResultDesc: "Callback received for verification."
    });
  }
}