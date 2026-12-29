import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const index=readFileSync(new URL("../site/index.html",import.meta.url),"utf8");
const app=readFileSync(new URL("../site/js/app.js",import.meta.url),"utf8");
const styles=readFileSync(new URL("../site/css/styles.css",import.meta.url),"utf8");
const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
const locale=readFileSync(new URL("../site/js/i18n.js",import.meta.url),"utf8");
test("Discover loads one consolidated stylesheet instead of stacked CSS files",()=>{
 assert.equal((index.match(/rel="stylesheet"/g)||[]).length,1);
 assert.match(index,/\/css\/styles\.css\?v=[^"]+/);
 assert.match(index,/\/js\/app\.js\?v=[^"]+/);
  assert.ok(index.includes('document.documentElement.classList.add("js")'));
  assert.ok(styles.includes("html.js .seo-prerender"));
 for(const old of ["/css/nexauren-refresh.css","/css/storefront-2026.css","/css/discover-identity.css","/css/nexauren-experience.css"])assert.equal(index.includes(old),false);
 for(const token of ["--page:#F4F7FC","--primary:#286BEE",":root[data-theme=\"dark\"]",".bottom-nav",".follow-button",".discover-card","@media(max-width:580px)"])assert.ok(styles.includes(token),token);
 assert.equal((styles.match(/{/g)||[]).length,(styles.match(/}/g)||[]).length);
});
test("home feed remains a community discovery experience, not a marketplace",()=>{
 for(const fragment of ["nd-hero","Discover.","Create. Share.","nd-category-grid","nd-feature-card","nd-trending-grid","nd-latest-grid","nd-creators-grid",'data-action="open-item"','data-action="toggle-like"','data-action="toggle-save"','data-mode="newest"','data-mode="featured"','data-mode="popular"'])assert.ok(app.includes(fragment),fragment);
 assert.equal(app.toLowerCase().includes("marketplace"),false);
 assert.equal(app.includes("NEXAUREN MARKETPLACE"),false);
});
test("cards do not expose storefront prices",()=>{
 assert.equal(app.includes("function listingPrice"),false);
 assert.equal(app.includes('class="discover-price"'),false);
 assert.equal(app.includes('class="detail-price"'),false);
 assert.ok(app.includes("priceAmountMinor"));
});
test("light and dark modes and mobile layouts are preserved",()=>{
 for(const token of ["--page:#F4F6FA","--primary:#1769FF",":root[data-theme=\"dark\"]",".nd-hero",".nd-category-grid",".nd-feature-card",".nd-trending-grid",".nd-bottom-nav","@media(max-width:859px)","@media(max-width:580px)","@media(prefers-reduced-motion:reduce)"])assert.ok(styles.includes(token),token);
 assert.match(app,/theme:localStorage\.getItem\("nd-theme"\)\|\|"dark"/);
});
test("loading feedback and stale request guards remain available",()=>{
 for(const token of ["function catalogSkeleton","state-loading","retry-detail","button-spinner","formSubmitting","searchSerial","feedRequestId","popularRequestId","detailRequestId","requestId!==state.feedRequestId","requestId!==state.popularRequestId","requestId!==state.detailRequestId"])assert.ok(app.includes(token),token);
});

test("mobile homepage follows the reference composition in a single SPA page",()=>{
 const start=app.indexOf("function renderDiscover(){");
 const end=app.indexOf("function renderCategories(){",start);
 assert.ok(start>=0&&end>start,"homepage renderer boundaries");
 const home=app.slice(start,end);
 const steps=['class="nd-hero"','class="nd-home-section nd-categories-section"','id="nd-featured"','id="nd-trending"','id="nd-latest"',"renderCreatorsRail()"];
 const positions=steps.map(step=>home.indexOf(step));
 assert.ok(positions.every(position=>position>=0),"all reference sections are present");
 assert.deepEqual(positions,[...positions].sort((a,b)=>a-b),"homepage sections follow the intended order");
 assert.match(app,/function ndIcon\(name\)/);
 assert.match(app,/else if\(a==="home-scroll"\)/);
 assert.equal((app.match(/function renderDiscover\(\)\{/g)||[]).length,1);
 assert.match(styles,/\.nd-bottom-nav \.nd-nav-create/);
});

test("home category shortcuts match real categories and supported discovery types",()=>{
 const start=app.indexOf("function ndHomeCategories()");
 const end=app.indexOf("function ndCompactMetric",start);
 const mapping=app.slice(start,end);
 for(const key of ['"technology-apps"','"education-projects"','"games-entertainment"','"art-design"','"products-businesses"','type:"software"','type:"website"'])assert.ok(mapping.includes(key),key);
 assert.ok(app.includes('data-item-type='));
 assert.ok(app.includes('params.set("type",requestedType)'));
 assert.ok(app.includes('params.set("type",state.itemType)'));
});
test("mobile notification entry point reuses the existing push subscription",()=>{
 assert.ok(app.includes('data-action="notifications"'));
 assert.ok(app.includes('state.modal==="notifications"'));
 assert.ok(app.includes('data-action="enable-push"'));
});

test("all Discover views share one responsive app shell",()=>{
 assert.ok(app.includes('root.innerHTML=\'<div class="app-shell"'));
 assert.equal(app.includes("seoEntryPending"),false,"the SEO fallback must not block the interactive app");
 assert.ok(index.includes('document.documentElement.classList.add("js")'));
 assert.equal(index.includes('document.documentElement.classList.remove("js")'),false,"do not reveal raw SEO HTML after load");
 assert.ok(app.includes('root.innerHTML=\'<div class="app-shell"') && !app.includes('root.innerHTML=\'<div class="standalone-app"'));
 for(const token of [".detail-app-header",".studio-hero",".editor-hero",".public-creator-hero"])assert.ok(styles.includes(token),token);
});
test("public discovery, category and creator cards expose crawlable links",()=>{
 for(const token of ['href="/discovery/','href="/category/','href="/creator/','data-action="creator-profile"'])assert.ok(app.includes(token),token);
 assert.ok(app.includes('new URL("/discovery/"+encodeURIComponent(slug),location.origin).toString()'));
 assert.ok(app.includes('new URL("/creator/"+encodeURIComponent(handle),location.origin).toString()'));
});
test("Creator Studio provides and copies correct public URLs",()=>{
 assert.ok(app.includes('data-action="copy-discovery-link"'));
 assert.ok(app.includes('data-action="copy-creator-profile"'));
 assert.ok(app.includes('const publicUrl=new URL("/discovery/"+encodeURIComponent(slug),location.origin).toString()'));
 assert.ok(app.includes('const profileUrl=new URL("/creator/"+encodeURIComponent(handle),location.origin).toString()'));
});
test("the Discover site presents the public editorial catalogue",()=>{
 const directoryWorker=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
 const directoryIndex=readFileSync(new URL("../directory-site/index.html",import.meta.url),"utf8");
 assert.ok(directoryWorker.includes('if(path==="/")'));
 assert.ok(directoryWorker.includes("Find the right tool."));
 assert.ok(directoryWorker.includes("EDITOR’S SELECTION"));
 assert.ok(directoryWorker.includes("recordDirectorySearch"));
 assert.ok(directoryWorker.includes("is_featured"));
 assert.ok(directoryWorker.includes("Ideas & Inspiration"));
 assert.ok(directoryWorker.includes("/api/v2/directory/categories"));
 assert.ok(directoryWorker.includes("/api/v2/directory/sites"));
 assert.ok(directoryWorker.includes("runDirectoryOwnerReminders"));
 assert.ok(directoryWorker.includes("discover-publication-confirmation-"));
 assert.ok(directoryWorker.includes('const paths=["/","/categories","/submit","/about","/privacy","/terms"]'));
 assert.ok(directoryIndex.includes('property="og:title"'));
 assert.ok(directoryIndex.includes('name="twitter:card"'));
 assert.ok(directoryIndex.includes('href="/categories"'));
 assert.ok(directoryIndex.includes('rel="icon" type="image/x-icon" sizes="256x256" href="https://discover.nexaurenstory.com/favicon.ico"'));
});
test("browser language is detected unless a visitor manually selected a language",()=>{
 assert.ok(locale.includes("navigator.languages"));
 assert.ok(locale.includes("navigator.language"));
 assert.ok(locale.includes('localStorage.getItem("nd-language-choice")'));
 assert.equal(locale.includes('localStorage.getItem("nd-language-choice") || localStorage.getItem("nd-language")'),false);
 assert.ok(app.includes('meta.content="Discover apps, websites, creative projects and independent creators.'));
 assert.ok(app.includes('canonical="https://discover.nexaurenstory.com"+location.pathname'));
});
test("categories and information pages are recognised on direct visits",()=>{
 assert.ok(app.includes("info|categories|privacy|terms|community-guidelines|copyright"));
 assert.ok(app.includes('else if(page==="categories"||page==="info")target="/"+page'));
 assert.ok(app.includes('initialPage==="categories"||initialPage==="info"'));
});

test("complete translated discoveries have locale URLs and reciprocal sitemap alternates",()=>{
 const languages=readFileSync(new URL("../site/js/discovery-languages.js",import.meta.url),"utf8");
 assert.ok(languages.includes('"/" + encodeURIComponent(target) + "/discovery/"'));
 assert.ok(languages.includes("isCompleteDiscoveryTranslation"));
 assert.ok(languages.includes("discoveryLanguageAlternates"));
 assert.ok(worker.includes("function languageAlternates(slug,sourceLocale,translations)"));
 assert.ok(worker.includes("xmlEscape(item.locale)"));
 assert.ok(worker.includes("xmlEscape(item.url)"));
 assert.ok(worker.includes("hreflang="));
 assert.ok(worker.includes("addHreflang(html,alternates)"));
});

test("Creator Studio exposes and saves a short custom URL and a custom Created by label",()=>{
 const api=readFileSync(new URL("../worker/discover/api.js",import.meta.url),"utf8");
 assert.ok(app.includes('name="public_slug"'));
 assert.ok(app.includes('name="created_by_name"'));
 assert.ok(app.includes("details.public_slug=publicSlug"));
 assert.ok(app.includes("details.created_by_name=createdByName"));
 assert.ok(api.includes("function normalizePublicSlug(value)"));
 assert.ok(api.includes("discovery_slug_taken"));
 assert.ok(api.includes("created_by_name"));
 assert.ok(api.includes("slug_aliases"));
 assert.ok(api.includes("WHERE alias.value=?"));
 assert.ok(api.includes(".bind(slug,slug).first()"));
});
test("public discovery canonical URLs keep a custom slug and old slugs redirect",()=>{
 const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
 assert.ok(worker.includes("details.public_slug"));
 assert.ok(worker.includes("$.slug_aliases"));
 assert.ok(worker.includes("$.created_by_name"));
});
