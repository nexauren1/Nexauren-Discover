import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleDirectoryRequest } from "../worker/directory/api.js";

const source=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
const mcp=readFileSync(new URL("../worker/directory/mcp.js",import.meta.url),"utf8");
const migration=readFileSync(new URL("../migrations/production-directory/0015_marketplace_category.sql",import.meta.url),"utf8");

function editorialText(){
  const sentences=[
    "This independent editorial overview explains the product's main purpose and the kind of person or team who may benefit from it.",
    "It describes practical use cases rather than repeating marketing language, and it separates confirmed capabilities from details that readers should verify.",
    "Before choosing the service, compare its workflow with the way you currently work, the file formats or platforms you rely on, and the level of control you need.",
    "The most useful evaluation starts with one realistic task, checks the output, and records any restrictions that affect everyday use.",
    "Pricing, feature availability, data handling and regional support can change, so readers should confirm current terms with the official provider before making a decision."
  ];
  return Array.from({length:9},(_,i)=>sentences[i%sentences.length]).join(" ");
}

function makeDb(){
  const row={
    id:"nxd-20261229-016",
    slug:"payhip-016",
    website_name:"Payhip",
    category_slug:"business-services",
    description:"Old summary about selling digital products.",
    tagline:"Old tagline for this listing",
    short_description:"Old summary about selling digital products and online courses.",
    long_description:"Old copied description.",
    tags_json:"[]",
    features_json:"[]",
    platforms_json:'["Web"]',
    pricing_model:"freemium",
    source_submission_id:null,
    status:"published"
  };
  const writes=[];
  return {
    writes,
    prepare(sql){
      let values=[];
      return {
        bind(...args){values=args;return this;},
        async first(){
          if(sql.includes("FROM directory_sites WHERE id=? AND status='published'"))return row;
          return null;
        },
        async run(){writes.push({sql,values});return {success:true};}
      };
    },
    async batch(statements){
      for(const statement of statements)await statement.run();
      return {success:true};
    }
  };
}

test("Marketplace is a first-class active directory category",()=>{
  assert.match(source,/\["marketplace","Marketplace"/);
  assert.match(migration,/INSERT OR IGNORE INTO directory_categories/);
  assert.match(migration,/'marketplace'/);
  assert.match(mcp,/edit_published_listing/);
});

test("static sitemap is generated from active categories, including Marketplace",()=>{
  assert.match(source,/categories\.map\(item=>\"\/category\/\"\+encodeURIComponent\(item\.slug\)\)/);
});

test("published listing editor preserves the URL and requires 150–300 words",async()=>{
  const DB=makeDb();
  const response=await handleDirectoryRequest(new Request("https://discover.nexaurenstory.com/api/v2/directory/admin/sites/nxd-20261229-016",{
    method:"PATCH",
    headers:{authorization:"Bearer test-service-key","content-type":"application/json"},
    body:JSON.stringify({
      website_name:"Payhip",
      tagline:"Sell digital downloads and online courses",
      short_description:"A storefront platform for creators selling downloads, courses, memberships and services.",
      long_description:editorialText(),
      category_slug:"marketplace",
      pricing_model:"freemium",
      tags:["digital product marketplace","creator storefronts","online courses","digital downloads"],
      features:["Digital product checkout","Course and membership sales","Storefront pages","Discount and promotion controls"],
      platforms:["Web"]
    })
  }),{DB,DISCOVER_MCP_API_KEY:"test-service-key",DIRECTORY_CANONICAL_ORIGIN:"https://discover.nexaurenstory.com"});
  const body=await response.json();
  assert.equal(response.status,200,JSON.stringify(body));
  assert.equal(body.ok,true);
  assert.equal(body.slug,"payhip-016");
  assert.equal(body.category_slug,"marketplace");
  assert.ok(body.word_count>=150&&body.word_count<=300);
  assert.equal(DB.writes.length,1);
  assert.match(DB.writes[0].sql,/UPDATE directory_sites SET/);
  assert.doesNotMatch(DB.writes[0].sql,/SET\s+slug\s*=/i,"published URL slug must not change");
});

test("published listing editor rejects short or scraped-only descriptions before writing",async()=>{
  const DB=makeDb();
  const response=await handleDirectoryRequest(new Request("https://discover.nexaurenstory.com/api/v2/directory/admin/sites/nxd-20261229-016",{
    method:"PATCH",
    headers:{authorization:"Bearer test-service-key","content-type":"application/json"},
    body:JSON.stringify({
      website_name:"Payhip",
      tagline:"Sell digital products online",
      short_description:"A storefront platform for creators selling digital products.",
      long_description:"A very short description copied from a homepage.",
      category_slug:"marketplace",
      pricing_model:"freemium"
    })
  }),{DB,DISCOVER_MCP_API_KEY:"test-service-key",DIRECTORY_CANONICAL_ORIGIN:"https://discover.nexaurenstory.com"});
  const body=await response.json();
  assert.equal(response.status,422);
  assert.equal(body.error,"editorial_length_required");
  assert.equal(DB.writes.length,0);
});

test("pending preview edits do not read published-only highlight state before publishing",()=>{
  const start=source.indexOf("const editMatch=path.match");
  const end=source.indexOf("const publishedEditMatch",start);
  assert.ok(start>=0&&end>start,"pending edit route must exist");
  const pendingEditRoute=source.slice(start,end);
  assert.doesNotMatch(pendingEditRoute,/isFeatured/);
  assert.match(pendingEditRoute,/UPDATE directory_submissions SET/);
  assert.match(source,/const publishMatch=path\\.match/);
});
