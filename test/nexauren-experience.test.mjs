import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const index=readFileSync(new URL("../site/index.html",import.meta.url),"utf8");
const app=readFileSync(new URL("../site/js/app.js",import.meta.url),"utf8");
const css=readFileSync(new URL("../site/css/styles.css",import.meta.url),"utf8");
test("English SEO is route-aware and excludes private workspaces",()=>{
 for(const token of ["function syncRouteSeo()","Discover ideas, creative projects, apps, websites and independent creators.","noindex,nofollow","seo_title_en","seo_description_en","meta[property=\"og:locale\"]","meta[name=\"twitter:description\"]","pageMarkup=pageContent();syncRouteSeo()"])assert.ok(app.includes(token),token);
 assert.match(index,/<html lang="en"/);assert.match(index,/application\/ld\+json/);assert.match(index,/<meta name="robots" content="index,follow/);
 const start=app.indexOf("function syncRouteSeo()"),end=app.indexOf("function renderToast()");
 const seo=app.slice(start,end);
 assert.match(seo,/\["saved","profile","following","studio","editor","admin"\]/);
 assert.match(seo,/noindex,nofollow/);
});
test("single visual asset contains both themes and the experience components",()=>{
 for(const token of ["--page:#F4F7FC","--primary:#286BEE",":root[data-theme=\"dark\"]",".hero",".public-creator-hero",".studio-hero",".editor-hero",".bottom-nav"])assert.ok(css.includes(token),token);
});
