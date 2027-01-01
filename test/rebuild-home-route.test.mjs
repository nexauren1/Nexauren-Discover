import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker=readFileSync(new URL("../worker/rebuild-test.js",import.meta.url),"utf8");

test("the root URL permanently redirects to the Explore homepage",()=>{
  assert.match(worker,/request\.method==="GET"\|\|request\.method==="HEAD"/);
  assert.match(worker,/url\.pathname==="\/"/);
  assert.match(worker,/new URL\("\/explore\/\+url\.search,url\.origin\)/);
  assert.match(worker,/status:308/);
  assert.match(worker,/"Location":destination\.toString\(\)/);
});

test("the Explore route is not redirected back to the root",()=>{
  assert.match(worker,/url\.pathname==="\/"/);
  assert.doesNotMatch(worker,/url\.pathname==="\/explore\/"[^\n]*destination/);
});
