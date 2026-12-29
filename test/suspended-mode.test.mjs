import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../worker/index.js";

const site="https://discover.nexaurenstory.com";
const shell='<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Nexauren Discover</title><meta name="robots" content="index,follow"><link rel="canonical" href="'+site+'/"></head><body><main id="app"><!--APP_CONTENT--></main></body></html>';

function makeEnv(overrides={}) {
  const DB={
    prepare(sql) {
      return {
        values:[],
        bind(...values){this.values=values;return this;},
        async first(){return null;},
        async all(){return {results:[]};},
        async run(){return {success:true};}
      };
    },
    async batch(){return [];},
    async exec(){return {success:true};}
  };
  return {
    DIRECTORY_V1:"true",
    DIRECTORY_ROBOTS:"index,follow,max-image-preview:large",
    DIRECTORY_CANONICAL_ORIGIN:site,
    DB,
    ASSETS:{async fetch(){return new Response(shell,{headers:{"content-type":"text/html; charset=utf-8"}});}},
    ...overrides
  };
}
async function request(path,env=makeEnv(),options={}) {
  return worker.fetch(new Request(site+path,options),env);
}

test("production config enables the public catalogue and existing production Worker",()=>{
  const config=JSON.parse(readFileSync(new URL("../wrangler.production.jsonc",import.meta.url),"utf8"));
  assert.equal(config.name,"discover-prod");
  assert.equal(config.assets?.directory,"./directory-site");
  assert.equal(config.vars?.DIRECTORY_V1,"true");
  assert.equal(config.vars?.DIRECTORY_CANONICAL_ORIGIN,site);
  assert.equal(config.vars?.DISCOVER_SUSPENDED,"false");
  assert.deepEqual(config.routes,[{pattern:"discover.nexaurenstory.com",custom_domain:true}]);
  assert.ok(config.triggers?.crons?.includes("3 7 * * *"));
  assert.ok(config.triggers?.crons?.includes("*/5 * * * *"));
  assert.ok(config.secrets?.required?.includes("RESEND_API_KEY"));
});

test("homepage exposes the public catalogue, categories, search and new discoveries",async()=>{
  const response=await request("/");
  const html=await response.text();
  assert.equal(response.status,200);
  for(const phrase of ["Find the right tool.","Make your next move.","Worth a closer look.","Fresh discoveries.","directory-search","EDITOR’S SELECTION"])assert.ok(html.includes(phrase),phrase);
  assert.match(html,/href=["']\/categories["']/i);
  assert.match(html,/href=["']\/submit["']/i);
  assert.match(html,/<html lang=["']en["']/i);
});

test("public catalogue API and category pages are enabled",async()=>{
  const categoriesResponse=await request("/api/v2/directory/categories");
  const categories=await categoriesResponse.json();
  assert.equal(categoriesResponse.status,200);
  assert.equal(categories.categories.length,10);
  assert.ok(categories.categories.some(item=>item.slug==="ideas-inspiration"));
  assert.equal(Object.hasOwn(categories,"total"),false);
  assert.ok(categories.categories.every(item=>!Object.hasOwn(item,"count")),"public category API must not expose product counts");

  const sitesResponse=await request("/api/v2/directory/sites?limit=10");
  const sites=await sitesResponse.json();
  assert.equal(sitesResponse.status,200);
  assert.deepEqual(sites.items,[]);
  assert.equal(Object.hasOwn(sites,"total"),false,"public search API must not expose the catalogue inventory total");
  assert.equal(sites.next_offset,null);

  for(const path of ["/categories","/category/tools-software","/category/ideas-inspiration"]) {
    const response=await request(path);
    const html=await response.text();
    assert.equal(response.status,200,path);
    assert.match(html,/Nexauren Discover/);
    assert.match(html,/canonical/);
  }
});

test("submission page collects website, contact email and editorial authorisation",async()=>{
  const response=await request("/submit");
  const html=await response.text();
  assert.equal(response.status,200);
  for(const field of ['name="website_url"','name="contact_email"','name="confirmation"'])assert.ok(html.includes(field),field);
  for(const field of ['name="website_name"','name="category"','name="short_description"','name="long_description"','name="tags"'])assert.ok(!html.includes(field),field);
  assert.match(html,/No account is required/);
  assert.match(html,/single confirmation email if it goes live/i);
  assert.doesNotMatch(html,/private draft.*approval reminder|approval reminder.*page links/i);
});

test("legacy owner approval pages remain private and non-cacheable",async()=>{
  const response=await request("/review/invalid-token");
  const html=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.equal(response.headers.get("referrer-policy"),"no-referrer");
  assert.match(html,/This draft link is unavailable/);
});

test("legacy owner edit pages remain private and non-cacheable",async()=>{
  const response=await request("/manage/invalid-token");
  const html=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.equal(response.headers.get("referrer-policy"),"no-referrer");
  assert.match(html,/This edit link is unavailable/);
});

test("robots and sitemap expose public pages while blocking private workflows and MCP",async()=>{
  const robots=await request("/robots.txt");
  const robotsText=await robots.text();
  assert.equal(robots.status,200);
  assert.match(robotsText,/Allow: \/\n/);
  assert.match(robotsText,/Disallow: \/api\//);
  assert.match(robotsText,/Disallow: \/mcp/);
  assert.match(robotsText,/Disallow: \/admin/);
  assert.match(robotsText,/Disallow: \/review\//);
  assert.match(robotsText,/Disallow: \/manage\//);
  assert.match(robotsText,/Sitemap: https:\/\/discover\.nexaurenstory\.com\/sitemap\.xml/);

  const sitemap=await request("/sitemap.xml");
  const sitemapText=await sitemap.text();
  assert.equal(sitemap.status,200);
  assert.match(sitemapText,/<sitemapindex/);
  assert.ok(sitemapText.includes(site+"/sitemap-static.xml"));

  const staticSitemap=await request("/sitemap-static.xml");
  const staticSitemapText=await staticSitemap.text();
  assert.equal(staticSitemap.status,200);
  for(const path of ["/","/categories","/submit","/about","/privacy","/terms"])assert.ok(staticSitemapText.includes(site+path),path);
  assert.ok(staticSitemapText.includes(site+"/category/marketplace"),"Marketplace category is discoverable in the sitemap");
  assert.doesNotMatch(staticSitemapText,/\/website\/|\/review\/|\/manage\/|\/admin/);
});

test("legacy catalogue links are retired instead of redirecting to public products",async()=>{
  const response=await request("/discovery/free-image-compressor");
  assert.equal(response.status,410);
  assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
});

test("health endpoint reports the public editorial catalogue mode",async()=>{
  const response=await request("/api/v2/directory/health");
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.ok,true);
  assert.equal(body.service,"nexauren-directory");
  assert.equal(body.mode,"public-catalog-editorial");
  assert.equal("published_sites" in body,false);
});

test("daily schedule keeps the activity digest and no longer runs owner reminders",async()=>{
  const env=makeEnv();
  await worker.scheduled({cron:"3 7 * * *"},env);
  const workerSource=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
  assert.ok(workerSource.includes("queueDirectoryDailyDigest(env)"));
  assert.doesNotMatch(workerSource,/runDirectoryOwnerReminders/);
});

test("editorial publishing replaces owner approvals and sends confirmation only after publication",()=>{
  const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
  const workerSource=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
  const translation=readFileSync(new URL("../worker/directory/translation.js",import.meta.url),"utf8");
  assert.ok(api.includes('reason:"owner_approval_flow_disabled"'));
  assert.ok(api.includes("discover-publication-confirmation-"));
  assert.ok(api.includes('receipt_email_status=\'not_sent\''));
  assert.ok(api.includes("owner_approval_disabled"));
  assert.ok(api.includes("owner_review_disabled"));
  assert.ok(api.includes("owner_email=NULL"));
  assert.match(api,/status='published',category_slug=/);
  assert.ok(workerSource.includes("handleDiscoverMcpRequest"));
  assert.ok(translation.includes("preserveParagraphs"));
});

test("MCP endpoint is private and routed on the production Worker",()=>{
  const api=readFileSync(new URL("../worker/directory/mcp.js",import.meta.url),"utf8");
  const workerSource=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
  for(const tool of ["search_websites","search_catalogue","list_submissions","create_listing_preview","edit_listing_preview","publish_listing","decline_listing"])assert.ok(api.includes(tool),tool);
  assert.ok(api.includes("DISCOVER_MCP_API_KEY"));
  assert.match(workerSource,/url\.pathname === ["']\/mcp["']/);
});

test("publication migration reactivates categories without deleting existing catalogue rows",()=>{
  const migration=readFileSync(new URL("../migrations/production-directory/0013_reactivate_catalog.sql",import.meta.url),"utf8");
  assert.match(migration,/UPDATE directory_categories[\s\S]*is_active = 1/);
  assert.match(migration,/Ideas & Inspiration/);
  assert.doesNotMatch(migration,/DELETE FROM|DROP TABLE|TRUNCATE/i);
});
