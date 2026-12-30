import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOwnerListingChanges } from "../worker/directory/listing-edits.js";
import { readFileSync } from "node:fs";

test("normalizes owner listing edits into a bounded allowlisted structure", () => {
  const result = normalizeOwnerListingChanges({
    website_name: "  Example Studio  ",
    category_slug: "tools-software",
    tagline: "A practical tool for teams",
    short_description: "An online workspace that helps independent teams organize projects and manage their daily work.",
    long_description: "A longer product description with more context about its features, intended audience and use cases.",
    pricing_model: "freemium",
    tags: ["productivity", "team work", "productivity"],
    platforms: ["Web", "Android"],
    features: ["Organize projects", "Track work"],
    github_url: "https://github.com/example/project",
    documentation_url: "https://docs.example.com/",
    social_url: ""
  });

  assert.equal(result.ok, true);
  assert.equal(result.changes.website_name, "Example Studio");
  assert.equal(result.changes.category_slug, "tools-software");
  assert.equal(result.changes.pricing_model, "freemium");
  assert.deepEqual(result.changes.tags, ["productivity", "team work"]);
  assert.deepEqual(result.changes.platforms, ["Web", "Android"]);
  assert.deepEqual(result.changes.features, ["Organize projects", "Track work"]);
  assert.equal(result.changes.github_url, "https://github.com/example/project");
  assert.equal(result.changes.documentation_url, "https://docs.example.com/");
  assert.equal(result.changes.social_url, null);
});

test("rejects invalid text lengths, pricing and unsafe external links", () => {
  assert.equal(normalizeOwnerListingChanges({ website_name: "x" }).ok, false);
  assert.equal(normalizeOwnerListingChanges({ short_description: "Too short." }).ok, false);
  assert.equal(normalizeOwnerListingChanges({ website_name: "Valid Name", pricing_model: "free-ish" }).ok, false);
  for (const url of ["http://example.com", "javascript:alert(1)", "https://localhost", "https://127.0.0.1", "https://user:pass@example.com"]) {
    assert.equal(normalizeOwnerListingChanges({ github_url: url }).ok, false, url);
  }
});

test("rejects non-English descriptions and fields outside the owner-edit allowlist", () => {
  const portuguese = normalizeOwnerListingChanges({
    short_description: "Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor."
  });
  assert.equal(portuguese.ok, false);
  assert.equal(normalizeOwnerListingChanges({ website_url: "https://different-domain.example" }).ok, false);
  assert.equal(normalizeOwnerListingChanges({ owner_user_id: "other-user" }).ok, false);
});

test("requires at least one editable field and caps list lengths", () => {
  assert.equal(normalizeOwnerListingChanges({}).ok, false);
  const result = normalizeOwnerListingChanges({
    tags: ["one","two","three","four","five","six"],
    platforms: ["one","two","three","four","five","six","seven"],
    features: Array.from({length:10},(_,i)=>"Feature "+i)
  });
  assert.equal(result.ok, true);
  assert.equal(result.changes.tags.length, 5);
  assert.equal(result.changes.platforms.length, 6);
  assert.equal(result.changes.features.length, 8);
});

test("owner Listing Editor submits review requests and exposes request history", () => {
  const owners = readFileSync(new URL("../worker/directory/owners.js", import.meta.url), "utf8");
  const frontend = readFileSync(new URL("../directory-site/js/app.js", import.meta.url), "utf8");
  const publicPage = readFileSync(new URL("../worker/directory/api.js", import.meta.url), "utf8");
  const module = readFileSync(new URL("../worker/directory/listing-edits.js", import.meta.url), "utf8");

  assert.ok(owners.includes('path==="/api/v2/directory/owner/listing-edits"'));
  assert.ok(owners.includes("createOwnerListingEdit"));
  assert.ok(owners.includes("listOwnerListingEdits"));
  assert.ok(frontend.includes("#owner-listing-edit-form"));
  assert.ok(frontend.includes('ownerApi("/owner/listing-edits"'));
  assert.ok(frontend.includes("loadListingEditHistory"));
  assert.ok(publicPage.includes('id="owner-listing-edit-form"'));
  assert.ok(publicPage.includes("Changes appear only after editorial approval."));
  assert.ok(module.includes("directory_listing_edits"));
  assert.ok(module.includes("WHERE id=? AND status='pending'"));
});

test("admin can inspect pending owner edits and approve or reject them", () => {
  const api = readFileSync(new URL("../worker/directory/api.js", import.meta.url), "utf8");
  const app = readFileSync(new URL("../directory-site/js/app.js", import.meta.url), "utf8");
  const module = readFileSync(new URL("../worker/directory/listing-edits.js", import.meta.url), "utf8");

  assert.ok(api.includes("/api/v2/directory/admin/listing-edits"));
  assert.ok(api.includes("reviewDirectoryListingEdit"));
  assert.ok(api.includes("await adminUser(request,env)"));
  assert.ok(app.includes('api("/admin/listing-edits?status=pending"'));
  assert.ok(app.includes('data-edit-decision="approved"'));
  assert.ok(app.includes('data-edit-decision="rejected"'));
  assert.ok(module.includes("reviewed_by"));
  assert.ok(module.includes("idx_directory_listing_edits_one_pending") === false);
});
