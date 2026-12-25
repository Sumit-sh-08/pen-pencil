# Paper & Pencil — Stationery Store
A responsive HTML, CSS and JavaScript e-commerce storefront.

## Run locally on your Mac
1. Extract this ZIP and open the paper-and-pencil folder in VS Code.
2. Open Terminal > New Terminal in VS Code.
3. Run: python3 -m http.server 8000
4. Open http://localhost:8000 in your browser.
5. To stop the server, press Control+C.
Alternatively, use the VS Code Live Server extension and open index.html with Live Server. No npm installation is required.

## Shopify setup
1. Add the Headless sales channel in Shopify Admin, create a storefront, and obtain a PUBLIC Storefront API access token. Publish your products to that channel.
2. On the site, select Shopify setup in the footer and enter the store's .myshopify.com domain and public token to test locally.
3. For permanent storefront configuration, edit config.js and set domain and storefrontAccessToken. Only use the public Storefront token. Do not put Shopify Admin API, private Storefront, or Razorpay credentials into these frontend files.
4. In Shopify Admin > Settings > Payments, install and activate the supported Razorpay gateway if available for your store. Complete onboarding and configure shipping and taxes.
5. Test a product purchase using Shopify's checkout before launching. A Shopify plan supporting live checkout is required.

The site creates a Shopify cart and opens the Shopify checkout URL, where your configured payment methods are presented. Payments and orders are handled by Shopify. Demo checkout is intentionally disabled.

## Files
- index.html: website structure
- style.css: responsive design
- app.js: product catalog, search, filters, shopping bag, Shopify API integration
- config.js: Shopify public storefront configuration
- hero.jpg and product-1.jpg through product-6.jpg: demo images

All products, pricing, branding and imagery are illustrative. Real Shopify/Razorpay integration has not been tested using your account.
