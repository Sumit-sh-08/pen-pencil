const $ = (id) => document.getElementById(id),
  read = (k, f) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? f;
    } catch {
      return f;
    }
  },
  write = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  };
const seed = [
  [
    "Classic Hardcover Notebook",
    "Notebooks",
    299,
    "A smooth, ruled notebook with a cloth-textured cover, perfect for everyday notes.",
    "Bestseller",
  ],
  [
    "Pastel Gel Pen Set",
    "Pens",
    199,
    "A set of three smooth-writing gel pens in soft pastel colours.",
    "",
  ],
  [
    "Daily Spiral Notebook",
    "Notebooks",
    249,
    "A sunny spiral-bound notebook for plans, lists and sketches.",
    "",
  ],
  [
    "Pastel Sticky Notes",
    "Desk essentials",
    129,
    "Colourful removable notes to keep your ideas organised.",
    "",
  ],
  [
    "Canvas Pencil Pouch",
    "Desk essentials",
    349,
    "A soft canvas pouch for your desk and everyday carry.",
    "",
  ],
  [
    "Precision Fineliner Set",
    "Pens",
    299,
    "A collection of fine-tip pens for clean lines and lettering.",
    "",
  ],
];
const demo = seed.map((p, i) => ({
  id: "demo-" + i,
  title: p[0],
  category: p[1],
  description: p[3],
  badge: p[4],
  image: "product-" + (i + 1) + ".jpg",
  variants: [
    { id: "demo-" + i, title: "Default Title", price: p[2], currency: "INR", available: true },
  ],
}));
let cfg = window.paperStore.active,
  products = demo,
  category = "All products",
  cart = read("pp-cart", []),
  mode = "demo",
  query = "",
  toastTimer;
const fmt = (amount, currency = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(amount);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const img = (p, cls = "") =>
  p.image
    ? '<img class="' + cls + '" src="' + esc(p.image) + '" alt="' + esc(p.title) + '" loading="lazy">'
    : "";
function notice(message) {
  $("toast").textContent = message;
  $("toast").style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").style.display = "none"), 2400);
}
function choose(value) {
  category = value;
  render();
}
function render() {
  const categories = ["All products", ...new Set(products.map((p) => p.category))];
  if (!categories.includes(category)) category = "All products";
  $("filters").innerHTML = categories
    .map(
      (c) =>
        '<button class="filter ' +
        (c === category ? "active" : "") +
        '" data-filter="' +
        esc(c) +
        '" aria-pressed="' +
        (c === category) +
        '">' +
        esc(c) +
        "</button>",
    )
    .join("");
  let found = products.filter(
    (p) =>
      (category === "All products" || p.category === category) &&
      [p.title, p.category, p.description].join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  let sort = $("sort").value;
  if (sort === "low") found.sort((a, b) => a.variants[0].price - b.variants[0].price);
  if (sort === "high") found.sort((a, b) => b.variants[0].price - a.variants[0].price);
  if (sort === "name") found.sort((a, b) => a.title.localeCompare(b.title));
  $("count").textContent = found.length + " product" + (found.length !== 1 ? "s" : "");
  $("products").innerHTML = found.length
    ? found
        .map((p) => {
          let v = p.variants[0],
            available = p.variants.some((v) => v.available);
          return (
            '<article class="product"><button class="product-image" data-detail="' +
            esc(p.id) +
            '" aria-label="View ' +
            esc(p.title) +
            '">' +
            img(p) +
            (p.badge ? '<span class="badge">' + esc(p.badge) + "</span>" : "") +
            '</button><div class="product-meta"><button class="product-title" data-detail="' +
            esc(p.id) +
            '">' +
            esc(p.title) +
            '</button><span class="price">' +
            (p.variants.length > 1 ? "From " : "") +
            fmt(v.price, v.currency) +
            '</span></div><p class="category">' +
            esc(p.category) +
            '</p><button class="add" data-add="' +
            esc(p.id) +
            '" ' +
            (!available ? "disabled" : "") +
            ">" +
            (available ? (p.variants.length > 1 ? "Choose options" : "Add to bag +") : "Sold out") +
            "</button></article>"
          );
        })
        .join("")
    : '<p class="empty">No products found. Try another search or category.</p>';
  $("footerMode").textContent = mode === "live" ? "Shopify catalog connected" : "Demo storefront";
  $("storeMessage").textContent =
    mode === "demo" ? "Sample products only. Checkout is unavailable." : "";
  renderCart();
}
function product(id) {
  return products.find((p) => p.id === id);
}
function add(p, v) {
  if (!v?.available) return;
  const existing = cart.find((x) => x.id === v.id);
  if (existing) existing.qty++;
  else
    cart.push({
      id: v.id,
      productId: p.id,
      title: p.title,
      variant: v.title,
      price: v.price,
      currency: v.currency,
      image: p.image,
      qty: 1,
    });
  write("pp-cart", cart);
  renderCart();
  notice(p.title + " added to bag");
}
function renderCart() {
  const n = cart.reduce((s, x) => s + x.qty, 0);
  $("cartCount").textContent = n;
  $("bagCount").textContent = "(" + n + ")";
  $("total").textContent = fmt(
    cart.reduce((s, x) => s + x.qty * x.price, 0),
    cart[0]?.currency || "INR",
  );
  $("checkout").disabled = !n;
  document.querySelector(".bag-login").hidden = mode !== "live" || !n;
  $("cartItems").innerHTML = cart.length
    ? cart
        .map(
          (x, i) =>
            '<div class="cart-line">' +
            (x.image ? '<img src="' + esc(x.image) + '" alt="">' : "<div></div>") +
            "<div><h3>" +
            esc(x.title) +
            "</h3><p>" +
            esc(x.variant === "Default Title" ? "" : x.variant) +
            '</p><div class="qty"><button data-qty="' +
            i +
            '" data-delta="-1" aria-label="Decrease quantity">−</button><span>' +
            x.qty +
            '</span><button data-qty="' +
            i +
            '" data-delta="1" aria-label="Increase quantity">+</button></div><br><button class="remove" data-remove="' +
            i +
            '">Remove</button></div><strong>' +
            fmt(x.price * x.qty, x.currency) +
            "</strong></div>",
        )
        .join("")
    : '<div class="empty"><h3>Your bag is empty</h3><p>Find something you love in the collection.</p><button class="secondary" data-close>Continue shopping</button></div>';
}
function openCart() {
  $("cart").hidden = false;
  $("overlay").hidden = false;
  $("checkoutStatus").textContent = "";
  $("cart").querySelector("[data-close]").focus();
}
function closeCart() {
  $("cart").hidden = true;
  $("overlay").hidden = true;
  $("cartOpen").focus();
}
function details(p) {
  if (!p) return;
  $("detailContent").innerHTML =
    '<div class="detail-layout"><div class="detail-image">' +
    img(p) +
    '</div><div class="detail-copy"><p class="eyebrow">' +
    esc(p.category) +
    "</p><h2>" +
    esc(p.title) +
    "</h2><p>" +
    esc(p.description) +
    '</p><strong id="detailPrice">' +
    fmt(p.variants[0].price, p.variants[0].currency) +
    '</strong><div><label for="variantSelect">Option</label><select id="variantSelect">' +
    p.variants
      .map(
        (v, i) =>
          '<option value="' +
          i +
          '" ' +
          (!v.available ? "disabled" : "") +
          ">" +
          esc(v.title === "Default Title" ? "Standard" : v.title) +
          (v.available ? "" : " — Sold out") +
          "</option>",
      )
      .join("") +
    '</select></div><button class="primary full" id="detailAdd">Add to bag</button></div></div>';
  const select = $("variantSelect");
  select.value = String(
    Math.max(
      0,
      p.variants.findIndex((v) => v.available),
    ),
  );
  function update() {
    const v = p.variants[Number(select.value)];
    $("detailPrice").textContent = fmt(v.price, v.currency);
    $("detailAdd").disabled = !v.available;
    $("detailAdd").textContent = v.available ? "Add to bag" : "Sold out";
  }
  select.onchange = update;
  update();
  $("detailAdd").onclick = () => {
    add(p, p.variants[Number(select.value)]);
    $("detail").close();
    openCart();
  };
  $("detail").showModal();
}
function normalizeDomain(value) {
  return value
    .trim()
    .replace(/^https:\/\//, "")
    .replace(/\/$/, "")
    .toLowerCase();
}
async function graphql(config, query, variables = {}) {
  const domain = normalizeDomain(config.domain);
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain))
    throw Error("Enter your .myshopify.com store domain.");
  const response = await fetch(
    "https://" + domain + "/api/" + (config.apiVersion || "2026-10") + "/graphql.json",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": config.storefrontAccessToken,
      },
      body: JSON.stringify({ query, variables }),
    },
  );
  if (!response.ok)
    throw Error("Shopify returned HTTP " + response.status + ". Check the public token and domain.");
  const data = await response.json();
  if (data.errors?.length) throw Error(data.errors.map((e) => e.message).join("; "));
  return data.data;
}
async function connect(config) {
  let all = [],
    cursor = null;
  do {
    const data = await graphql(
      config,
      "query Products($after:String){products(first:50,after:$after){pageInfo{hasNextPage endCursor}nodes{id title description productType featuredImage{url} variants(first:100){nodes{id title availableForSale price{amount currencyCode}}}}}}",
      { after: cursor },
    );
    all.push(...data.products.nodes);
    cursor = data.products.pageInfo.hasNextPage ? data.products.pageInfo.endCursor : null;
  } while (cursor);
  const mapped = all
    .filter((p) => p.variants.nodes.length)
    .map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      category: p.productType || "Stationery",
      image: p.featuredImage?.url || "",
      variants: p.variants.nodes.map((v) => ({
        id: v.id,
        title: v.title,
        available: v.availableForSale,
        price: Number(v.price.amount),
        currency: v.price.currencyCode,
      })),
    }));
  products = mapped;
  mode = "live";
  cfg = config;
  cart = cart.filter((x) => mapped.some((p) => p.variants.some((v) => v.id === x.id && v.available)));
  for (const x of cart) {
    const p = mapped.find((p) => p.variants.some((v) => v.id === x.id));
    const v = p.variants.find((v) => v.id === x.id);
    Object.assign(x, {
      price: v.price,
      currency: v.currency,
      title: p.title,
      variant: v.title,
      image: p.image,
    });
  }
  write("pp-cart", cart);
  category = "All products";
  render();
  if (!mapped.length)
    $("storeMessage").textContent =
      "Your store is connected, but no products are available. Publish products to the Headless sales channel.";
}
$("checkout").onclick = async () => {
  if (mode !== "live") {
    $("checkoutStatus").textContent = "Checkout is unavailable for demo products.";
    return;
  }
  const b = $("checkout");
  b.disabled = true;
  b.textContent = "Opening checkout…";
  try {
    const r = await graphql(
      cfg,
      "mutation CartCreate($input:CartInput!){cartCreate(input:$input){cart{checkoutUrl} userErrors{message}}}",
      { input: { lines: cart.map((x) => ({ merchandiseId: x.id, quantity: x.qty })) } },
    );
    if (r.cartCreate.userErrors.length)
      throw Error(r.cartCreate.userErrors.map((e) => e.message).join("; "));
    if (!r.cartCreate.cart?.checkoutUrl) throw Error("No checkout URL received.");
    // Ask Shopify to check the buyer's existing account cookie at checkout.
    // Keep Shopify's cart key and other query parameters intact.
    const destination = new URL(r.cartCreate.cart.checkoutUrl);
    if (destination.protocol !== "https:") throw Error("Could not open a secure checkout.");
    destination.searchParams.set("sso", "silent");
    location.assign(destination.href);
  } catch (e) {
    $("checkoutStatus").textContent = e.message;
    b.disabled = false;
    b.textContent = "Checkout securely";
  }
};
$("sort").onchange = render;
$("searchOpen").onclick = () => {
  $("searchWrap").hidden = false;
  $("shop").scrollIntoView();
  $("search").focus();
};
$("search").oninput = (e) => {
  query = e.target.value;
  render();
};
$("cartOpen").onclick = openCart;
$("overlay").onclick = closeCart;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("cart").hidden) closeCart();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("button,a");
  if (!b) return;
  if (b.dataset.filter) choose(b.dataset.filter);
  if (b.dataset.nav) {
    choose(b.dataset.nav);
    $("shop").scrollIntoView();
  }
  if (b.dataset.detail) details(product(b.dataset.detail));
  if (b.dataset.add) {
    let p = product(b.dataset.add);
    if (p.variants.length > 1) details(p);
    else {
      add(p, p.variants[0]);
      openCart();
    }
  }
  if ("close" in b.dataset) closeCart();
  if (b.dataset.qty !== undefined) {
    const x = cart[Number(b.dataset.qty)];
    if (x) x.qty += Number(b.dataset.delta);
    cart = cart.filter((x) => x.qty > 0);
    write("pp-cart", cart);
    renderCart();
  }
  if (b.dataset.remove !== undefined) {
    cart.splice(Number(b.dataset.remove), 1);
    write("pp-cart", cart);
    renderCart();
  }
  if (b.classList.contains("dialog-close")) b.closest("dialog").close();
});
$("setupOpen").onclick = () => {
  $("domain").value = cfg.domain || "";
  $("token").value = cfg.storefrontAccessToken || "";
  $("setupStatus").textContent = "";
  $("setup").showModal();
};
$("setupForm").onsubmit = async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector("[type=submit]");
  btn.disabled = true;
  $("setupStatus").textContent = "Connecting to Shopify…";
  try {
    const next = {
      domain: normalizeDomain($("domain").value),
      storefrontAccessToken: $("token").value.trim(),
      apiVersion: window.SHOPIFY_CONFIG.apiVersion,
    };
    await connect(next);
    write("pp-config", next);
    $("setup").close();
    notice("Shopify connected");
  } catch (e) {
    $("setupStatus").textContent = e.message;
  } finally {
    btn.disabled = false;
  }
};
$("resetSetup").onclick = () => {
  cfg = { domain: "", storefrontAccessToken: "", apiVersion: window.SHOPIFY_CONFIG.apiVersion };
  write("pp-config", cfg);
  products = demo;
  cart = [];
  write("pp-cart", cart);
  mode = "demo";
  category = "All products";
  render();
  $("setup").close();
  notice("Demo mode enabled");
};
function restoreBag() {
  if (location.hash === "#bag") {
    history.replaceState(null, "", location.pathname + location.search);
    openCart();
  }
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    $("checkout").textContent = "Checkout securely";
    renderCart();
  }
});
if (cfg.domain && cfg.storefrontAccessToken) {
  $("storeMessage").textContent = "Loading Shopify catalog…";
  connect(cfg)
    .catch((e) => {
      products = demo;
      mode = "demo";
      cart = cart.filter((x) => x.id.startsWith("demo-"));
      render();
      $("storeMessage").textContent = window.paperStore.local
        ? "Could not connect Shopify: " + e.message + " Check Shopify setup."
        : "We couldn’t load the store. These are sample products only. Please try again later.";
    })
    .finally(restoreBag);
} else {
  cart = cart.filter((x) => x.id.startsWith("demo-"));
  render();
  restoreBag();
}
