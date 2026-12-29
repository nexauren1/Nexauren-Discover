import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../worker/directory/api.js", import.meta.url), "utf8");
const html = await readFile(new URL("../directory-site/index.html", import.meta.url), "utf8");
const workflow = await readFile(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8");

test("editorial publication INSERT keeps D1 placeholders and values aligned", () => {
  const line = source.split("\n").find(value => value.includes("INSERT INTO directory_sites") && value.includes("VALUES") && value.includes("'published'"));
  assert.ok(line, "the approval publication INSERT must exist");
  const placeholderCount = (line.match(/\?/g) || []).length;
  const bindLine = source.split("\n").find(value => value.includes(".bind(id,slug,row.website_url"));
  assert.ok(bindLine, "the approval publication INSERT must bind values");
  const args = bindLine.slice(bindLine.indexOf(".bind(") + 6, bindLine.lastIndexOf(")"));
  assert.equal(placeholderCount, 21);
  assert.equal(args.split(",").length, placeholderCount);
  assert.match(line, /'en'/);
});

test("automatic product sitemap includes only published owner-approved listings", () => {
  assert.match(source, /const publicListingFilter="s\.status='published' AND \(s\.source_submission_id IS NULL OR \(source\.status='published' AND source\.owner_approval_status='approved'\)\)"/);
  assert.match(source, /LEFT JOIN directory_submissions source ON source\.id=s\.source_submission_id/);
  assert.match(source, /s\.source_submission_id IS NULL OR \(source\.status='published' AND source\.owner_approval_status='approved'\)/);
  assert.match(source, /WHERE s\.slug=\? AND s\.status='published' AND \(s\.source_submission_id IS NULL OR \(source\.status='published' AND source\.owner_approval_status='approved'\)\)/);
  assert.match(source, /sitemap-products-/);
  assert.match(source, /sitemap-static\.xml/);
  assert.equal((source.match(/const SITEMAP_PAGE_SIZE/g) || []).length, 1);
});

test("Discover exposes the supplied compass image directly for Google and social sharing", () => {
  assert.ok(html.includes('rel="icon" type="image/x-icon" sizes="256x256" href="https://discover.nexaurenstory.com/favicon.ico"'));
  assert.ok(!source.includes('const brandAliasPaths=["/favicon.ico"'));
  assert.ok(html.includes('rel="apple-touch-icon" type="image/png" sizes="256x256" href="https://discover.nexaurenstory.com/brand-icon.png"'));
  assert.ok(html.includes('class="brand-mark-image" src="/brand-icon.png"'));
  assert.ok(html.includes('property="og:image" content="https://discover.nexaurenstory.com/brand-icon.png"'));
  assert.ok(html.includes('property="og:image:type" content="image/png"'));
  assert.ok(html.includes('name="twitter:card" content="summary"'));
  assert.ok(html.includes('name="twitter:image" content="https://discover.nexaurenstory.com/brand-icon.png"'));
  assert.ok(!html.includes("social-preview.jpg"));
  assert.ok(!html.includes("social-preview.svg"));
  assert.ok(html.includes('"@type":"Organization"'));
  assert.ok(html.includes('"@type":"WebSite"'));
  assert.ok(source.includes('"/social-preview.jpg"'));
  assert.ok(source.includes('"/social-preview.svg"'));
  assert.ok(source.includes('Response.redirect(new URL("/brand-icon.png",url)'));
  assert.ok(source.includes('actual.startsWith("image/png")'));
  assert.ok(source.includes('headers.set("content-type","image/png")'));
  assert.ok(workflow.includes("assets-source/discover/brand-icon.png.b64"));
  assert.ok(workflow.includes("bytes([137, 80, 78, 71, 13, 10, 26, 10])"));
  assert.ok(workflow.includes("directory-site/brand-icon.png"));
  assert.ok(workflow.includes("directory-site/favicon.ico"));
  assert.ok(workflow.includes("struct.pack(\"<HHH\", 0, 1, 1)"));
  assert.ok(workflow.includes("faviconBytes[2] !== 1"));
});
