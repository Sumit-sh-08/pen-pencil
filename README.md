# Paper & Pencil | Shopify customer accounts

The storefront is configured for **2nurs0-qe.myshopify.com**. Confirm this is your intended store before publishing. The source is a standalone static HTML storefront — deploy the extracted folder to your HTTPS host. It is not a Shopify theme.

Customers can sign in with **Google (Gmail)** or a one-time email code on Shopify's secure sign-in page, and returning customers can see their **previous purchases**:

- **On this site (recommended):** `login.html` shows a "Welcome back" page with the shopper's previous orders. This needs a one-time Customer Account API setup in Shopify Admin (steps 2 below).
- **Hosted by Shopify (works out of the box):** the sign-in button opens Shopify's hosted customer account page in a new tab, where past orders are listed. If you skip step 2, the site keeps using this option.

Google sign-in itself is always turned on in Shopify Admin, not in this code (step 1).

## 1. Turn on Google (Gmail) sign-in in Shopify Admin

1. Open [Shopify Admin → Settings → Customer accounts](https://admin.shopify.com/settings/customer_accounts). Under **Accounts in online store and checkout**, choose **Customer accounts** (new customer accounts, passwordless), turn on **Show sign-in links** if shown, and save. Confirm the customer account URL matches `customerAccounts.url` in `config.js`.
2. In **Authentication**, click **Manage**, then **Connect** next to **Google**. Keep the **Sign in with Google** page open — it shows the exact **Authorized JavaScript origins** and **Authorized redirect URI** Shopify expects.
3. In [Google Cloud Console](https://console.cloud.google.com/) create (or pick) a project, configure the OAuth consent screen (**External** audience), then create an OAuth client of type **Web application**. Paste the values from Shopify's page into **Authorized JavaScript origins** and **Authorized redirect URIs** exactly as shown, create the client, and copy its **Client ID** and **Client secret**.
4. Paste the Client ID and Client secret into Shopify's **Sign in with Google** page and click **Save**.
5. In Google Cloud Console open **Audience** and click **Publish app**, otherwise only test users you add manually can sign in. Add your public privacy policy and terms of service links under **Branding** (publish policies in **Shopify Admin → Settings → Policies** first).
6. Decide whether guests can buy. To require every buyer to sign in, go to **Settings → Checkout → Customer contact method** and turn on **Require customers to sign in to their account before checkout**. This affects the whole store; leave it off to allow guests.
7. Verify your products are published to the **Headless** sales channel. Check payments, shipping and taxes before selling.

Shopify's guide: [Connecting Google to customer accounts](https://help.shopify.com/en/manual/customers/customer-accounts/sign-in-options/social-sign-in/google).

When a shopper clicks **Sign in securely** on `login.html`, Shopify's hosted sign-in page now offers **Continue with Google** alongside the email code option.

## 2. Show previous purchases inside this site (optional, recommended)

This connects `login.html` to the [Customer Account API](https://shopify.dev/docs/api/customer) using OAuth 2.0 Authorization Code + PKCE. Everything runs in the browser with a **public client** — there is no server and no client secret.

Prerequisite: the site must be deployed on **HTTPS**. Shopify rejects `http` and `localhost` callback URLs, so on `http://localhost:8000` the site automatically falls back to the hosted Shopify account page.

1. Deploy the site first so you know its address, for example `https://paperandpencil.example`.
2. In [Shopify Admin](https://admin.shopify.com/store/2nurs0-qe), open **Sales channels → Headless**, select your storefront, then **Manage API access → Customer Account API → Manage** (the same screen is described in [Getting started with the Customer Account API](https://shopify.dev/docs/storefronts/headless/building-with-the-customer-account-api/getting-started)).
3. Use a **public / web client** (no client secret). Never put a client secret or Admin API token in these files.
4. In **Application setup** set:
   - **Callback URL:** `https://YOUR-SITE/login.html` (exact URL, including `/login.html`; do not rename `login.html`).
   - **JavaScript origin:** `https://YOUR-SITE` (scheme + host, no path).
   - **Logout URL:** `https://YOUR-SITE/login.html?loggedout=1`.
5. In **Permissions**, enable the customer and order read scopes (`customer_read_customers`, `customer_read_orders`) and save.
6. Copy the **client ID** into `config.js`:

   ```js
   customerAccountApi: {
     clientId: "PASTE_CLIENT_ID_HERE",
   },
   ```

   If you registered a different callback or logout URL than the defaults above, also set `redirectUri` / `logoutUri` in the same object.
7. Redeploy. Open `https://YOUR-SITE/login.html`, click **Sign in securely**, choose **Continue with Google**, and approve. You return to `login.html`, which shows **Welcome back** and the orders linked to that email.

If you leave `clientId` empty, nothing breaks: the button simply opens Shopify's hosted account page in a new tab, exactly as before.

## 3. Run locally and publish

```sh
python3 -m http.server 8000
```

Open [the homepage](http://localhost:8000/) or [the sign-in page](http://localhost:8000/login.html). Press Control+C to stop the server. No build step is needed.

To publish, deploy the contents of this folder with `index.html` at the root of your HTTPS site. Keep `login.html`, `accounts.js`, `config.js`, `app.js`, `style.css` and all images together. If updating an existing project, keep its Git history and any unrelated changes.

Local preview notes:

- On localhost the **Shopify setup** link lets you preview another store's catalog and public Storefront token (`pp-config` in local storage). Browser preview settings never change the deployed configuration. Clear the site's local storage to reset them.
- In-site account mode is off on localhost/http (Shopify requires HTTPS callbacks). Test it on your HTTPS deployment.
- If the catalog cannot load, the site shows sample products with checkout blocked.

## 4. Verify orders and sign-in before launch

1. In a private browser window, buy a product as a guest using an email you control (or add a test order in Shopify Admin). Complete checkout so the order belongs to that email.
2. Open `login.html`, click **Sign in securely**, choose **Continue with Google**, and sign in with the **same email** used at checkout.
3. Confirm the previous order appears under **Previous purchases** (in-site mode) or on Shopify's hosted account page (hosted mode). Check order name, items, quantities, date, status and total.
4. Close the tab and reopen `login.html` in a new tab. A remembered customer is restored automatically while Shopify's session is active; otherwise sign in again with Google and confirm the order list is still there.
5. Click **Sign out**, sign in again, and confirm the session ended and orders still load after signing back in.
6. If you enabled in-site mode, also test as a customer who has no orders yet: the page should say so and offer **Start shopping**.

## How it works and what keeps it secure

- **Google sign-in** is handled entirely by Shopify's hosted authentication page. This site never sees or stores Google passwords or one-time codes.
- **In-site mode** uses OAuth 2.0 Authorization Code with PKCE (`S256`), validates the `state` and `nonce` values, and exchanges the code at Shopify's token endpoint from the browser. No client secret exists in the project.
- **Tokens** (access, refresh and ID token) are kept only in `sessionStorage` for the current browser tab and are never written to `localStorage`, URLs or logs. `localStorage` holds a single non-sensitive flag saying the shopper signed in before, so returning visits can silently restore the session with `prompt=none` (Shopify's first-party session lasts up to 365 days). Access tokens are refreshed when needed.
- **Order data** is fetched live from the Customer Account API (`orders`) with the signed-in customer's token and rendered with HTML escaping. Nothing about orders is cached in the browser.
- **Sign out** clears the tab's tokens and the returning flag, then ends Shopify's customer session through Shopify's logout endpoint.
- **Orders belong to the email.** Shopify links orders to the customer profile for the email used at sign-in. Customers must sign in with the same Gmail address they used at checkout to see those orders. If a customer used a different email at checkout, merge their customer profiles in **Shopify Admin → Customers** or ask them to sign in with that email.
- **Hosted fallback** opens `customerAccounts.url` (`https://shopify.com/84968308987/account`) in a new tab; Shopify handles verification, profiles, order history and sign-out there. The account icon on the static site stays the same regardless of sign-in status.
- **Checkout** asks Shopify to check the current account session with `sso=silent`. An expired or missing session can result in guest checkout when guests are allowed. The static site does not renew Shopify sessions. Customers should use the same email for sign-in and orders.
- Only use a **public Storefront API token** and a **public Customer Account API client ID** in `config.js`. Never put an Admin API token, private Storefront token, client secret, customer password or payment secret in this project. If moving to another store, update the store domain, public Storefront token, customer account URL and Customer Account API client together.

## Troubleshooting in-site mode

- **Shopify shows "invalid client_id" / "invalid redirect_uri" / "invalid client":** the client ID or registered URLs in the Headless channel do not match `config.js`. Check that the callback URL is exactly `https://YOUR-SITE/login.html`, the JavaScript origin is `https://YOUR-SITE`, and the client is a public/web (not confidential) client.
- **Google button is missing on Shopify's sign-in page:** revisit step 1 — Google must be connected under **Settings → Customer accounts → Authentication → Manage**, and the Google Cloud app must be published.
- **"We couldn't load your orders right now":** usually `customer_read_customers` or `customer_read_orders` is disabled in the Headless channel's Customer Account API permissions, or the store's customer accounts are not active. The browser console shows the exact API error.
- **Orders from before are missing:** they were placed with a different email than the one used to sign in. Sign in with the checkout email or merge the customer profiles in Shopify Admin.
- **In-site sign-in works on desktop but shows the hosted page on localhost:** expected — the Customer Account API requires HTTPS callbacks, so local and `http` pages use the hosted account page.
