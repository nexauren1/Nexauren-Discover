import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../worker/directory/api.js", import.meta.url), "utf8");
const html = await readFile(new URL("../directory-site/index.html", import.meta.url), "utf8");
const workflow = await readFile(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8");

test("owner approval INSERT has matching D1 placeholders and values", () => {
  const line = source.split("\n").find(value => value.includes("INSERT INTO directory_sites") && value.includes("VALUES"));
  assert.ok(line, "the approval publication INSERT must exist");
  const placeholderCount = (line.match(/\?/g) || []).length;
  const bindLine = source.split("\n").find(value => value.includes(".bind(id,slug,row.website_url"));
  assert.ok(bindLine, "the approval publication INSERT must bind values");
  const args = bindLine.slice(bindLine.indexOf(".bind(") + 6, bindLine.lastIndexOf(")"));
  assert.equal(placeholderCount, 24);
  assert.equal(args.split(",").length, placeholderCount);
  assert.match(line, /'en'/);
});

test("automatic product sitemap includes only published owner-approved listings", () => {
  assert.match(source, /const approvedListingFilter="s\.status='published' AND source\.status='published' AND source\.owner_approval_status='approved'"/);
  assert.match(source, /INNER JOIN directory_submissions source ON source\.id=s\.source_submission_id AND source\.status='published' AND source\.owner_approval_status='approved'/);
  assert.match(source, /sitemap-products-/);
  assert.match(source, /sitemap-static\.xml/);
  assert.equal((source.match(/const SITEMAP_PAGE_SIZE/g) || []).length, 1);
});

test("Discover uses the supplied compass image for favicon, header and social sharing", () => {
  assert.match(html, /rel="icon" href="\\/favicon\\.ico\\?v=20261226"/);
  assert.match(html, /rel="icon" href="\\/brand-icon\\.png\\?v=20261226"/);
  assert.match(html, /rel="apple-touch-icon" href="\\/brand-icon\\.png\\?v=20261226"/);
  assert.match(html, /class="brand-mark-image" src="\\/brand-icon\\.png\\?v=20261226"/);
  assert.match(html, /property="og:image" content="https:\\/\\/discover\\.nexaurenstory\\.com\\/brand-icon\\.png\\?v=20261226"/);
  assert.match(html, /property="og:image:type" content="image\\/png"/);
  assert.match(html, /name="twitter:card" content="summary"/);
  assert.match(html, /name="twitter:image" content="https:\\/\\/discover\\.nexaurenstory\\.com\\/brand-icon\\.png\\?v=20261226"/);
  assert.doesNotMatch(html, /social-preview\\.(?:jpg|svg)/);
  assert.match(html, /"@type":"Organization"/);
  assert.match(html, /"@type":"WebSite"/);
  assert.match(source, /brandAliasPaths=.*social-preview\\.jpg.*social-preview\\.svg/);
  assert.match(source, /Response\\.redirect\\(new URL\\("\\/brand-icon\\.png\\?v=20261226"/);
  assert.match(source, /actual\\.startsWith\\("image\\/png"\\)/);
  assert.match(workflow, /assets-source\\/discover\\/brand-icon\\.png\\.b64/);
  assert.match(workflow, /bytes\\(\[137, 80, 78, 71, 13, 10, 26, 10\]\)/);
  assert.match(workflow, /directory-site\\/brand-icon\\.png/);
});
