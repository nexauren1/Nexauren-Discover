import { chromium } from "playwright";

const base = process.env.DISCOVER_V2_TEST_URL || "https://test.nexaurenstory.com";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true
});
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

async function json(path, expected = 200) {
  const response = await page.request.get(base + path);
  if (response.status() !== expected) {
    throw new Error(path + " expected HTTP " + expected + ", got " + response.status());
  }
  return response.json();
}
async function visit(path) {
  const response = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
  if (!response || !response.ok()) throw new Error(path + " did not load successfully.");
  await page.waitForFunction(() => { const root = document.querySelector("#app"); return !!root && root.children.length > 0 && !root.querySelector(".boot-screen"); }, null, { timeout: 20000 });
  return response;
}

try {
  const health = await json("/__health");
  if (health.environment !== "test" || health.services?.database !== "connected" ||
      health.services?.schema !== "v2_ready" ||
      health.services?.authentication !== "client_configured" ||
      health.services?.paypalCheckout !== "disabled_until_sandbox_and_webhook_verification") {
    throw new Error("Staging health or safety flags are not correct: " + JSON.stringify(health.services));
  }
  console.log("PASS isolated Worker health, D1 schema and payment safety");

  const firebase = await json("/api/firebase-config");
  if (!firebase.configured || firebase.projectId !== "studio-5739835328-3b0c7" ||
      !firebase.apiKey || !firebase.appId || !firebase.authDomain) {
    throw new Error("Firebase web client configuration is incomplete.");
  }
  const categories = await json("/api/categories");
  if (!Array.isArray(categories.categories) || categories.categories.length < 1) {
    throw new Error("Live D1 categories are unavailable.");
  }
  const catalog = await json("/api/catalog?limit=12");
  if (!Array.isArray(catalog.featured) || !Array.isArray(catalog.organic)) {
    throw new Error("Catalog API must return separate Featured and organic collections.");
  }
  const ownerPrivate = await page.request.get(base + "/api/owner/competitors");
  if (ownerPrivate.status() !== 401) throw new Error("Owner competitor API is not protected by authentication.");
  const payment = await page.request.post(base + "/api/payments/create-order", {
    headers: { "content-type": "application/json", origin: base },
    data: {}
  });
  if (payment.status() !== 503) throw new Error("Payment checkout must remain disabled in staging.");
  console.log("PASS Firebase config, live categories/catalog, owner API protection and disabled checkout");

  await visit("/");
  if (await page.locator("html").getAttribute("lang") !== "en") {
    throw new Error("Discover must declare English as its primary language.");
  }
  await page.waitForSelector(".hero h1", { timeout: 15000 });
  if (!(await page.locator(".hero h1").innerText()).includes("Discover")) {
    throw new Error("Discover homepage hero is missing.");
  }
  for (const selector of [".hero-search", ".home-filter-panel", "[data-catalog-featured]", "[data-catalog-organic]"]) {
    if (await page.locator(selector).count() !== 1) throw new Error("Homepage is missing " + selector);
  }
  const featuredPosition = await page.locator("[data-catalog-featured]").evaluate(el => el.getBoundingClientRect().top);
  const organicPosition = await page.locator("[data-catalog-organic]").evaluate(el => el.getBoundingClientRect().top);
  if (featuredPosition >= organicPosition) throw new Error("Featured rail must appear before organic results.");
  const grid = page.locator("[data-catalog-organic]");
  const columns = await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  if (columns !== 2) throw new Error("Mobile organic listing grid must be two columns; found " + columns + ".");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (overflow) throw new Error("Homepage has horizontal overflow at 390px.");
  const menuButton = page.locator("[data-menu-toggle]");
  await menuButton.click();
  if (await page.locator("[data-mobile-menu]").isHidden()) throw new Error("Mobile menu did not open.");
  if (await menuButton.getAttribute("aria-expanded") !== "true") throw new Error("Mobile menu expanded state is incorrect.");
  await page.locator(".mobile-menu-close").click();
  if (!(await page.locator("[data-mobile-menu]").isHidden())) throw new Error("Mobile menu did not close.");
  await page.screenshot({ path: "discover-v2-test-mobile-home.png", fullPage: true });
  console.log("PASS mobile homepage, two-column grid, Featured-first hierarchy, menu and no overflow");

  const routes = [
    "/explore/", "/collections/", "/saved/", "/pricing/", "/about/", "/help/",
    "/privacy/", "/terms/", "/login/", "/register/", "/forgot-password/",
    "/studio/", "/studio/listings/", "/studio/competitors/",
    "/studio/campaigns/", "/studio/analytics/", "/studio/billing/", "/studio/settings/",
    "/category/tools-software/", "/item/sample-item/"
  ];
  for (const route of routes) {
    await visit(route);
  }
  console.log("PASS direct navigation across " + routes.length + " public, account and Owner Studio routes");

  await visit("/login/");
  await page.waitForFunction(() => {
    const status = document.querySelector("[data-auth-status]");
    return !!status && status.textContent.includes("Firebase is connected.");
  }, null, { timeout: 20000 });
  if (await page.locator("[data-google-signin]").count() !== 1 ||
      await page.locator("[data-google-signin]").isDisabled()) {
    throw new Error("Firebase client initialized, but Google sign-in is not available.");
  }
  if (await page.locator("#email").isDisabled() || await page.locator("#password").isDisabled()) {
    throw new Error("Email sign-in controls should be enabled after Firebase initializes.");
  }
  await visit("/studio/competitors/");
  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  const robots = await (await page.request.get(base + "/robots.txt")).text();
  if (!/noindex|Disallow:\s*\//i.test(robots)) throw new Error("Staging robots.txt must prevent indexing.");
  const favicon = await page.request.get(base + "/favicon.svg");
  if (!favicon.ok() || !(favicon.headers()["content-type"] || "").includes("image/svg+xml")) {
    throw new Error("SVG favicon is missing or has the wrong MIME type.");
  }
  console.log("PASS authentication entry, competitor route, noindex and favicon");

} finally {
  await browser.close();
}
