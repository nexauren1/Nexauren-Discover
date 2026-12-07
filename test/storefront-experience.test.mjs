import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const index = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../site/js/app.js", import.meta.url), "utf8");
const identity = readFileSync(new URL("../site/css/discover-identity.css", import.meta.url), "utf8");

test("Discover identity stylesheet is the final visual layer", () => {
  const base = index.indexOf('/css/styles.css');
  const refresh = index.indexOf('/css/nexauren-refresh.css');
  const legacy = index.indexOf('/css/storefront-2026.css');
  const identityIndex = index.indexOf('/css/discover-identity.css');
  assert.ok(base >= 0 && refresh > base && legacy > refresh && identityIndex > legacy);
});

test("home feed is about discoveries, not a marketplace", () => {
  for (const fragment of [
    "discover-feed-toolbar",
    "FLUXO DE DESCOBERTAS",
    "Ordenar descobertas",
    'data-mode="newest"',
    'data-mode="featured"',
    'data-mode="popular"',
    "category-strip",
    'data-action="search"'
  ]) assert.ok(app.includes(fragment), "missing Discover feature: " + fragment);
  assert.equal(app.toLowerCase().includes("marketplace"), false);
  assert.equal(app.includes("NEXAUREN MARKETPLACE"), false);
});

test("discovery cards and details do not display store prices", () => {
  assert.equal(app.includes("function listingPrice"), false);
  assert.equal(app.includes('class="discover-price"'), false);
  assert.equal(app.includes('class="detail-price"'), false);
  assert.ok(app.includes("priceAmountMinor"), "source metadata remains available to discovery records");
});

test("light-first palette, dark mode, compact layout and mobile views exist", () => {
  for (const fragment of [
    '--page:#F4F6FA',
    '--primary:#1769FF',
    ':root[data-theme="dark"]',
    ".discover-feed-toolbar",
    ".discover-card",
    "@media(max-width:859px)",
    "@media(max-width:580px)",
    "@media(prefers-reduced-motion:reduce)"
  ]) assert.ok(identity.includes(fragment), "missing identity style: " + fragment);
  assert.equal((identity.match(/{/g) || []).length, (identity.match(/}/g) || []).length,
    "identity stylesheet braces must balance");
  assert.match(app, /theme:localStorage\.getItem\("nd-theme"\)\|\|"light"/);
});

test("search, loading, failure retry and submission processing have explicit feedback", () => {
  for (const fragment of [
    "function catalogSkeleton",
    "state-loading",
    "retry-detail",
    "button-spinner",
    "formSubmitting",
    "searchSerial"
  ]) assert.ok(app.includes(fragment), "missing interaction state: " + fragment);
});

test("catalogue and detail requests ignore stale asynchronous responses", () => {
  for (const fragment of [
    "feedRequestId",
    "popularRequestId",
    "detailRequestId",
    "requestId!==state.feedRequestId",
    "requestId!==state.popularRequestId",
    "requestId!==state.detailRequestId"
  ]) assert.ok(app.includes(fragment), "missing request control: " + fragment);
});
