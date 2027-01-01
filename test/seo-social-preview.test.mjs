import test from "node:test";
import assert from "node:assert/strict";
import {
  handleSitemapRoute,
  getProductSlug,
  legacyProductSlug,
  renderProductForCrawler,
  applyProductMetadata,
  applySiteMetadata,
  injectProductPrerender,
  isSocialCrawler,
  findLegacyProductDestination
} from "../worker/seo.js";

const product = {
  slug: "sample-product",
  website_name: "Sample Product",
  website_url: "https://example.com/product",
  category_slug: "tools-software",
  description: "A useful product description with enough detail to explain the main purpose.",
  tagline: "A practical tool for everyday work",
  short_description: "A useful product description with enough detail to explain the main purpose.",
  long_description: "A longer product description that explains what it does, who it helps, and how visitors can use it.",
  language_code: "en",
  image_url: "https://cdn.example.com/sample-product.png",
  favicon_url: null,
  features_json: '["Fast workflow","Simple interface"]',
  tags_json: '["productivity","online tool"]'
};

function fakeDatabase() {
  return {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() { return { total: 2 }; },
        async all() {
          if (sql.includes("directory_categories")) {
            return { results: [{ slug: "tools-software" }, { slug: "business-services" }] };
          }
          if (sql.includes("SELECT slug,COALESCE(updated_at,published_at)")) {
            return { results: [
              { slug: "sample-product", lastmod: "2027-01-01 10:00:00", image_url: "https://cdn.example.com/sample.png" },
              { slug: "another-product", lastmod: "2026-12-30", image_url: null }
            ] };
          }
          return { results: [] };
        }
      };
    }
  };
}

test("product and legacy route parsers accept canonical slugs only", () => {
  assert.equal(getProductSlug("/item/sample-product/"), "sample-product");
  assert.equal(getProductSlug("/item/sample-product"), "sample-product");
  assert.equal(getProductSlug("/item/not valid/"), null);
  assert.equal(legacyProductSlug("/website/sample-product"), "sample-product");
  assert.equal(legacyProductSlug("/website/sample-product/"), "sample-product");
  assert.equal(legacyProductSlug("/website/invalid%2Fslug"), null);
});

test("legacy URLs resolve to the canonical product path", async () => {
  const calls = [];
  const env = {
    DB: {
      prepare(sql) {
        return {
          bind(slug) { calls.push({ sql, slug }); return this; },
          async first() { return { slug: "sample-product", status: "published", category_slug: "tools-software" }; }
        };
      }
    }
  };
  assert.equal(await findLegacyProductDestination(env, "sample-product"), "/item/sample-product/");
  assert.equal(calls.length, 1);
});

test("product SEO sets unique title, description, canonical, Open Graph, Twitter and JSON-LD", () => {
  const shell = '<!doctype html><html lang="en"><head><title>Generic title</title><meta name="description" content="Generic description"><meta name="robots" content="noindex,nofollow"></head><body><div id="app"></div></body></html>';
  const html = applyProductMetadata(shell, product, "https://discover.nexaurenstory.com/item/sample-product/");
  assert.match(html, /<title>Sample Product \| Nexauren Discover<\/title>/);
  assert.match(html, /name="description" content="A useful product description/);
  assert.match(html, /name="robots" content="index,follow,max-image-preview:large"/);
  assert.match(html, /property="og:title" content="Sample Product \| Nexauren Discover"/);
  assert.match(html, /property="og:description" content="A useful product description/);
  assert.match(html, /property="og:image" content="https:\/\/cdn\.example\.com\/sample-product\.png"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /name="twitter:image" content="https:\/\/cdn\.example\.com\/sample-product\.png"/);
  assert.match(html, /rel="canonical" href="https:\/\/discover\.nexaurenstory\.com\/item\/sample-product\/"/);
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /"@type":"WebPage"/);
  assert.doesNotMatch(html, /Generic description/);
});

test("crawler product markup has one H1, structured H2 sections and related internal links", () => {
  const related = [{ slug: "related-product", website_name: "Related Product", short_description: "Another useful tool." }];
  const html = renderProductForCrawler(product, related);
  assert.equal((html.match(/<h1>/g) || []).length, 1);
  assert.match(html, /<h1>Sample Product<\/h1>/);
  assert.match(html, /<h2>About this discovery<\/h2>/);
  assert.match(html, /<h2>What it offers<\/h2>/);
  assert.match(html, /href="\/item\/related-product\/"/);
  assert.match(html, /href="\/category\/tools-software\/"/);
  assert.match(html, /href="\/explore\/"/);
});

test("social crawler detection covers search engines and common share previews", () => {
  assert.equal(isSocialCrawler("Googlebot"), true);
  assert.equal(isSocialCrawler("facebookexternalhit/1.1"), true);
  assert.equal(isSocialCrawler("WhatsApp/2.0"), true);
  assert.equal(isSocialCrawler("Twitterbot"), true);
  assert.equal(isSocialCrawler("Mozilla/5.0 Chrome/120"), false);
});

test("product prerender is inserted only into the app content region", () => {
  const shell = '<html><head><script src="/js/app.js"></script></head><body><div id="app"><p>Loading</p></div></body></html>';
  const html = injectProductPrerender(shell, "<main><h1>Sample Product</h1></main>");
  assert.match(html, /<div id="app"><main><h1>Sample Product<\/h1><\/main><\/div>/);
  assert.match(html, /<script src="\/js\/app\.js"><\/script>/);
});

test("site metadata supplies a working fallback social preview while private pages stay noindex", () => {
  const shell = '<html lang="en"><head><title>Old</title><meta name="robots" content="noindex,nofollow"></head><body></body></html>';
  const publicHtml = applySiteMetadata(shell, "https://discover.nexaurenstory.com/explore/", false);
  assert.match(publicHtml, /property="og:image" content="https:\/\/discover\.nexaurenstory\.com\/favicon-512x512\.png"/);
  assert.match(publicHtml, /property="og:image:width" content="512"/);
  assert.match(publicHtml, /property="og:image:height" content="512"/);
  assert.match(publicHtml, /property="og:image:type" content="image\/png"/);
  assert.match(publicHtml, /name="twitter:image" content="https:\/\/discover\.nexaurenstory\.com\/favicon-512x512\.png"/);
  assert.match(publicHtml, /name="twitter:card" content="summary_large_image"/);
  assert.match(publicHtml, /rel="canonical" href="https:\/\/discover\.nexaurenstory\.com\/explore\/"/);
  const privateHtml = applySiteMetadata(shell, "https://discover.nexaurenstory.com/studio/", true);
  assert.match(privateHtml, /name="robots" content="noindex,nofollow"/);
  assert.doesNotMatch(privateHtml, /property="og:image"/);
});

test("robots and all sitemap routes return the correct document types and current product paths", async () => {
  const env = { DB: fakeDatabase() };
  const robots = await handleSitemapRoute(new Request("https://discover.nexaurenstory.com/robots.txt"), env, "/robots.txt");
  assert.match(robots.headers.get("content-type"), /text\/plain/);
  assert.match(await robots.text(), /Sitemap: https:\/\/discover\.nexaurenstory\.com\/sitemap\.xml/);

  const index = await handleSitemapRoute(new Request("https://discover.nexaurenstory.com/sitemap.xml"), env, "/sitemap.xml");
  assert.match(index.headers.get("content-type"), /application\/xml/);
  const indexXml = await index.text();
  assert.match(indexXml, /sitemap-products-1\.xml/);
  assert.doesNotMatch(indexXml, /<!doctype html/i);

  const staticMap = await handleSitemapRoute(new Request("https://discover.nexaurenstory.com/sitemap-static.xml"), env, "/sitemap-static.xml");
  const staticXml = await staticMap.text();
  assert.match(staticXml, /\/explore\//);
  assert.match(staticXml, /\/category\/tools-software\//);
  assert.doesNotMatch(staticXml, /\/website\//);

  const products = await handleSitemapRoute(new Request("https://discover.nexaurenstory.com/sitemap-products-1.xml"), env, "/sitemap-products-1.xml");
  const productsXml = await products.text();
  assert.match(productsXml, /\/item\/sample-product\//);
  assert.match(productsXml, /\/item\/another-product\//);
  assert.match(productsXml, /image:image/);
  assert.doesNotMatch(productsXml, /\/website\//);

  const head = await handleSitemapRoute(new Request("https://discover.nexaurenstory.com/sitemap-products-1.xml", { method: "HEAD" }), env, "/sitemap-products-1.xml");
  assert.equal(await head.text(), "");
  assert.match(head.headers.get("content-type"), /application\/xml/);
});
