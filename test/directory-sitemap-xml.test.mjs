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
  return { response, body: await response.text() };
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

function approvedProductsDatabase() {
  const rows=[
    {
      slug:"legacy-imported-product",
      image_url:null,
      lastmod:"2026-12-19 08:00:00"
    },
    {
      slug:"sample-product-one",
      image_url:"https://images.example.com/product-one.webp?width=1200&format=webp&token=a&source=discover",
      lastmod:"2026-12-20 12:30:00"
    },
    {
      slug:"sample-product-two",
      image_url:null,
      lastmod:"2026-12-21 09:15:00"
    },
    {
      slug:"sample-product-three",
      image_url:"https://images.example.com/product-three.webp",
      lastmod:"2026-12-22"
    }
  ];
  return {
    prepare(sql) {
      let values=[];
      return {
        bind(...args) { values=args; return this; },
        async first() {
          assert.match(sql,/LEFT JOIN directory_submissions source ON source\.id=s\.source_submission_id/);
          assert.match(sql,/s\.status='published'/);
          assert.match(sql,/s\.source_submission_id IS NULL OR \(source\.status='published' AND source\.owner_approval_status='approved'\)/);
          return {total:rows.length};
        },
        async all() {
          assert.match(sql,/ORDER BY s\.published_at DESC LIMIT \? OFFSET \?/);
          assert.deepEqual(values,[45000,0]);
          return {results:rows};
        }
      };
    }
  };
}

test("approved-product sitemap is valid XML with the exact public URLs and safe image escaping", async () => {
  const request=new Request("https://discover.nexaurenstory.com/sitemap-products-1.xml");
  const response=await handleDirectoryRequest(request,{
    DB:approvedProductsDatabase(),
    DIRECTORY_CANONICAL_ORIGIN:"https://discover.nexaurenstory.com"
  });
  const body=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get("content-type")||"",/^application\/xml\s*;\s*charset=utf-8$/i);
  assert.match(response.headers.get("cache-control")||"",/no-store/i);
  assert.match(response.headers.get("x-content-type-options")||"",/nosniff/i);
  assert.match(body,/^<\?xml version="1\.0" encoding="UTF-8"\?><urlset\b/);
  assert.match(body,/xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
  assert.match(body,/xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1"/);
  assert.ok(body.includes("https://discover.nexaurenstory.com/website/legacy-imported-product"));
  assert.ok(body.includes("https://discover.nexaurenstory.com/website/sample-product-one"));
  assert.ok(body.includes("https://discover.nexaurenstory.com/website/sample-product-two"));
  assert.ok(body.includes("https://discover.nexaurenstory.com/website/sample-product-three"));
  assert.match(body,/2026-12-20/);
  assert.match(body,/product-one\.webp\?width=1200&amp;format=webp&amp;token=a&amp;source=discover/);
  assert.equal((body.match(/<url>/g)||[]).length,4);
  assert.doesNotMatch(body,/<!doctype html|<html\b|\/review\/|\/manage\/|\/admin|\/api\//i);
});

test("approved-product sitemap HEAD keeps XML media type and returns no body", async () => {
  const request=new Request("https://discover.nexaurenstory.com/sitemap-products-1.xml",{method:"HEAD"});
  const response=await handleDirectoryRequest(request,{
    DB:approvedProductsDatabase(),
    DIRECTORY_CANONICAL_ORIGIN:"https://discover.nexaurenstory.com"
  });
  assert.equal(response.status,200);
  assert.match(response.headers.get("content-type")||"",/^application\/xml\s*;\s*charset=utf-8$/i);
  assert.equal(await response.text(),"");
});
