import test from "node:test";
import assert from "node:assert/strict";
import { handleDirectoryRequest } from "../worker/directory/api.js";

function emptyDirectoryDatabase() {
  return {
    prepare() {
      return {
        bind() { return this; },
        async first() { return { total: 0 }; }
      };
    }
  };
}

async function readSitemap(path, method = "GET") {
  const request = new Request("https://discover.nexaurenstory.com" + path, { method });
  const response = await handleDirectoryRequest(request, {
    DB: emptyDirectoryDatabase(),
    DIRECTORY_CANONICAL_ORIGIN: "https://discover.nexaurenstory.com"
  });
  return { response, body: method === "HEAD" ? "" : await response.text() };
}

test("sitemap index is served as uncached XML, never the SPA HTML shell", async () => {
  const { response, body } = await readSitemap("/sitemap.xml");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /^application\/xml\s*;?\s*charset=utf-8$/i);
  assert.match(response.headers.get("cache-control") || "", /no-store/i);
  assert.match(response.headers.get("x-content-type-options") || "", /nosniff/i);
  assert.match(body, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(body, /<sitemapindex\b/);
  assert.match(body, /<loc>https:\/\/discover\.nexaurenstory\.com\/sitemap-static\.xml<\/loc>/);
  assert.doesNotMatch(body, /<!doctype html|<html\b/i);
});

test("static sitemap is valid XML and exposes only the intended public pages", async () => {
  const { response, body } = await readSitemap("/sitemap-static.xml");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /^application\/xml\s*;?\s*charset=utf-8$/i);
  assert.match(response.headers.get("cache-control") || "", /no-store/i);
  assert.match(body, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(body, /<urlset\b/);
  for (const path of ["/", "/submit", "/about", "/privacy", "/terms"]) {
    assert.ok(body.includes("https://discover.nexaurenstory.com" + path), "missing public URL " + path);
  }
  assert.doesNotMatch(body, /\/review\/|\/manage\/|\/admin|<!doctype html|<html\b/i);
});

test("sitemap HEAD requests return the same XML headers without a response body", async () => {
  for (const path of ["/sitemap.xml", "/sitemap-static.xml"]) {
    const { response, body } = await readSitemap(path, "HEAD");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /^application\/xml\s*;?\s*charset=utf-8$/i);
    assert.equal(body, "");
  }
});
