import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../worker/index.js";

const env = { DISCOVER_SUSPENDED: "true" };
const site = "https://discover.nexaurenstory.com";

async function request(path, options = {}) {
  return worker.fetch(new Request(site + path, options), env);
}

test("production Discover serves a Portuguese suspension page without loading the app", async () => {
  const response = await request("/pt/");
  const html = await response.text();

  assert.equal(response.status, 503);
  assert.match(response.headers.get("content-type") || "", /text\/html/);
  assert.match(response.headers.get("x-robots-tag") || "", /noindex/);
  assert.match(html, /O Discover está temporariamente suspenso\./);
  assert.match(html, /Os perfis, publicações e conteúdos existentes não foram eliminados/);
  assert.match(html, /https:\/\/tools\.nexaurenstory\.com\/tools\//);
  for (const domain of [
    "https://nexaurenstory.com/",
    "https://tools.nexaurenstory.com/",
    "https://business.nexaurenstory.com/",
    "https://artist.nexaurenstory.com/",
    "https://marketplace.nexaurenstory.com/",
    "https://pt.nexaurenstory.com/",
    "https://en.nexaurenstory.com/"
  ]) assert.ok(html.includes(domain), "Suspension menu is missing " + domain);
  assert.doesNotMatch(html, /\/js\/app\.js|firebase-config\.js|id="app"/);
});

test("production Discover serves an English suspension page on direct public routes", async () => {
  const response = await request("/discovery/example-item", {
    headers: { "accept-language": "en-US,en;q=0.9" }
  });
  const html = await response.text();

  assert.equal(response.status, 503);
  assert.match(html, /Discover is temporarily suspended\./);
  assert.match(response.headers.get("cache-control") || "", /no-store/);
  assert.match(html, /NEXAUREN NETWORK/);
  assert.match(html, /https:\/\/marketplace\.nexaurenstory\.com\//);
});

test("Discover application APIs are unavailable while the service is suspended", async () => {
  const response = await request("/api/v1/discover/public/categories");
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.error, "service_temporarily_suspended");
  assert.equal(body.service, "nexauren-discover");
});

test("the health endpoint reports the intentional suspended state", async () => {
  const response = await request("/api/v1/health");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.state, "suspended");
});

test("robots.txt remains crawlable so search engines can see page-level noindex", async () => {
  const response = await request("/robots.txt");
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(body, /User-agent: \*/);
  assert.match(body, /Allow: \//);
  assert.match(body, /Disallow: \/api\//);
  assert.doesNotMatch(body, /Sitemap:/i);
});

test("sitemap endpoints are temporarily unavailable during suspension", async () => {
  const response = await request("/sitemap.xml");

  assert.equal(response.status, 503);
  assert.match(response.headers.get("x-robots-tag") || "", /noindex/);
});

test("the production switch does not leak into the staging Worker configuration", () => {
  const production = JSON.parse(readFileSync(new URL("../wrangler.production.jsonc", import.meta.url), "utf8"));
  const staging = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));

  assert.equal(production.vars?.DIRECTORY_V1, "true");
  assert.equal(production.vars?.DISCOVER_SUSPENDED, "false");
  assert.deepEqual(production.routes, [{ pattern: "discover.nexaurenstory.com", custom_domain: true }]);
  assert.ok(production.triggers?.crons?.includes("3 7 * * *"));
  assert.ok(production.triggers?.crons?.includes("*/5 * * * *"));
  assert.equal(staging.vars?.DIRECTORY_V1, "true");
  assert.notEqual(staging.vars?.DISCOVER_SUSPENDED, "true");
});

test("scheduled cleanup does not touch production resources while Discover is suspended", async () => {
  let databaseAccessed = false;
  const DB = new Proxy({}, {
    get() {
      databaseAccessed = true;
      throw new Error("Suspended scheduled job accessed the database.");
    }
  });

  await worker.scheduled({}, { DISCOVER_SUSPENDED: "true", DB });
  assert.equal(databaseAccessed, false);
});

test("the re-enabled Discover shell has the same links to the other Nexauren sites", () => {
  const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
  for (const domain of [
    "https://nexaurenstory.com/",
    "https://tools.nexaurenstory.com/",
    "https://business.nexaurenstory.com/",
    "https://artist.nexaurenstory.com/",
    "https://marketplace.nexaurenstory.com/",
    "https://pt.nexaurenstory.com/",
    "https://en.nexaurenstory.com/"
  ]) assert.ok(html.includes(domain), "Discover shell is missing " + domain);
  assert.match(html, /OTHER NEXAUREN SITES/);
});
