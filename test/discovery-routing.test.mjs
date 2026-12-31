import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const app=readFileSync(new URL("../site/js/app.js",import.meta.url),"utf8");
function section(startToken,endToken){
 const start=app.indexOf(startToken);
 assert.ok(start>=0,"missing "+startToken);
 const end=app.indexOf(endToken,start);
 assert.ok(end>=0,"missing boundary "+endToken);
 return app.slice(start,end);
}
test("opening a discovery uses SPA history and never reloads the document",()=>{
 const open=section("async function loadDetail(","async function loadFollowing(reset=true){");
 assert.match(open,/history\.pushState/);
 assert.doesNotMatch(open,/location\.href\s*=/);
 assert.doesNotMatch(open,/location\.replace\(/);
});
test("refreshing a discovery URL begins on the detail loading state",()=>{
 const boot=section("function boot(){","boot();");
 assert.ok(boot.indexOf("state.page=initialPage")<boot.indexOf("render();"));
 assert.match(boot,/if\(direct\)\{\s*state\.detailSlug=direct;\s*state\.detailLoading=true;/);
 assert.match(boot,/if\(direct\)await loadDetail\(direct,null,\{history:false\}\)/);
});
test("return navigation restores category, sort and scroll and keeps the old cards visible during refresh",()=>{
 const restore=section("function restoreNavigationState(","function boot(){");
 assert.match(restore,/ndCategorySlug/);
 assert.match(restore,/ndFeedSort/);
 assert.match(restore,/ndScrollY/);
 assert.match(restore,/loadDiscoveries\(true,\{preserve:state\.items\.length>0\}\)/);
 const feed=section("async function loadDiscoveries(reset,options={}){","async function loadPopularDiscoveries(){");
 assert.match(feed,/preserveExisting/);
 assert.match(feed,/if\(!preserveExisting\)state\.items=\[\]/);
});
test("detail back uses the previous browser entry when one was saved",()=>{
 assert.match(app,/state\.page==="detail"&&history\.state\?\.ndFrom\)history\.back\(\)/);
});
test("creator analytics no longer force a document reload on navigation",()=>{
 const ga=section("function loadDiscoveryGoogleAnalytics(","function discoveryVisitorId(){");
 assert.doesNotMatch(ga,/location\.replace/);
});
