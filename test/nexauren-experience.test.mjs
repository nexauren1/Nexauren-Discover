import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const index=readFileSync(new URL("../site/index.html",import.meta.url),"utf8");
const app=readFileSync(new URL("../site/js/app.js",import.meta.url),"utf8");
const css=readFileSync(new URL("../site/css/nexauren-experience.css",import.meta.url),"utf8");
test("new experience layer loads after the existing UI and supports both themes",()=>{
 const old=index.indexOf("/css/discover-identity.css"),fresh=index.indexOf("/css/nexauren-experience.css");
 assert.ok(old>=0&&fresh>old);
 for(const token of ["--page:#F4F7FC","--primary:#286BEE",":root[data-theme=\"dark\"]",".bottom-nav",".follow-button",".discover-card"])assert.ok(css.includes(token),token);
 assert.equal((css.match(/{/g)||[]).length,(css.match(/}/g)||[]).length);
});
test("English SEO is synchronized for public and private routes",()=>{
 for(const token of ["function syncRouteSeo()","Discover ideas, creative projects, apps, websites and independent creators.","noindex,nofollow","seo_title_en","seo_description_en","meta[property=\"og:locale\"]","meta[name=\"twitter:description\"]","pageMarkup=pageContent();syncRouteSeo()"])assert.ok(app.includes(token),token);
 assert.match(index,/<html lang="en"/);assert.match(index,/application\/ld\+json/);assert.match(index,/<meta name="robots" content="index,follow/);
});
test("personal workspaces are not indexed by search engines",()=>{
 const block=app.slice(app.indexOf("function syncRouteSeo()"),app.indexOf("function renderToast()"));
 assert.match(block,/\["saved","profile","following","studio","editor","admin"\]/);assert.match(block,/noindex,nofollow/);
});
