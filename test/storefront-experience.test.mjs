import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const index = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../site/js/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../site/css/storefront-2026.css", import.meta.url), "utf8");

test("storefront stylesheet loads after the existing application styles", () => {
  const base = index.indexOf('/css/styles.css');
  const refresh = index.indexOf('/css/nexauren-refresh.css');
  const storefront = index.indexOf('/css/storefront-2026.css');
  assert.ok(base >= 0 && refresh > base && storefront > refresh);
});

test("marketplace exposes discovery, search, categories and three catalogue sorts", () => {
  for (const fragment of [
    "hero-search-button",
    "storefront-toolbar",
    'data-mode="newest"',
    'data-mode="featured"',
    'data-mode="popular"',
    "category-strip",
    'data-action="search"'
  ]) assert.ok(app.includes(fragment), "missing marketplace feature: " + fragment);
});

test("listing cards and detail pages show available pricing data", () => {
  for (const fragment of [
    "priceAmountMinor",
    "priceCurrency",
    "pricingModel",
    "function listingPrice",
    'class="discover-price"',
    'class="detail-price"'
  ]) assert.ok(app.includes(fragment), "missing pricing feature: " + fragment);
});

test("loading, failure retry and form processing have explicit feedback states", () => {
  for (const fragment of [
    "function catalogSkeleton",
    "state-loading",
    "retry-detail",
    "button-spinner",
    "formSubmitting"
  ]) assert.ok(app.includes(fragment), "missing processing state: " + fragment);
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

test("storefront has light/dark themes, mobile breakpoints and reduced-motion support", () => {
  for (const fragment of [
    ':root[data-theme="dark"]',
    ':root[data-theme="light"]',
    "@media (max-width: 859px)",
    "@media (max-width:580px)",
    "@media (prefers-reduced-motion: reduce)",
    ".discover-rail",
    ".detail-app-header"
  ]) assert.ok(css.includes(fragment), "missing storefront style: " + fragment);
  assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length,
    "storefront stylesheet braces must balance");
});
