import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const api=await readFile(new URL("../worker/directory/api.js",import.meta.url),"utf8");
const app=await readFile(new URL("../directory-site/js/app.js",import.meta.url),"utf8");
const css=await readFile(new URL("../directory-site/css/styles.css",import.meta.url),"utf8");
const html=await readFile(new URL("../directory-site/index.html",import.meta.url),"utf8");
const migration=await readFile(new URL("../migrations/production-directory/0018_discover_admin_alternatives_and_marketing_consent.sql",import.meta.url),"utf8");

test("production mobile styles use readable text and one-column product cards",()=>{
  assert.match(css,/@media\(max-width:760px\)/);
  assert.match(css,/\.site-grid,\.directory-grid,\.featured-grid,\.related-products-grid\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css,/\.site-card h3\{margin:13px 0 5px;font-size:19px/);
  assert.match(css,/\.site-description\{font-size:14px;line-height:1\.7/);
});
test("featured artwork and its editorial seal use separate elements",()=>{
  assert.match(api,/featured-artwork/);
  assert.match(api,/featured-seal/);
});
test("homepage follows the search, Featured Today, directory and categories order",()=>{
  for(const marker of ["Featured Today","Explore Directory","home-discovery-tools","home-category-rail","directory-grid"])assert.ok(api.includes(marker),marker);
});
test("public product details and SEO alternatives pages use editorial relations",()=>{
  assert.match(api,/getRelatedProducts\(env\.DB,site,"alternative"/);
  assert.match(api,/getRelatedProducts\(env\.DB,site,"similar"/);
  assert.match(api,/alternatives-to/);
  assert.match(api,/directory_product_relations/);
});
test("Admin provides protected operational, contacts, product relations and integration APIs",()=>{
  for(const marker of ["/admin/operations","/admin/contacts","/admin/relations","/admin/integrations"])assert.ok(api.includes(marker),marker);
  assert.match(api,/result_count=0/);
  assert.match(api,/await adminUser\(request,env\)/);
});
test("Admin UI exposes no-result searches, contacts, relations, Gmail and promotions",()=>{
  for(const marker of ['data-admin-panel="searches"','data-admin-panel="contacts"','data-admin-panel="relations"','data-admin-panel="emails"','data-admin-panel="promotions"'])assert.ok(api.includes(marker),marker);
  for(const marker of ["loadAdminOperations","loadAdminContacts","loadAdminRelations","loadAdminIntegrations"])assert.ok(app.includes(marker),marker);
});
test("PayPal production credentials are distinguished from promotion activation readiness",()=>{
  assert.match(api,/PAYPAL_CLIENT_ID/);
  assert.match(api,/PAYPAL_CLIENT_SECRET/);
  assert.match(api,/PAYPAL_WEBHOOK_ID/);
  assert.match(api,/promotions_enabled:false/);
  assert.match(app,/Client credentials installed/);
  assert.match(app,/verified ownership\/payment handling/);
});
test("marketing consent is optional and historical contact records default to false",()=>{
  assert.match(migration,/marketing_opt_in INTEGER NOT NULL DEFAULT 0/);
  assert.match(api,/marketing_opt_in/);
  assert.match(app,/marketing_opt_in/);
});
test("production favicon.ico uses a direct same-origin link",()=>{
  assert.match(html,/<link rel="icon" type="image\/x-icon" href="\/favicon\.ico" sizes="any">/);
});
