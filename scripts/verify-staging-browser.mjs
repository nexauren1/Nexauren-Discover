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
  if (publishedSites < 8) {
    if (!title.includes("Good projects deserve") || await page.locator("#directory-search").count() !== 0) {
      throw new Error("An empty directory must show the curated launch page, not an empty catalogue.");
    }
    if (await page.locator(".category-grid .category-card").count() !== 0) {
      throw new Error("The pre-catalogue homepage must not show empty category cards.");
    }
  } else {
    await page.waitForSelector("#directory-search", { timeout: 10000 });
    if (!title.includes("Find something") || !title.includes("Meet something new")) {
      throw new Error("The populated Discover homepage headline is missing.");
    }
    await page.locator("#directory-search-input").fill("no matching directory result");
    await page.locator("#directory-search button").click();
    await page.waitForFunction(() => {
      const section = document.querySelector("#search-results");
      return section && !section.hidden && section.textContent.includes("No matches yet");
    }, { timeout: 15000 });
    console.log("PASS live search and empty-state handling");
  }
  if (await page.locator("input[type=file]").count()) {
    throw new Error("The directory must not request image or screenshot uploads.");
  }
  console.log("PASS curated homepage and no-upload policy");

  await page.goto(base + "/categories", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .category-grid-large .category-card", { timeout: 15000 });
  if (await page.locator("#app .category-grid-large .category-card").count() !== 8) {
    throw new Error("The directory should display the eight agreed categories.");
  }
  console.log("PASS categories page");

  await page.goto(base + "/category/tools-software", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#app .page-intro h1", { timeout: 15000 });
  if (!(await page.locator("#app .page-intro h1").textContent()).includes("Tools & Software")) {
    throw new Error("Direct category route did not render the requested category.");
  }
  console.log("PASS category detail route and refresh");

  await page.goto(base + "/submit", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("#submission-form", { timeout: 15000 });
  const requiredFields = ["website_url","website_name","category","description","contact_email"];
  for (const name of requiredFields) {
    if (await page.locator('#submission-form [name="' + name + '"]').count() !== 1) {
      throw new Error("Submission form is missing field " + name + ".");
    }
  }
  if (await page.locator("#submission-form .form-row").count() !== 5) {
    throw new Error("Submission form must keep the agreed five fields.");
  }
  if (await page.locator('#submission-form input[type="file"]').count()) {
    throw new Error("Submission form unexpectedly contains a file upload.");
  }
  if (await page.locator("#submission-form [name=confirmation]").count() !== 1) {
    throw new Error("Submission form is missing its accuracy and permission confirmation.");
  }
  console.log("PASS short five-field submission form");

  for (const path of ["/about","/privacy","/terms","/admin"]) {
    await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("#app .page-intro h1", { timeout: 15000 });
    if (new URL(page.url()).pathname !== path) throw new Error("Direct route changed unexpectedly: " + path);
  }
  console.log("PASS About, Privacy, Guidelines and Admin routes");
  if (await page.locator("#admin-google-signin").count() !== 1) {
    throw new Error("Admin page must offer Google sign-in.");
  }
  if (await page.locator("#admin-password").count() !== 0) {
    throw new Error("Admin page must not request a password.");
  }
  console.log("PASS Google-based admin sign-in UI");

  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (hasHorizontalOverflow) throw new Error("The mobile layout has horizontal overflow.");
  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  console.log("PASS mobile layout and no browser runtime errors");
} finally {
  await browser.close();
}
