// Production configuration: public credentials only.
// Publish products to your Headless sales channel and set these two values.
// When moving to a different store, update both domains and the account URL.
// Find the URL in Shopify Admin > Settings > Customer accounts.
window.SHOPIFY_CONFIG = {
  customerAccounts: {
    domain: "2nurs0-qe.myshopify.com",
    url: "https://shopify.com/84968308987/account",
  },
  // Optional in-site account page (shows previous purchases on login.html).
  // Shopify Admin > Sales channels > Headless > Manage API access > Customer Account API > Manage.
  // Use a public client (PKCE, no secret). Add this site's callback URL and JavaScript origin there.
  // Leave clientId empty to keep sending shoppers to the hosted Shopify account page above.
  customerAccountApi: {
    clientId: "",
    // Optional overrides. By default the callback is this site's login.html URL and
    // sign-out returns to Shopify's account page.
    // redirectUri: "https://your-store.example/login.html",
    // logoutUri: "https://your-store.example/login.html?loggedout=1",
  },
  domain: "2nurs0-qe.myshopify.com",
  storefrontAccessToken: "b52530531884e0f7b709191b04e9811c",
  apiVersion: "2026-10",
};
