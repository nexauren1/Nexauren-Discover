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
    async batch(){return [];}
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

test("production config enables the submission-first site and uses the existing production Worker",()=>{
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

test("homepage explains submit, private draft, owner approval and sharing without a catalogue",async()=>{
  const response=await request("/");
  const html=await response.text();
  assert.equal(response.status,200);
  for(const phrase of ["Submit your product","Review your private draft","Approve, publish and share","No account required"])assert.ok(html.includes(phrase),phrase);
  assert.doesNotMatch(html,/Browse categories|New discoveries|Explore the directory|site-card|category-grid/i);
  assert.doesNotMatch(html,/href=["']\/categories|href=["']\/category\//i);
  assert.match(html,/<html lang=["']en["']/i);
});

test("public category and catalogue APIs are intentionally disabled",async()=>{
  for(const path of ["/api/v2/directory/categories","/api/v2/directory/sites?limit=10"]) {
    const response=await request(path);
    const body=await response.json();
    assert.equal(response.status,410,path);
    assert.equal(body.error,"public_catalog_disabled");
  }
  for(const path of ["/categories","/category/tools-software"]) {
    const response=await request(path);
    assert.equal(response.status,410,path);
    assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
  }
});

test("submission page collects only website, owner email and authorisation",async()=>{
  const response=await request("/submit");
  const html=await response.text();
  assert.equal(response.status,200);
  for(const field of ['name="website_url"','name="contact_email"','name="confirmation"'])assert.ok(html.includes(field),field);
  for(const field of ['name="website_name"','name="category"','name="short_description"','name="long_description"','name="tags"'])assert.ok(!html.includes(field),field);
  assert.match(html,/No account is required/);
  assert.match(html,/not published until you approve/i);
});

test("private owner approval pages are noindex and non-cacheable",async()=>{
  const response=await request("/review/invalid-token");
  const html=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.equal(response.headers.get("referrer-policy"),"no-referrer");
  assert.match(html,/This draft link is unavailable/);
});

test("private owner edit pages are noindex and non-cacheable",async()=>{
  const response=await request("/manage/invalid-token");
  const html=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.equal(response.headers.get("referrer-policy"),"no-referrer");
  assert.match(html,/This edit link is unavailable/);
});

test("robots and sitemap expose only public static pages and block private workflows",async()=>{
  const robots=await request("/robots.txt");
  const robotsText=await robots.text();
  assert.equal(robots.status,200);
  assert.match(robotsText,/Allow: \/\n/);
  assert.match(robotsText,/Disallow: \/api\//);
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
  for(const path of ["/","/submit","/about","/privacy","/terms"])assert.ok(staticSitemapText.includes(site+path),path);
  assert.doesNotMatch(staticSitemapText,/\/website\/|\/category\//);
  assert.doesNotMatch(sitemapText,/\/website\/|\/category\//);
});

test("legacy catalogue links are retired instead of redirecting to public products",async()=>{
  const response=await request("/discovery/free-image-compressor");
  assert.equal(response.status,410);
  assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
});

test("health endpoint reports submission-first mode, not a public catalogue count",async()=>{
  const response=await request("/api/v2/directory/health");
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.ok,true);
  assert.equal(body.service,"nexauren-directory");
  assert.equal(body.mode,"submission-first");
  assert.equal("published_sites" in body,false);
});

test("daily scheduled execution runs only private owner reminders while directory mode is enabled",async()=>{
  let queries=[];
  const DB={
    prepare(sql){queries.push(sql);return {async all(){return {results:[]};},bind(){return this;}};}
  };
  await worker.scheduled({cron:"3 7 * * *"}, {DIRECTORY_V1:"true",DB,RESEND_API_KEY:"test"});
  assert.equal(queries.length,1);
  assert.match(queries[0],/owner_approval_status='awaiting_owner'/);
  assert.doesNotMatch(queries.join(" "),/DELETE FROM discover_search_interests|discover_imagekit_cleanup_queue/);
});

test("owner approval, reminder token and private edit workflows are implemented",()=>{
  const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
  const translation=readFileSync(new URL("../worker/directory/translation.js",import.meta.url),"utf8");
  assert.ok(api.includes("owner_reminder_token_hash"));
  assert.ok(api.includes("owner_reminder_sent_at"));
  assert.ok(api.includes("owner_edit_token_hash"));
  assert.ok(api.includes("runDirectoryOwnerReminders"));
  assert.ok(api.includes("datetime('now','+48 hours')"));
  assert.ok(api.includes("owner_edit_expires_at"));
  assert.ok(api.includes("descriptionHtml(row.long_description"));
  assert.ok(translation.includes("preserveParagraphs"));
});
