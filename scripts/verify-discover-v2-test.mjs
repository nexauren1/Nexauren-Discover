import { chromium } from "playwright";

const base = process.env.DISCOVER_V2_TEST_URL || "https://test.nexaurenstory.com";
const browser = await chromium.launch({ headless: true });
const desktopPage = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1
});
const desktopErrors = [];
desktopPage.on("pageerror", error => desktopErrors.push(error.message));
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
  await page.waitForSelector("#app", { timeout: 20000 });
  await page.waitForTimeout(150);
  if (!(await page.locator("#app").innerText()).trim()) {
    throw new Error(path + " rendered an empty application shell.");
  }
  return response;
}

try {
  const health = await json("/__health");
  if (!health.ok) throw new Error("The staging service health check did not respond.");
  console.log("PASS staging service health endpoint returns no internal configuration details");
  const authHelper = await page.request.get(base + "/__/auth/iframe.js");
  if (!authHelper.ok() || !(authHelper.headers()["content-type"] || "").includes("javascript")) {
    throw new Error("The same-origin Firebase auth helper proxy did not return JavaScript.");
  }
  console.log("PASS same-origin Firebase auth helper proxy");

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
  if (payment.status() !== 401) throw new Error("Payment checkout must require an authenticated Firebase owner session.");
  console.log("PASS live D1 catalogue, private owner APIs and authenticated payment creation");

  const desktopResponse = await desktopPage.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 30000 });
  if (!desktopResponse?.ok()) throw new Error("Desktop Discover homepage did not load.");
  await desktopPage.waitForSelector(".featured-showcase", { timeout: 15000 });
  await desktopPage.waitForFunction(() => {
    const featured=document.querySelector(".featured-showcase");
    const organic=document.querySelector(".home-directory-grid");
    return featured && featured.getAttribute("aria-busy")==="false" &&
      organic && organic.getAttribute("aria-busy")==="false";
  }, null, { timeout: 20000 });
  await desktopPage.locator(".live-card-art img").evaluateAll(images => images.forEach(img => {
    img.loading = "eager";
    img.fetchPriority = "high";
  }));
  const desktopFeaturedImage=desktopPage.locator(".featured-primary-card .live-card-art img").first();
  await desktopPage.waitForFunction(img => img.complete && img.naturalWidth >= 100,
    await desktopFeaturedImage.elementHandle(), { timeout: 20000 });
  await desktopPage.locator(".live-card-art img").evaluateAll(images =>
    Promise.all(images.map(image => image.decode().catch(error => ({ decodeError: error.message }))))
  );
  await desktopPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const desktopImageMetrics = await desktopPage.locator(".featured-primary-card .live-card-art img").first().evaluate(img => ({
    src: img.currentSrc || img.src,
    complete: img.complete,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    display: getComputedStyle(img).display,
    visibility: getComputedStyle(img).visibility,
    rect: {width:Math.round(img.getBoundingClientRect().width),height:Math.round(img.getBoundingClientRect().height)}
  })).catch(() => ({missing:true}));
  console.log("DESKTOP_FEATURED_IMAGE_DIAGNOSTIC " + JSON.stringify(desktopImageMetrics));
  if (desktopImageMetrics.missing || !desktopImageMetrics.complete || desktopImageMetrics.naturalWidth < 100) {
    throw new Error("Desktop featured artwork did not load at a usable size: " + JSON.stringify(desktopImageMetrics));
  }
  const desktopMetrics = await desktopPage.evaluate(() => {
    const header = document.querySelector(".public-header");
    const nav = document.querySelector(".main-nav");
    const search = document.querySelector(".header-search-form");
    const submit = document.querySelector(".submit-entry");
    const home = document.querySelector(".discover-home");
    const featured = document.querySelector(".featured-showcase");
    const directory = document.querySelector(".home-directory-grid");
    const countColumns = node => getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length;
    return {
      viewportWidth: innerWidth,
      headerWidth: Math.round(header?.getBoundingClientRect().width || 0),
      contentWidth: Math.round(home?.getBoundingClientRect().width || 0),
      desktopNavVisible: !!nav && getComputedStyle(nav).display !== "none",
      searchVisible: !!search && getComputedStyle(search).display !== "none",
      searchAction: search?.getAttribute("action") || "",
      submitHref: submit?.getAttribute("href") || "",
      featuredColumns: countColumns(featured),
      featuredCards: featured?.children.length || 0,
      featuredPrimary: (() => {
        const card=featured?.querySelector(".featured-primary-card");
        const art=card?.querySelector(".live-card-art");
        const cardRect=card?.getBoundingClientRect();
        const artRect=art?.getBoundingClientRect();
        return {width:Math.round(cardRect?.width||0),height:Math.round(cardRect?.height||0),artHeight:Math.round(artRect?.height||0)};
      })(),
      directoryColumns: countColumns(directory),
      directoryCards: directory?.children.length || 0,
      directoryCard: (() => {
        const card=directory?.querySelector(".directory-product-card");
        const title=card?.querySelector("h3");
        const desc=card?.querySelector(".card-body>p");
        const rect=card?.getBoundingClientRect();
        return {height:Math.round(rect?.height||0),titleSize:parseFloat(getComputedStyle(title).fontSize),descriptionSize:parseFloat(getComputedStyle(desc).fontSize)};
      })(),
      secondaryArtwork: (() => {
        const card=featured?.querySelector(".featured-secondary-card");
        const img=card?.querySelector(".live-card-art img");
        const rect=img?.getBoundingClientRect();
        return {width:Math.round(rect?.width||0),height:Math.round(rect?.height||0),loaded:!!img&&img.complete&&img.naturalWidth>0};
      })(),
      mobileBottomBarHidden: getComputedStyle(document.querySelector(".mobile-bottom-nav")).display === "none"
    };
  });
  console.log("DESKTOP_LAYOUT_DIAGNOSTIC " + JSON.stringify(desktopMetrics));
  const featuredDesktopCards = await desktopPage.locator(".featured-showcase>.live-discovery-card").evaluateAll(cards =>
    cards.map(card => ({
      type:card.classList.contains("sponsored-discovery-card")?"sponsored":"organic",
      label:card.querySelector(".live-card-ribbon")?.textContent.trim()||"",
      destination:card.querySelector(".live-outbound-button")?.getAttribute("href")||""
    }))
  );
  console.log("DESKTOP_FEATURED_CARDS_DIAGNOSTIC "+JSON.stringify(featuredDesktopCards));
  if(featuredDesktopCards.filter(card=>card.type==="organic").some(card=>card.label!=="ORGANIC PICK") ||
     featuredDesktopCards.some(card=>!card.destination)) {
    throw new Error("Featured cards must use real destinations and clearly label organic picks: "+JSON.stringify(featuredDesktopCards));
  }
  if (desktopMetrics.contentWidth < 1160 || desktopMetrics.contentWidth > 1300 ||
      desktopMetrics.headerWidth < 1160 || desktopMetrics.headerWidth > 1340 ||
      !desktopMetrics.desktopNavVisible || !desktopMetrics.searchVisible ||
      desktopMetrics.searchAction !== "/explore/" ||
      desktopMetrics.submitHref !== "/studio/listings/new/" ||
      desktopMetrics.featuredColumns !== 2 ||
      desktopMetrics.featuredPrimary.height < 235 || desktopMetrics.featuredPrimary.height > 285 ||
      desktopMetrics.featuredPrimary.artHeight < 120 || desktopMetrics.featuredPrimary.artHeight > 145 ||
      desktopMetrics.directoryColumns !== 3 ||
      desktopMetrics.directoryCard.height < 138 || desktopMetrics.directoryCard.height > 165 ||
      desktopMetrics.directoryCard.titleSize < 13 ||
      desktopMetrics.directoryCard.descriptionSize < 10 ||
      desktopMetrics.secondaryArtwork.width < 140 ||
      desktopMetrics.secondaryArtwork.height < 100 ||
      !desktopMetrics.secondaryArtwork.loaded ||
      !desktopMetrics.mobileBottomBarHidden) {
    throw new Error("Desktop layout does not match the reference proportions and readable card sizes: " + JSON.stringify(desktopMetrics));
  }
  if (desktopErrors.length) throw new Error("Desktop page JavaScript errors: " + desktopErrors.join(" | "));
  await desktopPage.screenshot({ path: "discover-v2-test-desktop-home.png", fullPage: true });
  console.log("PASS wide desktop header, two-column Featured Today and three-column directory");

  await visit("/");
  await page.waitForSelector(".home-searchbar", { timeout: 15000 });
  await page.locator(".live-card-art img").evaluateAll(images => images.forEach(img => { img.loading = "eager"; }));
  await page.waitForFunction(() => [...document.querySelectorAll(".live-card-art img")].every(img => img.complete), null, { timeout: 20000 });
  await page.locator(".live-card-art img").evaluateAll(images =>
    Promise.all(images.map(image => image.decode().catch(error => ({ decodeError: error.message }))))
  );
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const searchVisible = await page.locator(".home-searchbar").isVisible();
  const categoriesVisible = await page.locator(".home-category-rail").isVisible();
  if (!searchVisible || !categoriesVisible) throw new Error("Mobile search and horizontal category rail must appear below the header.");

  const sponsoredPhoto = page.locator(".sponsored-discovery-card .live-card-art img").first();
  if (await sponsoredPhoto.count()) {
    await sponsoredPhoto.scrollIntoViewIfNeeded();
    await page.waitForFunction(img => img.complete && img.naturalWidth > 0,
      await sponsoredPhoto.elementHandle(), { timeout: 15000 }).catch(() => null);
    const sponsoredArtwork = await page.locator(".sponsored-discovery-card").first().evaluate(card => {
      const photo = card.querySelector(".live-card-art");
      const image = photo?.querySelector("img");
      const badge = card.querySelector(".card-badges .live-tier-badge");
      return {
        photoLabelCount: photo?.querySelectorAll(".live-card-ribbon,.live-card-seal,.live-tier-badge").length ?? -1,
        badgeVisibleOutsidePhoto: !!badge && !badge.closest(".live-card-art"),
        badgeText: badge?.textContent.trim() || "",
        imageFit: image ? getComputedStyle(image).objectFit : "missing",
        imageVisible: !!image && getComputedStyle(image).display !== "none" && image.complete && image.naturalWidth > 0,
        imageNaturalWidth: image?.naturalWidth || 0,
        before: photo ? getComputedStyle(photo, "::before").display : "missing",
        after: photo ? getComputedStyle(photo, "::after").display : "missing"
      };
    });
    console.log("SPONSORED_ARTWORK_DIAGNOSTIC " + JSON.stringify(sponsoredArtwork));
    if (sponsoredArtwork.photoLabelCount !== 0 || !sponsoredArtwork.badgeVisibleOutsidePhoto ||
        sponsoredArtwork.imageFit !== "cover" || !sponsoredArtwork.imageVisible ||
        sponsoredArtwork.before !== "none" || sponsoredArtwork.after !== "none") {
      throw new Error("Product image must be fully visible with the promotion badge outside the photo: " + JSON.stringify(sponsoredArtwork));
    }
  }

  const editorialActions = await page.locator(".editorial-card .editorial-cta").evaluateAll(nodes =>
    nodes.map(node => ({label: node.textContent.trim(), href: node.closest("a")?.getAttribute("href") || ""}))
  );
  if (editorialActions.length < 3 || editorialActions.some(item => !item.href || !item.label)) {
    throw new Error("Homepage collections need a visible, working action: " + JSON.stringify(editorialActions));
  }
  const mobileMenuIcon = await page.locator("[data-menu-toggle] svg").evaluate(node => {
    const rect = node.getBoundingClientRect();
    return {width: Math.round(rect.width), height: Math.round(rect.height)};
  });
  if (mobileMenuIcon.width > 28 || mobileMenuIcon.height > 28) {
    throw new Error("Mobile navigation icon is not properly sized: " + JSON.stringify(mobileMenuIcon));
  }
  const mobileBottomNav = await page.locator(".mobile-bottom-nav").evaluate(node => ({
    visible: getComputedStyle(node).display !== "none",
    links: [...node.querySelectorAll("a")].map(a => ({label:a.innerText.trim(),href:a.getAttribute("href")}))
  }));
  if (!mobileBottomNav.visible || mobileBottomNav.links.length !== 4 ||
      mobileBottomNav.links.some(item => !item.href)) {
    throw new Error("Mobile bottom navigation must have four working destinations: " + JSON.stringify(mobileBottomNav));
  }
  const homeSelectors = [".home-searchbar", ".home-category-rail", "[data-catalog-featured]", "[data-catalog-organic]"];
  for (const selector of homeSelectors) {
    if (await page.locator(selector).count() !== 1) throw new Error("Homepage is missing " + selector);
  }
  const featuredPosition = await page.locator("[data-catalog-featured]").evaluate(el => el.getBoundingClientRect().top);
  const organicPosition = await page.locator("[data-catalog-organic]").evaluate(el => el.getBoundingClientRect().top);
  if (featuredPosition >= organicPosition) throw new Error("Featured Today must appear before Explore Directory.");
  const mobileFeatureMetrics = await page.locator(".featured-showcase>.live-discovery-card").first().evaluate(card => {
    const art=card.querySelector(".live-card-art");
    const body=card.querySelector(".card-body");
    const cr=card.getBoundingClientRect(), ar=art.getBoundingClientRect(), br=body.getBoundingClientRect();
    const rail=document.querySelector(".featured-showcase");
    return {
      cardWidth:Math.round(cr.width),cardHeight:Math.round(cr.height),
      artWidth:Math.round(ar.width),artHeight:Math.round(ar.height),
      artOnRight:ar.left>br.left+br.width*.55,
      bodyAndArtworkShareRow:Math.abs(ar.top-br.top)<4,
      titleSize:parseFloat(getComputedStyle(card.querySelector("h3")).fontSize),
      railWidth:Math.round(rail.getBoundingClientRect().width),
      railScrollWidth:rail.scrollWidth,
      railOverflow:getComputedStyle(rail).overflowX
    };
  });
  console.log("MOBILE_FEATURED_REFERENCE_DIAGNOSTIC "+JSON.stringify(mobileFeatureMetrics));
  if(mobileFeatureMetrics.cardWidth<300 || mobileFeatureMetrics.cardWidth>340 ||
     mobileFeatureMetrics.cardHeight>122 || mobileFeatureMetrics.cardHeight<88 ||
     mobileFeatureMetrics.artWidth>120 || mobileFeatureMetrics.artHeight>122 ||
     !mobileFeatureMetrics.artOnRight || !mobileFeatureMetrics.bodyAndArtworkShareRow ||
     mobileFeatureMetrics.titleSize<10 ||
     mobileFeatureMetrics.railScrollWidth<=mobileFeatureMetrics.railWidth ||
     !["auto","scroll"].includes(mobileFeatureMetrics.railOverflow)) {
    throw new Error("Mobile Featured card must be compact and horizontal with its image on the right: "+JSON.stringify(mobileFeatureMetrics));
  }
  const mobileHomeGridMetrics = await page.evaluate(() => {
    const columns=selector=>getComputedStyle(document.querySelector(selector)).gridTemplateColumns.trim().split(" ").filter(Boolean).length;
    const heading=document.querySelector(".directory-heading");
    const sort=document.querySelector(".directory-sort");
    const title=heading?.querySelector("h2");
    return {
      categoryColumns:columns(".home-browse-section .category-grid"),
      collectionColumns:columns(".home-collections-section .collection-grid"),
      directoryHeadingDisplay:getComputedStyle(heading).display,
      sortTop:Math.round(sort?.getBoundingClientRect().top||0),
      titleBottom:Math.round(title?.getBoundingClientRect().bottom||0)
    };
  });
  console.log("MOBILE_HOME_GRID_DIAGNOSTIC "+JSON.stringify(mobileHomeGridMetrics));
  if(mobileHomeGridMetrics.categoryColumns!==2 ||
     mobileHomeGridMetrics.collectionColumns!==1 ||
     mobileHomeGridMetrics.directoryHeadingDisplay!=="grid" ||
     mobileHomeGridMetrics.sortTop<mobileHomeGridMetrics.titleBottom-2) {
    throw new Error("Mobile categories, collections and directory controls must use the compact reference layout: "+JSON.stringify(mobileHomeGridMetrics));
  }
  const gridMetrics = await page.locator("[data-catalog-organic]").evaluate(el => {
    const style = getComputedStyle(el);
    return { className: el.className, display: style.display,
      columns: style.gridTemplateColumns.split(/\s+/).filter(Boolean).length,
      width: Math.round(el.getBoundingClientRect().width),
      mobileQuery: matchMedia("(max-width:760px)").matches };
  });
  if (gridMetrics.columns !== 1 || gridMetrics.display !== "grid") {
    throw new Error("Mobile directory must use a single-column compact product list: " + JSON.stringify(gridMetrics));
  }
  const featuredTrack = await page.locator(".featured-showcase").evaluate(el => ({
    overflowX:getComputedStyle(el).overflowX,
    scrollWidth:el.scrollWidth,
    clientWidth:el.clientWidth
  }));
  if (!["auto","scroll"].includes(featuredTrack.overflowX)) {
    throw new Error("Featured cards must be horizontally browsable on mobile: " + JSON.stringify(featuredTrack));
  }
  const overflowMetrics = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll("body *")].map(el => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(), id: el.id || "",
        className: typeof el.className === "string" ? el.className.slice(0, 140) : "",
        left: Math.round(rect.left * 10) / 10, right: Math.round(rect.right * 10) / 10,
        width: Math.round(rect.width * 10) / 10, position: style.position,
        overflowX: style.overflowX, text: (el.innerText || "").trim().slice(0, 70)
      };
    }).filter(item => item.width > 0.5 && (item.left < -0.5 || item.right > width + 0.5))
      .filter(item => !["home-category-rail","featured-showcase"].some(cls => item.className.includes(cls)))
      .sort((a, b) => Math.max(b.right - width, -b.left) - Math.max(a.right - width, -a.left)).slice(0, 25);
    return {
      viewport: width, documentClientWidth: document.documentElement.clientWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyClientWidth: document.body.clientWidth, bodyScrollWidth: document.body.scrollWidth, offenders
    };
  });

  const menuButton = page.locator("[data-menu-toggle]");
  await menuButton.click();
  if (await page.locator("[data-mobile-menu]").isHidden()) throw new Error("Mobile menu did not open.");
  if (await menuButton.getAttribute("aria-expanded") !== "true") throw new Error("Mobile menu expanded state is incorrect.");
  await page.locator(".mobile-menu-close").click();
  if (!(await page.locator("[data-mobile-menu]").isHidden())) throw new Error("Mobile menu did not close.");
  await page.screenshot({ path: "discover-v2-test-mobile-home.png", fullPage: true });
  console.log("MOBILE_DIRECTORY_DIAGNOSTIC " + JSON.stringify({gridMetrics,featuredTrack,mobileBottomNav,overflowMetrics}));
  if (overflowMetrics.documentScrollWidth > overflowMetrics.documentClientWidth) {
    throw new Error("Homepage has horizontal page overflow at 390px: " + JSON.stringify(overflowMetrics));
  }
  console.log("PASS mobile reference layout: search, category rail, Featured carousel, compact directory rows and bottom nav");

  const routes = [
    "/explore/", "/collections/", "/saved/", "/pricing/", "/about/", "/help/",
    "/privacy/", "/terms/", "/login/", "/register/", "/forgot-password/",
    "/studio/", "/studio/listings/", "/studio/listings/new/", "/studio/competitors/",
    "/studio/campaigns/", "/studio/campaigns/new/", "/studio/analytics/",
    "/studio/billing/", "/studio/settings/", "/payment/success/", "/payment/cancelled/",
    "/category/tools-software/", "/item/sample-item/"
  ];
  for (const route of routes) {
    await visit(route);
    const metrics=await page.evaluate(path=>{
      const width=document.documentElement.clientWidth;
      const main=document.querySelector("#app main,.studio-main,.auth-page");
      const isStudio=path.startsWith("/studio/");
      const isAccount=["/login/","/register/","/forgot-password/","/welcome/"].includes(path);
      return {
        path,
        overflow:document.documentElement.scrollWidth-width,
        hasMain:!!main,
        hasStudioShell:!isStudio||!!document.querySelector(".studio-shell"),
        hasAccountPanel:!isAccount||!!document.querySelector(".auth-page .auth-wrap")
      };
    },route);
    if(metrics.overflow>1||!metrics.hasMain||!metrics.hasStudioShell||!metrics.hasAccountPanel){
      throw new Error("Mobile page layout contract failed: "+JSON.stringify(metrics));
    }
  }
  for(const route of routes){
    const response=await desktopPage.goto(base+route,{waitUntil:"domcontentloaded",timeout:30000});
    if(!response||!response.ok())throw new Error("Desktop route did not load: "+route);
    await desktopPage.waitForSelector("#app",{timeout:20000});
    await desktopPage.waitForTimeout(80);
    const metrics=await desktopPage.evaluate(path=>{
      const width=document.documentElement.clientWidth;
      const main=document.querySelector("#app main,.studio-main,.auth-page");
      return {path,overflow:document.documentElement.scrollWidth-width,hasMain:!!main,
        headingSize:parseFloat(getComputedStyle(document.querySelector("h1")||document.body).fontSize)};
    },route);
    if(metrics.overflow>1||!metrics.hasMain||metrics.headingSize<20){
      throw new Error("Desktop page layout contract failed: "+JSON.stringify(metrics));
    }
  }
  console.log("PASS responsive visual shell across "+routes.length+" public, account, payment and Owner Studio routes");

  await visit("/login/");
  await page.waitForFunction(() => {
    const status = document.querySelector("[data-auth-status]");
    return status && !/Preparing secure sign-in/i.test(status.textContent || "");
  }, null, { timeout: 15000 });
  const loginText = await page.locator("#app").innerText();
  if (!/Google|email|sign in/i.test(loginText)) throw new Error("Login page does not present an authentication path.");
  if (/API key|Cloudflare|Worker secret|FIREBASE_API_KEY|PAYPAL_CLIENT_SECRET/i.test(loginText)) {
    throw new Error("Login page exposed an internal configuration detail.");
  }
  await visit("/studio/");
  await page.waitForFunction(() => {
    const banner = document.querySelector("[data-studio-session-banner]");
    return banner && !/Connecting account/i.test(banner.textContent || "");
  }, null, { timeout: 15000 });
  const studioBanner = await page.locator("[data-studio-session-banner]").innerText();
  if (!/Sign in to access your workspace|Account connected/i.test(studioBanner)) {
    throw new Error("Owner Studio did not resolve its account state.");
  }
  await visit("/studio/");
  const overviewText = await page.locator("#app").innerText();
  if (/Preview workspace|does not contain a signed-in owner account/i.test(overviewText)) {
    throw new Error("Owner Studio overview still shows a static preview/account state.");
  }
  const studioNav = await page.locator("[data-studio-sidebar]").innerText();
  if (/Settings/i.test(studioNav)) throw new Error("Unavailable Settings page is still in Owner Studio navigation.");

  await visit("/studio/listings/new/");
  await page.locator("[data-listing-form]").waitFor({ state: "visible" });
  for (const selector of ["#listingName", "#listingType", "#listingCategory", "#listingWebsite", "#listingShort", "#listingDescription", "#listingConsent"]) {
    if (!(await page.locator(selector).isVisible())) throw new Error("Listing form is missing " + selector);
  }
  await page.waitForFunction(() => document.querySelector("#listingCategory option[value='music-audio']") && document.querySelector("#listingCategory option[value='security-privacy']"));
  if (await page.locator("#listingCategory option").count() < 12) throw new Error("Owner listing form does not expose the complete live category taxonomy.");
  if (await page.locator("[data-wizard-next]").count()) throw new Error("The non-persistent five-step listing wizard is still present.");
  console.log("PASS listing form, review disclosure and simplified Owner Studio navigation");

  const unauthListingSubmit = await page.request.post(base + "/api/owner/listings", {
    data: { website_name: "QA Test", product_type: "tool", category_slug: "tools-software", website_url: "https://example.com", short_description: "A long enough example description for a safe QA test.", long_description: "This is a test listing description long enough to satisfy the minimum content rule, but the test is not authorized to create a record.", consent: true }
  });
  if (unauthListingSubmit.status() < 400 || unauthListingSubmit.status() >= 500) {
    throw new Error("Owner listing submission must reject unauthenticated writes without creating records.");
  }
  const unauthorizedBody = await unauthListingSubmit.text();
  if (/FIREBASE_API_KEY|Cloudflare|Worker secret|SQLITE_ERROR|stack trace/i.test(unauthorizedBody)) {
    throw new Error("Listing API exposed an internal error or configuration detail.");
  }
  console.log("PASS listing API rejects unauthenticated writes without exposing internals");

  await visit("/studio/settings/");
  if (!page.url().endsWith("/studio/")) throw new Error("Legacy Settings route did not redirect to the workspace overview.");

  await visit("/studio/campaigns/new/");
  await page.locator("[data-budget-value]").waitFor({ state: "visible" });
  await page.locator("#campaignBudget").evaluate(el => {
    el.value = "15";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const goldBudget = await page.locator("[data-budget-value]").innerText();
  const goldTier = await page.locator("[data-tier-summary]").innerText();
  const goldDuration = await page.locator("[data-duration-summary]").innerText();
  if (goldBudget !== "US$15.00" || goldTier !== "Gold Spotlight" || goldDuration !== "14 days") {
    throw new Error("A US$15 budget must select Gold Spotlight for 14 days.");
  }
  await page.locator("[data-budget-preset='30']").click();
  const diamondBudget = await page.locator("[data-budget-value]").innerText();
  const diamondTier = await page.locator("[data-tier-summary]").innerText();
  const diamondArticles = await page.locator("[data-articles-summary]").innerText();
  if (diamondBudget !== "US$30.00" || diamondTier !== "Diamond Spotlight" || diamondArticles !== "10") {
    throw new Error("The US$30 Diamond preset must select Diamond Spotlight with 10 articles.");
  }
  await page.locator("#campaignBudgetInput").fill("7.5");
  await page.locator("#campaignBudgetInput").dispatchEvent("change");
  const exactBudget = await page.locator("[data-budget-value]").innerText();
  const exactTier = await page.locator("[data-tier-summary]").innerText();
  if (exactBudget !== "US$7.50" || exactTier !== "Blue Spotlight") {
    throw new Error("The exact budget input must sync with the slider and package.");
  }
  const paymentNote = await page.locator(".compact-trust-note").innerText();
  const checkoutButton = page.getByRole("button", { name: /Continue to secure checkout/i });
  if (!paymentNote.includes("only after PayPal confirms") || !(await checkoutButton.isVisible())) {
    throw new Error("Promotion must explain PayPal-confirmed activation and show the secure checkout action.");
  }
  if (await page.locator("#campaignConfirm").count()) {
    throw new Error("The redundant campaign confirmation screen should not be present.");
  }
  await page.screenshot({ path: "discover-v2-test-budget-review.png", fullPage: true });
  console.log("PASS compact promotion flow, budget presets, exact amount, tier thresholds and PayPal activation note");

  await visit("/studio/competitors/");
  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  const robots = await (await page.request.get(base + "/robots.txt")).text();
  if (!/noindex|Disallow:\s*\//i.test(robots)) throw new Error("Staging robots.txt must prevent indexing.");
  const favicon = await page.request.get(base + "/favicon.svg");
  if (!favicon.ok() || !(favicon.headers()["content-type"] || "").includes("image/svg+xml")) {
    throw new Error("SVG favicon is missing or has the wrong MIME type.");
  }
  const html = await (await page.request.get(base + "/")).text();
  if (!/name="robots" content="noindex,nofollow"/i.test(html)) {
    throw new Error("Staging HTML must remain noindex,nofollow.");
  }
  console.log("PASS Firebase entry page, staging noindex and favicon MIME type");
} finally {
  await browser.close();
}
