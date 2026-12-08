import { chromium } from "playwright";

const base = process.env.DISCOVER_STAGING_URL || "https://test.nexaurenstory.com";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true
});
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

try {
  await page.goto(base, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .app-shell", { timeout: 30000 });
  await page.waitForSelector("#app .discover-card-open[data-slug]", { timeout: 30000 });
  await page.waitForSelector("#app .nd-bottom-nav", { timeout: 10000 });
  if (await page.locator('#app a[href^="/discovery/"]').count() < 1) {
    throw new Error("Homepage discovery cards do not expose crawlable links.");
  }

  const card = page.locator("#app .discover-card-open[data-slug]").first();
  await card.scrollIntoViewIfNeeded();
  const slug = await card.getAttribute("data-slug");
  if (!slug) throw new Error("The first discovery card has no public slug.");
  const feedScrollY = await page.evaluate(() => Math.round(window.scrollY));

  await card.click();
  await page.waitForURL(url => url.pathname.startsWith("/discovery/"), { timeout: 20000 });
  await page.waitForSelector("#app .detail-app-header", { timeout: 30000 });
  await page.waitForSelector("#app .nd-bottom-nav", { timeout: 10000 });
  const detailPath = new URL(page.url()).pathname;
  const detailTitle = (await page.locator(".detail-app-copy h1").textContent())?.trim() || "";
  if (!detailTitle) throw new Error("The discovery detail page has no visible title.");
  if (await page.locator("#app .seo-prerender").count()) {
    throw new Error("SEO pre-render was not replaced by the interactive detail page.");
  }
  console.log("PASS open discovery in SPA: " + detailPath);

  await page.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .detail-app-header", { timeout: 30000 });
  if (new URL(page.url()).pathname !== detailPath) throw new Error("Refreshing a discovery changed its URL.");
  const refreshedTitle = (await page.locator(".detail-app-copy h1").textContent())?.trim() || "";
  if (refreshedTitle !== detailTitle) throw new Error("Refresh did not restore the same discovery.");
  console.log("PASS refresh keeps the selected discovery");

  const back = page.locator('#app [data-action="back"]').first();
  await back.waitFor({ state: "visible", timeout: 10000 });
  await back.click();
  await page.waitForURL(url => url.pathname === "/", { timeout: 20000 });
  await page.waitForSelector("#app .nd-home .discover-card-open", { timeout: 30000 });
  await page.waitForFunction(expected => Math.abs(window.scrollY - expected) <= 36, feedScrollY, { timeout: 10000 });
  const restoredScrollY = await page.evaluate(() => Math.round(window.scrollY));
  if (Math.abs(restoredScrollY - feedScrollY) > 36) {
    throw new Error("Feed scroll restoration failed. Expected " + feedScrollY + ", got " + restoredScrollY + ".");
  }
  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  console.log("PASS back restores discoveries and the feed scroll position");

  await page.goto(base + "/categories", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .category-grid-premium", { timeout: 30000 });
  await page.waitForSelector("#app .nd-bottom-nav", { timeout: 10000 });
  if (new URL(page.url()).pathname !== "/categories") throw new Error("Direct categories route changed its URL.");
  console.log("PASS direct categories route and shared navigation");

  await page.goto(base + "/info", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .promo-panel, #app .page-title", { timeout: 30000 });
  await page.waitForSelector("#app .nd-bottom-nav", { timeout: 10000 });
  if (new URL(page.url()).pathname !== "/info") throw new Error("Direct information route changed its URL.");
  console.log("PASS direct information route and shared navigation");

  const mobileTabs = [
    { tab: "2", selector: "#app .create-page" },
    { tab: "3", selector: "#app .page-intro, #app .state-panel, #app .saved-list" },
    { tab: "4", selector: "#app .account-welcome, #app .account-shell" }
  ];
  for (const entry of mobileTabs) {
    await page.locator('#app .nd-bottom-nav [data-action="tab"][data-tab="'+entry.tab+'"]').click();
    await page.waitForSelector(entry.selector, { timeout: 15000 });
    await page.waitForSelector("#app .nd-bottom-nav", { timeout: 10000 });
  }
  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  console.log("PASS Create, Saved and Profile screens share mobile navigation");
} finally {
  await browser.close();
}
