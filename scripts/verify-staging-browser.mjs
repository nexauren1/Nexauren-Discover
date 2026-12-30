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
  const healthResponse = await page.request.get(base + "/api/v2/directory/health");
  const health = await healthResponse.json();
  const publishedSites = Number(health.published_sites || 0);
  const title = (await page.locator("#app .hero h1").textContent()) || "";
  const language = await page.locator("html").getAttribute("lang");
  if (language !== "en") throw new Error("The public directory must declare English as its primary language.");
  if (publishedSites < 1) {
    if (!title.includes("Useful projects deserve") || await page.locator("#directory-search").count() !== 0) {
      throw new Error("An empty directory must show the English curated launch page, not an empty catalogue.");
    }
    if (await page.locator(".category-grid .category-card").count() !== 0) {
      throw new Error("The pre-catalogue homepage must not show empty category cards.");
    }
  } else {
    await page.waitForSelector("#directory-search", { timeout: 10000 });
    if (!title.includes("Find something") || !title.includes("Meet something new")) {
      throw new Error("The populated English Discover homepage headline is missing.");
    }
    await page.locator("#directory-search-input").fill("zz-no-matching-products-zz");
    await page.locator("#directory-search button").click();
    await page.waitForFunction(() => {
      const section = document.querySelector("#search-results");
      return section && !section.hidden && section.textContent.includes("No results found");
    }, { timeout: 15000 });
    console.log("PASS live search and empty-state handling");
  }
  if (await page.locator("input[type=file]").count()) {
    throw new Error("The directory must not request image or screenshot uploads.");
  }
  console.log("PASS English homepage and no-upload policy");

  await page.goto(base + "/categories", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .category-grid-large .category-card", { timeout: 15000 });
  if (await page.locator("#app .category-grid-large .category-card").count() !== 8) {
    throw new Error("The directory should display the eight agreed categories.");
  }
  if (!(await page.locator("#app .page-intro h1").textContent()).includes("categories")) {
    throw new Error("The categories page heading is not in English.");
  }
  console.log("PASS English categories page");

  await page.goto(base + "/category/tools-software", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .page-intro h1", { timeout: 15000 });
  if (!(await page.locator("#app .page-intro h1").textContent()).includes("Tools & Software")) {
    throw new Error("Direct category route did not render the English category name.");
  }
  console.log("PASS category detail route and refresh");

  await page.goto(base + "/submit", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#submission-form", { timeout: 15000 });
  for (const name of ["website_url","website_name","category","tagline","short_description","long_description","tags","pricing_model","platforms","github_url","documentation_url","social_url","contact_email"]) {
    if (await page.locator('#submission-form [name="' + name + '"]').count() !== 1) {
      throw new Error("The English submission form is missing field " + name + ".");
    }
  }
  const submitText = await page.locator("#submission-form").innerText();
  if (!submitText.includes("Product details") || !submitText.includes("Owner contact") || !submitText.includes("English")) {
    throw new Error("The submission form must explain the English-only product review process.");
  }
  if (await page.locator('#submission-form input[type="file"]').count()) {
    throw new Error("The submission form unexpectedly contains a file upload.");
  }
  if (await page.locator("#submission-form [name=confirmation]").count() !== 1) {
    throw new Error("The submission form is missing its owner authorization and English-language confirmation.");
  }
  console.log("PASS English product submission form");

  for (const path of ["/about","/privacy","/terms","/owners","/news","/admin"]) {
    await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("#app .page-intro h1", { timeout: 15000 });
    if (new URL(page.url()).pathname !== path) throw new Error("Direct route changed unexpectedly: " + path);
  }
  if (await page.locator("#owner-seo-form").count() !== 1 || await page.locator("#owner-seo-site").count() !== 1 || await page.locator("#owner-seo-title").count() !== 1 || await page.locator("#owner-og-description").count() !== 1) throw new Error("Owner Studio is missing its SEO Manager controls.");
  if (await page.locator("#owner-listing-edit-form").count() !== 1 || await page.locator("#owner-edit-site").count() !== 1 || await page.locator("#owner-edit-short").count() !== 1) throw new Error("Owner Studio is missing its review-first Listing Editor.");
  if (await page.locator("#owner-promotion-history").count() !== 1) throw new Error("Owner Studio is missing promotion and editorial delivery history.");
  if (await page.locator(".budget-console").count() !== 1 || await page.locator("#owner-budget").count() !== 1 || await page.locator("#owner-budget-value").count() !== 1) throw new Error("Owner Studio is missing the geometric budget instrument.");
  if (!(await page.locator(".budget-readout").isVisible()) || !(await page.locator(".budget-milestones").isVisible())) throw new Error("Owner Studio budget instrument is not visible.");

  if (!(await page.locator("#owner-seo-form").getAttribute("class")).includes("owner-seo-form")) throw new Error("Owner SEO form styling hook is missing.");
  if (await page.locator("#admin-listing-edits").count() !== 1 || await page.locator("#admin-edits-refresh").count() !== 1) throw new Error("Admin workspace is missing its owner edit review panel.");
  if (await page.locator("#admin-editorial-form").count() !== 1 || await page.locator("#admin-editorial-slot").count() !== 1 || await page.locator("#admin-editorial-list").count() !== 1) throw new Error("Admin workspace is missing its editorial CMS.");
  if (await page.locator("link[href*='discover-geometry.css']").count() !== 1) throw new Error("Geometric Discover stylesheet is missing.");

  if (await page.locator(".main-nav a[data-nav='news']").count() !== 1) throw new Error("Public navigation is missing Nexauren News.");
  if (await page.locator("#admin-google-signin").count() !== 1) throw new Error("Admin page must offer Google sign-in.");
  if (await page.locator("#admin-password").count() !== 0) throw new Error("Admin page must not request a password.");
  for (const selector of ["#admin-dashboard","#admin-stats",".admin-tabs","#admin-listings","#admin-refresh","#admin-candidate-form"]) {
    if (await page.locator(selector).count() !== 1) throw new Error("Admin dashboard is missing " + selector + ".");
  }
  if (await page.locator(".admin-tabs [data-status]").count() !== 4) throw new Error("Admin dashboard must provide four editorial status tabs.");
  if (await page.locator(".admin-editor-form").count() !== 0 || await page.locator('input[name="tagline"]').count() !== 0) {
    throw new Error("The admin dashboard must be read-only and must not contain editable listing fields.");
  }
  console.log("PASS read-only editorial admin dashboard");

  const privateToken = "a".repeat(64);
  const privateResponse = await page.request.get(base + "/review/" + privateToken);
  const privateHtml = await privateResponse.text();
  if (!privateResponse.ok || !privateHtml.includes("Private listing review") || !privateHtml.includes('name="robots" content="noindex,nofollow"')) {
    throw new Error("The private owner review route must render a noindex page for an invalid link.");
  }
  if (privateResponse.headers()["cache-control"] !== "no-store") {
    throw new Error("The private owner review page must never be cached.");
  }
  console.log("PASS private owner review route and no-store cache policy");

  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (hasHorizontalOverflow) throw new Error("The mobile layout has horizontal overflow.");
  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  console.log("PASS mobile layout and no browser runtime errors");
} finally {
  await browser.close();
}
