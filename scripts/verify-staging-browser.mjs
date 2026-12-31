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
  await page.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .hero h1", { timeout: 20000 });
  const language = await page.locator("html").getAttribute("lang");
  if (language !== "en") throw new Error("The Discover interface must declare English as its primary language.");
  const headline = (await page.locator("#app .hero h1").textContent()) || "";
  if (!headline.includes("Your product deserves")) throw new Error("Submission-first homepage headline is missing.");
  for (const phrase of ["Submit your product","Review your private draft","Approve, publish and share","No account required"]) {
    if (!(await page.locator("#app").innerText()).includes(phrase)) throw new Error("Homepage is missing: " + phrase);
  }
  if (await page.locator("#directory-search,.site-card,.category-grid,.category-card").count() !== 0) {
    throw new Error("The public homepage must not show a catalogue, category browser or search.");
  }
  if (await page.locator('a[href="/categories"],a[href^="/category/"]').count() !== 0) {
    throw new Error("Public category navigation must be removed.");
  }
  console.log("PASS submission-first English homepage");

  const categoriesApi = await page.request.get(base + "/api/v2/directory/categories");
  const sitesApi = await page.request.get(base + "/api/v2/directory/sites");
  if (categoriesApi.status() !== 410 || sitesApi.status() !== 410) {
    throw new Error("The public category and product catalogue APIs must be disabled.");
  }
  for (const path of ["/categories","/category/tools-software"]) {
    const response = await page.request.get(base + path);
    if (response.status() !== 410) throw new Error("Public category page is still active: " + path);
  }
  console.log("PASS catalogue and categories retired");

  await page.goto(base + "/submit", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#submission-form", { timeout: 15000 });
  for (const name of ["website_url","contact_email","confirmation"]) {
    if (await page.locator('#submission-form [name="' + name + '"]').count() !== 1) {
      throw new Error("The submission form is missing " + name + ".");
    }
  }
  for (const name of ["website_name","category","short_description","long_description","tags","pricing_model"]) {
    if (await page.locator('#submission-form [name="' + name + '"]').count() !== 0) {
      throw new Error("The public form must not ask the submitter to fill in editorial metadata: " + name);
    }
  }
  const formText = await page.locator("#submission-form").innerText();
  if (!formText.includes("Your email stays private") || !formText.includes("No account is required")) {
    throw new Error("Submission form privacy and account guidance is missing.");
  }
  console.log("PASS minimal owner submission form");

  for (const path of ["/about","/privacy","/terms","/admin"]) {
    await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("#app .page-intro h1", { timeout: 15000 });
    if (new URL(page.url()).pathname !== path) throw new Error("Direct route changed unexpectedly: " + path);
    if (await page.locator("html").getAttribute("lang") !== "en") throw new Error("Non-English interface detected on " + path);
  }
  if (await page.locator("#admin-google-signin").count() !== 1) throw new Error("Admin page must offer Google sign-in.");
  if (await page.locator("#admin-password").count() !== 0) throw new Error("Admin page must not request a password.");
  for (const selector of ["#admin-dashboard","#admin-stats",".admin-tabs","#admin-listings","#admin-refresh","#admin-candidate-form"]) {
    if (await page.locator(selector).count() !== 1) throw new Error("Admin dashboard is missing " + selector + ".");
  }
  console.log("PASS English editorial workspace");

  for (const path of ["/review/" + "a".repeat(64), "/manage/" + "b".repeat(64)]) {
    const response = await page.request.get(base + path);
    const html = await response.text();
    if (!response.ok || !html.includes("noindex,nofollow") ||
        response.headers()["cache-control"] !== "no-store" ||
        response.headers()["referrer-policy"] !== "no-referrer") {
      throw new Error("Private owner route is not protected: " + path);
    }
  }
  console.log("PASS private owner approval and edit links");

  const robotsResponse = await page.request.get(base + "/robots.txt");
  const robots = await robotsResponse.text();
  if (!robots.includes("Disallow: /review/") || !robots.includes("Disallow: /manage/")) {
    throw new Error("robots.txt must exclude private owner links.");
  }
  const sitemapResponse = await page.request.get(base + "/sitemap.xml");
  const sitemap = await sitemapResponse.text();
  if (!sitemap.includes(base + "/submit") || sitemap.includes("/website/") || sitemap.includes("/category/")) {
    throw new Error("Sitemap must include only public workflow pages.");
  }
  console.log("PASS robots and static sitemap");

  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (hasHorizontalOverflow) throw new Error("The mobile layout has horizontal overflow.");
  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  console.log("PASS mobile layout and no browser runtime errors");
} finally {
  await browser.close();
}
