import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const index=readFileSync(new URL("../site/index.html",import.meta.url),"utf8");
const app=readFileSync(new URL("../site/js/app.js",import.meta.url),"utf8");
const styles=readFileSync(new URL("../site/css/styles.css",import.meta.url),"utf8");
test("Discover loads one consolidated stylesheet instead of stacked CSS files",()=>{
 assert.equal((index.match(/rel="stylesheet"/g)||[]).length,1);
 assert.match(index,/\/css\/styles\.css\?v=20261208-reference-balanced-2/);
 assert.match(index,/\/js\/app\.js\?v=20261208-reference-balanced-2/);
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
 assert.ok(app.includes('data-item-type="'+esc(item.type)+'"'));
 assert.ok(app.includes('params.set("type",requestedType)'));
 assert.ok(app.includes('params.set("type",state.itemType)'));
});
test("mobile notification entry point reuses the existing push subscription",()=>{
 assert.ok(app.includes('data-action="notifications"'));
 assert.ok(app.includes('state.modal==="notifications"'));
 assert.ok(app.includes('data-action="enable-push"'));
});
