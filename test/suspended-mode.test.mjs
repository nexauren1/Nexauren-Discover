import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../worker/index.js";

const site="https://discover.nexaurenstory.com";
const shell='<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Nexauren Discover</title><meta name="robots" content="index,follow"><link rel="canonical" href="'+site+'/"></head><body><main id="app"><!--APP_CONTENT--></main></body></html>';
const listings=[
  {slug:"free-image-compressor",lastmod:"2026-12-10",category_slug:"tools-software"},
  {slug:"image-tools-android",lastmod:"2026-12-07",category_slug:"apps-games"},
  {slug:"make-digital-work-flow-one-workspace-107-useful-b16373",lastmod:"2026-12-25",category_slug:"tools-software"},
  {slug:"free-business-tools-better-business-decisions-2573af",lastmod:"2026-12-25",category_slug:"business-services"}
];
const categories=[
  {category_slug:"tools-software",total:2},
  {category_slug:"apps-games",total:1},
  {category_slug:"business-services",total:1}
];

function makeEnv(overrides={}) {
  const DB={
    prepare(sql) {
      const query={
        values:[],
        bind(...values){this.values=values;return this;},
        async first(){return sql.includes("owner_approval_token_hash")?null:{total:listings.length};},
        async all(){
          if(sql.includes("GROUP BY category_slug"))return {results:categories};
          if(sql.includes("directory_sites"))return {results:listings};
          return {results:[]};
        }
      };
      return query;
    }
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

test("production config serves the English public directory and additive migrations",()=>{
  const config=JSON.parse(readFileSync(new URL("../wrangler.production.jsonc",import.meta.url),"utf8"));
  assert.equal(config.name,"discover-prod");
  assert.equal(config.assets?.directory,"./directory-site");
  assert.equal(config.vars?.DIRECTORY_V1,"true");
  assert.equal(config.vars?.DIRECTORY_CANONICAL_ORIGIN,site);
  assert.equal(config.vars?.DISCOVER_SUSPENDED,"false");
  assert.deepEqual(config.routes,[{pattern:"discover.nexaurenstory.com",custom_domain:true}]);
  const productionSyncScript=readFileSync(new URL("../scripts/sync-d1-binding.mjs",import.meta.url),"utf8");
  assert.ok(productionSyncScript.includes('migrations_dir: "migrations/production-directory"'));
  assert.ok(config.secrets?.required?.includes("RESEND_API_KEY"));
});

test("the production directory health endpoint is public and reports imported listings",async()=>{
  const response=await request("/api/v2/directory/health");
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.ok,true);
  assert.equal(body.service,"nexauren-directory");
  assert.equal(body.published_sites,4);
  assert.doesNotMatch(response.headers.get("x-robots-tag")||"",/noindex/);
});

test("robots.txt allows the directory, excludes private routes and references the sitemap",async()=>{
  const response=await request("/robots.txt");
  const body=await response.text();
  assert.equal(response.status,200);
  assert.match(body,/User-agent: \*/);
  assert.match(body,/Allow: \//);
  assert.match(body,/Disallow: \/api\//);
  assert.match(body,/Disallow: \/admin/);
  assert.match(body,/Disallow: \/review\//);
  assert.match(body,/Sitemap: https:\/\/discover\.nexaurenstory\.com\/sitemap\.xml/);
});

test("the production sitemap includes all four public listings",async()=>{
  const response=await request("/sitemap.xml");
  const body=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get("content-type")||"",/application\/xml/);
  for(const item of listings)assert.ok(body.includes(site+"/website/"+item.slug),item.slug+" is missing from sitemap");
  assert.match(body,/\/category\/tools-software/);
  assert.match(body,/\/category\/business-services/);
});

test("old public product URLs redirect permanently to the new directory slugs",async()=>{
  const cases=[
    ["/discovery/free-image-compressor","/website/free-image-compressor"],
    ["/discovery/image-tools-for-android-edit-resize-and-convert--774cb173","/website/image-tools-android"]
  ];
  for(const [oldPath,newPath] of cases){
    const response=await request(oldPath);
    assert.equal(response.status,301);
    assert.equal(response.headers.get("location"),site+newPath);
  }
});

test("administrator pages are excluded from search indexing",async()=>{
  const response=await request("/admin");
  const html=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
  assert.match(html,/id="admin-dashboard"/);
});

test("private owner review links are never indexable",async()=>{
  const response=await request("/review/expired-or-invalid-token");
  const html=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get("x-robots-tag")||"",/noindex,nofollow/);
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
  assert.match(html,/This preview link is unavailable/);
});

test("scheduled legacy cleanup does not run while the directory Worker is active",async()=>{
  let databaseAccessed=false;
  const DB=new Proxy({},{
    get(){databaseAccessed=true;throw new Error("Directory mode must not execute legacy cleanup jobs.");}
  });
  await worker.scheduled({}, {DIRECTORY_V1:"true",DB});
  assert.equal(databaseAccessed,false);
});
