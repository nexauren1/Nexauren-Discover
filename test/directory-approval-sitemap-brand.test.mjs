import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../rebuild-site/index.html", import.meta.url), "utf8");
const workflow = await readFile(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8");
const worker = await readFile(new URL("../worker/rebuild-test.js", import.meta.url), "utf8");
const config = JSON.parse(await readFile(new URL("../wrangler.production.jsonc", import.meta.url), "utf8"));

test("Discover v2 exposes the supplied brand identity and direct Google favicon", () => {
  assert.match(html, /rel="icon" type="image\/png" sizes="192x192" href="https:\/\/discover\.nexaurenstory\.com\/favicon-192x192\.png"/);
  assert.doesNotMatch(html, /rel="icon"[^>]+favicon\.(?:ico|svg)/);
  assert.match(html, /rel="apple-touch-icon" sizes="192x192" href="\/favicon-192x192\.png"/);
  assert.ok(workflow.includes("assets-source/discover/brand-icon.png.b64"));
  assert.ok(workflow.includes("rebuild-site/favicon-192x192.png"));
  assert.ok(workflow.includes("rebuild-site/favicon.ico"));
  assert.ok(workflow.includes("bytes([137,80,78,71,13,10,26,10])"));
  assert.ok(config.assets.directory === "./rebuild-site");
});

test("production uses the tested Discover app while keeping the staging shell noindex", () => {
  assert.match(html, /name="robots" content="noindex,nofollow"/);
  assert.ok(worker.includes('url.hostname==="discover.nexaurenstory.com"'));
  assert.ok(worker.includes('html.replace(/<meta name="robots" content="[^"]*">/'));
  assert.ok(worker.includes('Response.redirect(new URL("/explore/",request.url),301)'));
  assert.equal(config.main, "./worker/rebuild-test.js");
  assert.equal(config.vars.PAYPAL_ENVIRONMENT, "live");
});
