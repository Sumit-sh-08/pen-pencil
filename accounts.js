// Customer accounts for the Paper & Pencil storefront.
//
// Two ways to sign in:
//  1. Hosted (default): shoppers sign in on Shopify's secure customer accounts page.
//     Google (Gmail) sign-in is turned on in Shopify Admin > Settings > Customer accounts.
//  2. In-site (optional): set customerAccountApi.clientId in config.js to a public Customer
//     Account API client from the Headless sales channel. login.html then uses OAuth 2.0
//     Authorization Code + PKCE and shows the shopper's previous purchases on this site.
//     Shopify requires HTTPS callback URLs, so in-site mode stays off on localhost.
(() => {
  "use strict";

  // Only local previews can switch stores. Public pages always use the deployed store.
  const local =
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) || location.protocol === "file:";
  const published = window.SHOPIFY_CONFIG || {};
  let active = published;
  if (local) {
    try {
      const preview = JSON.parse(localStorage.getItem("pp-config"));
      if (typeof preview?.domain === "string" && typeof preview?.storefrontAccessToken === "string")
        active = preview;
    } catch {
      /* Browser storage can be unavailable. */
    }
  }
  const domain = String(active.domain || "")
    .trim()
    .toLowerCase();
  const validDomain = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain);
  let accountUrl = "";
  if (validDomain) {
    // Shopify's /account route also works when previewing a different store.
    accountUrl = "https://" + domain + "/account";
    const portal = published.customerAccounts;
    if (portal?.domain === domain && portal.url) {
      try {
        const url = new URL(portal.url);
        if (url.protocol === "https:" && !url.username && !url.password) accountUrl = url.href;
      } catch {
        /* Use the store route instead. */
      }
    }
  }
  window.paperStore = { local, active, accountUrl };
  const setup = document.getElementById("setupOpen");
  if (setup) setup.hidden = !local;

  // Only login.html has the account panel.
  if (!document.body.classList.contains("login-page")) return;

  const $ = (id) => document.getElementById(id);
  const panel = document.querySelector(".account-panel");
  const signIn = $("signIn");
  const loginActions = $("loginActions");
  const unavailable = $("unavailable");
  if (!panel || !signIn || !loginActions || !unavailable) return;

  const esc = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const money = (amount, currency) => {
    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: currency || "INR",
        maximumFractionDigits: 2,
        minimumFractionDigits: 0,
      }).format(Number(amount) || 0);
    } catch {
      return String(amount ?? "") + " " + String(currency ?? "");
    }
  };

  // Per-tab storage for short-lived sign-in state. Nothing sensitive goes in localStorage.
  const session = {
    get(key, fallback = null) {
      try {
        const raw = sessionStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        sessionStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* Browser storage can be unavailable. */
      }
    },
  };
  const KEY_FLOW = "pp-account-flow";
  const KEY_TOKENS = "pp-account-tokens";
  const KEY_SILENT = "pp-account-silent-at";
  const KEY_BAG = "pp-account-from-bag";
  const REMEMBER_KEY = "pp-account-returning";

  const params = new URLSearchParams(location.search);

  // Keep "Back to bag" working when the shopper came from the shopping bag.
  const fromBag = params.get("from") === "bag" || session.get(KEY_BAG) === true;
  if (params.get("from") === "bag") session.set(KEY_BAG, true);
  if (fromBag) {
    document.querySelectorAll("[data-return]").forEach((link) => {
      link.href = "index.html#bag";
      const label = link.querySelector("span");
      if (label) label.textContent = "Back to bag";
    });
  }

  const HELP_NATIVE =
    "You'll continue to Shopify's secure sign-in page. Choose Continue with Google (Gmail) to use your Google account, or get a one-time code by email. We never see or store your password.";
  const HELP_HOSTED =
    "Shopify's secure sign-in page opens in a new tab. Choose Continue with Google (Gmail) or get a one-time code by email. Past orders placed with the same email are listed in your Shopify account.";

  function showView(view) {
    loginActions.hidden = view !== "signin";
    $("accountLoading").hidden = view !== "loading";
    $("accountView").hidden = view !== "account";
    unavailable.hidden = view !== "unavailable";
    panel.classList.toggle("wide", view === "account");
  }
  function notice(message, isError = true) {
    const el = $("accountNotice");
    if (!el) return;
    el.textContent = message || "";
    el.hidden = !message;
    el.classList.toggle("error", Boolean(isError));
  }
  function setHelp(message) {
    const el = $("accountHelp");
    if (el) el.textContent = message;
  }
  function remember(on) {
    try {
      if (on) localStorage.setItem(REMEMBER_KEY, "1");
      else localStorage.removeItem(REMEMBER_KEY);
    } catch {
      /* Browser storage can be unavailable. */
    }
  }
  function isRemembered() {
    try {
      return localStorage.getItem(REMEMBER_KEY) === "1";
    } catch {
      return false;
    }
  }
  function clearTokens() {
    session.remove(KEY_TOKENS);
  }

  // ---- Hosted sign-in (works with no extra configuration) ---------------------------------
  function useHosted() {
    if (!accountUrl) {
      showView("unavailable");
      return;
    }
    showView("signin");
    setHelp(HELP_HOSTED);
    signIn.href = accountUrl;
    signIn.target = "_blank";
    signIn.rel = "noopener noreferrer";
    signIn.onclick = () => {
      setHelp(
        "Finish signing in on Shopify in the new tab. Your past orders are listed on that account page.",
      );
    };
    signIn.hidden = false;
  }

  // ---- In-site account (OAuth 2.0 Authorization Code + PKCE, public client) ---------------
  const api = published.customerAccountApi || {};
  const clientId = typeof api.clientId === "string" ? api.clientId.trim() : "";
  const native =
    Boolean(clientId) &&
    active === published &&
    validDomain &&
    location.protocol === "https:" &&
    Boolean(window.crypto?.subtle) &&
    Boolean(window.TextEncoder);

  // Registered callback: this site's login.html URL without query or hash.
  const pageUrl = location.origin + location.pathname;
  const redirectUri =
    (typeof api.redirectUri === "string" && api.redirectUri.trim()) || pageUrl;
  const logoutUri = typeof api.logoutUri === "string" ? api.logoutUri.trim() : "";

  let discovery = null;
  let accountTokens = null;
  let ordersCursor = null;

  const b64url = (bytes) => {
    let binary = "";
    for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const random = (size) => b64url(crypto.getRandomValues(new Uint8Array(size)));
  async function codeChallenge(verifier) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    return b64url(digest);
  }
  function jwtPayload(token) {
    try {
      const part = String(token || "").split(".")[1];
      if (!part) return null;
      const base = part.replace(/-/g, "+").replace(/_/g, "/");
      const padded = base + "=".repeat((4 - (base.length % 4)) % 4);
      const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  }

  async function endpoints() {
    if (discovery) return discovery;
    const [oidcResponse, apiResponse] = await Promise.all([
      fetch("https://" + domain + "/.well-known/openid-configuration", {
        headers: { Accept: "application/json" },
      }),
      fetch("https://" + domain + "/.well-known/customer-account-api", {
        headers: { Accept: "application/json" },
      }),
    ]);
    if (!oidcResponse.ok || !apiResponse.ok) throw Error("Account service is unavailable.");
    const oidc = await oidcResponse.json();
    const apiConfig = await apiResponse.json();
    if (!oidc.authorization_endpoint || !oidc.token_endpoint || !apiConfig.graphql_api)
      throw Error("Secure sign-in is not configured for this store.");
    discovery = {
      authorization: oidc.authorization_endpoint,
      token: oidc.token_endpoint,
      logout: oidc.end_session_endpoint || "",
      issuer: oidc.issuer || "",
      graphql: apiConfig.graphql_api,
    };
    return discovery;
  }

  function showSignIn(message = "", isError = true) {
    showView("signin");
    signIn.hidden = false;
    notice(message, isError);
  }

  // Remove one-time OAuth parameters from the address bar and history.
  function cleanUrl() {
    try {
      const url = new URL(location.href);
      [
        "code",
        "state",
        "error",
        "error_description",
        "error_uri",
        "iss",
        "scope",
        "authuser",
        "prompt",
        "hd",
        "login",
        "loggedout",
      ].forEach((key) => url.searchParams.delete(key));
      history.replaceState({}, "", url.pathname + (url.search || "") + (url.hash || ""));
    } catch {
      /* History can be unavailable on file URLs. */
    }
  }

  async function beginAuth(mode) {
    showView("loading");
    $("loadingText").textContent =
      mode === "silent" ? "Restoring your account…" : "Opening secure sign-in…";
    notice("");
    try {
      const auth = await endpoints();
      const verifier = random(64);
      const state = random(32);
      const nonce = random(32);
      const challenge = await codeChallenge(verifier);
      const saved = session.set(KEY_FLOW, {
        state,
        verifier,
        nonce,
        mode,
        redirectUri,
        startedAt: Date.now(),
      });
      if (!saved) throw Error("Your browser blocked storage needed for secure sign-in.");
      if (mode === "silent") session.set(KEY_SILENT, Date.now());
      const url = new URL(auth.authorization);
      url.searchParams.set("scope", "openid email customer-account-api:full");
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("state", state);
      url.searchParams.set("nonce", nonce);
      url.searchParams.set("code_challenge", challenge);
      url.searchParams.set("code_challenge_method", "S256");
      url.searchParams.set("locale", "en");
      url.searchParams.set("region_country", "IN");
      if (mode === "silent") url.searchParams.set("prompt", "none");
      location.assign(url.href);
    } catch (error) {
      console.warn("[account] Could not start sign-in:", error);
      clearTokens();
      showSignIn(
        "We couldn't open secure sign-in. Please try again.",
        true,
      );
    }
  }

  async function tokenRequest(fields) {
    const auth = await endpoints();
    const response = await fetch(auth.token, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({ client_id: clientId, ...fields }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.access_token) {
      const error = Error(
        data.error_description || data.error || "Token request failed (HTTP " + response.status + ")",
      );
      error.oauth = data.error || "";
      throw error;
    }
    return data;
  }

  function saveTokens(data, previous = {}) {
    const tokens = {
      accessToken: data.access_token,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      idToken: data.id_token || previous.idToken || "",
      refreshToken: data.refresh_token || previous.refreshToken || "",
    };
    session.set(KEY_TOKENS, tokens);
    remember(true);
    return tokens;
  }

  async function finishAuth() {
    showView("loading");
    $("loadingText").textContent = "Signing you in…";
    const flow = session.get(KEY_FLOW);
    session.remove(KEY_FLOW);
    const code = params.get("code");
    const state = params.get("state");
    cleanUrl();
    try {
      if (!flow || !code || !state || flow.state !== state || flow.redirectUri !== redirectUri)
        throw Error("Your sign-in session expired. Please try again.");
      if (Date.now() - (Number(flow.startedAt) || 0) > 10 * 60 * 1000)
        throw Error("Your sign-in took too long. Please try again.");
      const data = await tokenRequest({
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        code,
        code_verifier: flow.verifier,
      });
      const claims = jwtPayload(data.id_token);
      const auth = await endpoints();
      if (
        !claims ||
        claims.nonce !== flow.nonce ||
        (claims.aud && claims.aud !== clientId) ||
        (claims.iss && auth.issuer && claims.iss !== auth.issuer)
      )
        throw Error("We couldn't verify your sign-in. Please try again.");
      const tokens = saveTokens(data);
      await loadAccount(tokens);
    } catch (error) {
      console.warn("[account] Sign-in failed:", error);
      clearTokens();
      const message =
        /expired|too long|verify your sign-in|blocked storage/i.test(error.message || "")
          ? error.message
          : "We couldn't complete sign-in. Please try again.";
      showSignIn(message);
    }
  }

  function handleAuthError() {
    const flow = session.get(KEY_FLOW);
    session.remove(KEY_FLOW);
    const code = params.get("error") || "";
    const description = params.get("error_description") || "";
    cleanUrl();
    console.warn("[account] Sign-in was not completed:", code, description);
    if (
      flow?.mode === "silent" ||
      ["login_required", "interaction_required", "consent_required"].includes(code)
    ) {
      remember(false);
      clearTokens();
      showSignIn("Your sign-in has ended. Please sign in again to see your orders.", false);
      return;
    }
    if (code === "access_denied")
      showSignIn("Sign-in was cancelled. You can try again whenever you're ready.", false);
    else showSignIn("We couldn't sign you in. Please try again.", true);
  }

  async function accountGraphql(tokens, query, variables) {
    const auth = await endpoints();
    const response = await fetch(auth.graphql, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: tokens.accessToken,
      },
      body: JSON.stringify({ query, variables }),
    });
    if (response.status === 401) {
      const error = Error("Session expired");
      error.unauthorized = true;
      throw error;
    }
    if (!response.ok) throw Error("Account service returned HTTP " + response.status + ".");
    const result = await response.json();
    if (result.errors?.length) throw Error(result.errors.map((e) => e.message).join("; "));
    return result.data;
  }

  const ORDERS_QUERY = `query AccountOrders($first: Int!, $after: String) {
    customer {
      firstName
      lastName
      emailAddress { emailAddress }
      orders(first: $first, after: $after, reverse: true, sortKey: PROCESSED_AT) {
        nodes {
          id
          name
          processedAt
          financialStatus
          fulfillmentStatus
          totalPrice { amount currencyCode }
          lineItems(first: 20) {
            nodes {
              title
              variantTitle
              quantity
              image { url altText }
            }
          }
        }
        pageInfo { hasNextPage endCursor }
      }
    }
  }`;

  async function queryOrders(tokens, after) {
    const variables = { first: 10, after: after || null };
    try {
      return { data: await accountGraphql(tokens, ORDERS_QUERY, variables), tokens };
    } catch (error) {
      if (!error.unauthorized || !tokens.refreshToken) throw error;
      const fresh = await tokenRequest({
        grant_type: "refresh_token",
        refresh_token: tokens.refreshToken,
      });
      const next = saveTokens(fresh, tokens);
      return { data: await accountGraphql(next, ORDERS_QUERY, variables), tokens: next };
    }
  }

  const FINANCIAL = {
    PAID: ["Paid", "ok"],
    PENDING: ["Payment pending", "wait"],
    AUTHORIZED: ["Authorized", "ok"],
    PARTIALLY_PAID: ["Partially paid", "wait"],
    PARTIALLY_REFUNDED: ["Partially refunded", "wait"],
    REFUNDED: ["Refunded", "muted"],
    VOIDED: ["Voided", "muted"],
    EXPIRED: ["Expired", "muted"],
  };
  const FULFILLMENT = {
    FULFILLED: ["Fulfilled", "ok"],
    PARTIALLY_FULFILLED: ["Partially fulfilled", "wait"],
    UNFULFILLED: ["Processing", "wait"],
    PENDING_FULFILLMENT: ["Processing", "wait"],
    OPEN: ["Processing", "wait"],
    IN_PROGRESS: ["In progress", "wait"],
    ON_HOLD: ["On hold", "wait"],
    SCHEDULED: ["Scheduled", "wait"],
    RESTOCKED: ["Restocked", "muted"],
  };

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  function orderHtml(order) {
    const pills = [FINANCIAL[order.financialStatus], FULFILLMENT[order.fulfillmentStatus]]
      .filter(Boolean)
      .map(([label, tone]) => '<span class="pill ' + tone + '">' + esc(label) + "</span>")
      .join("");
    const items = (order.lineItems?.nodes || [])
      .map((item) => {
        const image = item.image?.url || "";
        const thumb = /^https:\/\//i.test(image)
          ? '<img src="' +
            esc(image) +
            '" alt="' +
            esc(item.image?.altText || "") +
            '" loading="lazy">'
          : "";
        const variant =
          item.variantTitle && item.variantTitle !== "Default Title"
            ? "<small>" + esc(item.variantTitle) + "</small>"
            : "";
        return (
          "<li>" +
          '<span class="order-thumb">' +
          thumb +
          "</span>" +
          '<div class="order-item-copy"><p>' +
          esc(item.title || "Item") +
          "</p>" +
          variant +
          "</div>" +
          '<span class="order-qty">Qty ' +
          esc(item.quantity ?? 1) +
          "</span>" +
          "</li>"
        );
      })
      .join("");
    const date = formatDate(order.processedAt);
    const total = order.totalPrice
      ? money(order.totalPrice.amount, order.totalPrice.currencyCode)
      : "";
    return (
      '<article class="order-card">' +
      '<div class="order-head"><div><h3>' +
      esc(order.name || "Order") +
      "</h3>" +
      (date ? '<p class="order-date">' + esc(date) + "</p>" : "") +
      "</div>" +
      '<div class="order-pills">' +
      pills +
      "</div></div>" +
      (items ? '<ul class="order-items">' + items + "</ul>" : "") +
      '<div class="order-foot"><span>Order total</span><strong>' +
      esc(total || "—") +
      "</strong></div>" +
      "</article>"
    );
  }

  function renderIdentity(customer) {
    const first = String(customer?.firstName || "").trim();
    const last = String(customer?.lastName || "").trim();
    const full = [first, last].filter(Boolean).join(" ");
    const email = customer?.emailAddress?.emailAddress || "";
    $("accountWho").textContent = email
      ? "Signed in as " +
        (full ? full + " (" + email + ")" : email) +
        ". Here are the purchases linked to this account."
      : "Here are the purchases linked to this account.";
  }

  async function loadAccount(tokens) {
    showView("loading");
    $("loadingText").textContent = "Loading your orders…";
    accountTokens = tokens;
    try {
      const result = await queryOrders(tokens, null);
      accountTokens = result.tokens;
      const customer = result.data.customer;
      const orders = customer?.orders?.nodes || [];
      renderIdentity(customer);
      $("ordersStatus").textContent = "";
      $("orders").innerHTML = orders.length
        ? orders.map(orderHtml).join("")
        : '<div class="orders-empty"><h3>No previous purchases yet</h3><p>Orders placed with this email will appear here. If you used a different email at checkout, sign in with that email instead.</p><a class="primary" href="index.html#shop">Start shopping</a></div>';
      ordersCursor = customer?.orders?.pageInfo?.hasNextPage
        ? customer.orders.pageInfo.endCursor
        : null;
      $("ordersMore").hidden = !ordersCursor;
      showView("account");
    } catch (error) {
      console.warn("[account] Could not load account:", error);
      if (error.unauthorized || error.oauth) {
        clearTokens();
        remember(false);
        accountTokens = null;
        showSignIn("Your sign-in has ended. Please sign in again to see your orders.", false);
        return;
      }
      accountTokens = null;
      renderIdentity(null);
      $("orders").innerHTML = "";
      $("ordersMore").hidden = true;
      $("ordersStatus").textContent =
        "We couldn't load your orders right now. Please refresh the page or try again in a moment.";
      showView("account");
    }
  }

  async function loadMoreOrders() {
    if (!ordersCursor || !accountTokens) return;
    const button = $("ordersMore");
    button.disabled = true;
    button.textContent = "Loading…";
    try {
      const result = await queryOrders(accountTokens, ordersCursor);
      accountTokens = result.tokens;
      const connection = result.data.customer?.orders;
      const nodes = connection?.nodes || [];
      $("orders").insertAdjacentHTML("beforeend", nodes.map(orderHtml).join(""));
      ordersCursor = connection?.pageInfo?.hasNextPage ? connection.pageInfo.endCursor : null;
      button.hidden = !ordersCursor;
      $("ordersStatus").textContent = "";
    } catch (error) {
      console.warn("[account] Could not load more orders:", error);
      $("ordersStatus").textContent = "We couldn't load more orders. Please try again.";
    } finally {
      button.disabled = false;
      button.textContent = "Load older orders";
    }
  }

  async function signOut() {
    const tokens = session.get(KEY_TOKENS) || {};
    clearTokens();
    session.remove(KEY_FLOW);
    remember(false);
    accountTokens = null;
    ordersCursor = null;
    try {
      const auth = await endpoints();
      if (!auth.logout) throw Error("No logout endpoint.");
      const url = new URL(auth.logout);
      if (tokens.idToken) url.searchParams.set("id_token_hint", tokens.idToken);
      if (logoutUri) url.searchParams.set("post_logout_redirect_uri", logoutUri);
      location.assign(url.href);
    } catch (error) {
      console.warn("[account] Sign-out redirect failed:", error);
      cleanUrl();
      showSignIn("You've been signed out. Sign in again anytime to see your orders.", false);
    }
  }

  async function start() {
    // Returning from Shopify's sign-in page or sign-out.
    if (params.has("loggedout")) {
      clearTokens();
      session.remove(KEY_FLOW);
      session.remove(KEY_SILENT);
      remember(false);
      cleanUrl();
      showSignIn("You've been signed out. Sign in again anytime to see your orders.", false);
      return;
    }
    if (params.has("error")) {
      handleAuthError();
      return;
    }
    if (params.has("code") || params.has("state")) {
      await finishAuth();
      return;
    }

    // Reuse a token from this browser tab, refresh it, or ask Shopify silently.
    let tokens = session.get(KEY_TOKENS);
    if (tokens && !(tokens.accessToken && Number(tokens.expiresAt) - 30000 > Date.now())) {
      if (tokens.refreshToken) {
        showView("loading");
        $("loadingText").textContent = "Restoring your account…";
        try {
          const fresh = await tokenRequest({
            grant_type: "refresh_token",
            refresh_token: tokens.refreshToken,
          });
          tokens = saveTokens(fresh, tokens);
        } catch (error) {
          console.warn("[account] Could not refresh session:", error);
          tokens = null;
          clearTokens();
        }
      } else {
        tokens = null;
        clearTokens();
      }
    }
    if (tokens?.accessToken) {
      await loadAccount(tokens);
      return;
    }
    const triedAt = Number(session.get(KEY_SILENT, 0)) || 0;
    if (isRemembered() && Date.now() - triedAt > 15000) {
      await beginAuth("silent");
      return;
    }
    showSignIn("");
  }

  if (!native) {
    useHosted();
    return;
  }

  // Native mode: wire up the in-site account experience.
  signIn.href = "#";
  signIn.removeAttribute("target");
  signIn.removeAttribute("rel");
  signIn.hidden = false;
  setHelp(HELP_NATIVE);
  signIn.addEventListener("click", (event) => {
    event.preventDefault();
    notice("");
    beginAuth("login");
  });
  $("signOut").addEventListener("click", signOut);
  $("ordersMore").addEventListener("click", loadMoreOrders);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) start();
  });
  start();
})();
