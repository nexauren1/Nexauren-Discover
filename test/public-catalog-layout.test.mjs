import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const publicPage = read("../rebuild-site/js/pages/public.js");
const app = read("../rebuild-site/js/app.js");
const css = read("../rebuild-site/css/site.css");
const seo = read("../worker/seo.js");

test("Explore shows featured first, a compact organic catalogue second, and recent products at the bottom", () => {
  const exploreStart = publicPage.indexOf("function explore()");
  const exploreEnd = publicPage.indexOf("\nfunction categoryPage", exploreStart);
  const explore = publicPage.slice(exploreStart, exploreEnd);
  assert.ok(exploreStart >= 0 && exploreEnd > exploreStart);
  assert.ok(explore.indexOf("explore-featured") < explore.indexOf("data-catalog-organic"));
  assert.ok(explore.indexOf("data-catalog-organic") < explore.indexOf("recentProductsSection(10)"));
  assert.match(explore, /data-catalog-limit="6"/);
  assert.match(explore, /href="\/products\/">Load products/);
  assert.match(explore, /PAID \+ EDITORIAL PICKS/);
  assert.doesNotMatch(explore, /SPONSORED · MAXIMUM PAID PRIORITY/);
});

test("recent products preview displays ten items and links to its full newest-first page", () => {
  assert.match(publicPage, /function recentProductsSection\(limit=10/);
  assert.match(publicPage, /data-catalog-recent data-catalog-limit=/);
  assert.match(publicPage, /View all recent products/);
  assert.match(publicPage, /function recentProductsPage\(\)/);
  assert.match(publicPage, /data-catalog-sort="newest" data-catalog-load-more="true"/);
});

test("full products page is filterable and paginates the complete catalogue", () => {
  assert.match(publicPage, /function productsPage\(\)/);
  assert.match(publicPage, /data-catalog-limit="24" data-catalog-load-more="true"/);
  assert.ok(publicPage.includes('if(path==="/products/")return productsPage();'));
  assert.ok(publicPage.includes('if(path==="/recent/")return recentProductsPage();'));
  assert.match(app, /dataset\.catalogLimit/);
  assert.match(app, /dataset\.catalogLoadMore==="true"/);
});

test("live product artwork has no decorative ellipse overlays and uses a single clear tier seal", () => {
  assert.doesNotMatch(app, /artwork\.append\(textNode\("span","live-card-seal/);
  assert.match(app, /live-tier-badge editorial/);
  assert.match(css, /\.live-card-art::before,[\s\S]*?display:none!important;content:none!important/);
  assert.match(css, /\.live-tier-badge::before\{content:"✦"/);
  assert.match(css, /\.live-tier-badge\.gold/);
  assert.match(css, /\.live-tier-badge\.diamond/);
});

test("new catalogue pages have crawlable static sitemap entries and unique metadata", () => {
  assert.match(seo, /"\/products\/"/);
  assert.match(seo, /"\/recent\/"/);
  assert.match(seo, /All Approved Products \| Nexauren Discover/);
  assert.match(seo, /Recently Added Products \| Nexauren Discover/);
});
