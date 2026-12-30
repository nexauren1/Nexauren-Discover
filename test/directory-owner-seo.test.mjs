import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOwnerSeoInput, ownerSeoLimits } from "../worker/directory/owner-seo.js";
import { readFileSync } from "node:fs";

test("normalizes the four owner SEO fields without changing unrelated data", () => {
  const result = normalizeOwnerSeoInput({
    seo_title: "  Product name   — a useful tool  ",
    seo_description: "  Find   a practical tool. ",
    og_title: "  Product preview ",
    og_description: "  Share this page with your team. ",
    site_id: "site-123"
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.values, {
    seo_title: "Product name — a useful tool",
    seo_description: "Find a practical tool.",
    og_title: "Product preview",
    og_description: "Share this page with your team."
  });
});

test("enforces the SEO and social metadata character limits", () => {
  const limits = ownerSeoLimits();
  assert.deepEqual(limits, {
    seo_title: 70,
    seo_description: 160,
    og_title: 70,
    og_description: 200
  });

  for (const [field, maxLength] of Object.entries(limits)) {
    assert.equal(normalizeOwnerSeoInput({ [field]: "x".repeat(maxLength) }).ok, true, field);
    const result = normalizeOwnerSeoInput({ [field]: "x".repeat(maxLength + 1) });
    assert.equal(result.ok, false, field);
    assert.equal(result.field, field);
  }
});

test("rejects non-text SEO values and strips control characters", () => {
  assert.equal(normalizeOwnerSeoInput({ seo_title: 42 }).ok, false);
  const result = normalizeOwnerSeoInput({ seo_title: "A\n\tclear title" });
  assert.equal(result.ok, true);
  assert.equal(result.values.seo_title, "A clear title");
});

test("owner SEO settings are stored per claimed listing and returned to its owner", () => {
  const owners = readFileSync(new URL("../worker/directory/owners.js", import.meta.url), "utf8");
  assert.ok(owners.includes("normalizeOwnerSeoInput(body)"));
  assert.ok(owners.includes("COALESCE(st.seo_title,'') AS seo_title"));
  assert.ok(owners.includes("COALESCE(st.seo_description,'') AS seo_description"));
  assert.ok(owners.includes("COALESCE(st.og_title,'') AS og_title"));
  assert.ok(owners.includes("COALESCE(st.og_description,'') AS og_description"));
  assert.ok(owners.includes("directory_site_settings(site_id,owner_user_id,ga4_measurement_id,seo_title,seo_description,og_title,og_description"));
});

test("public listing HTML uses owner SEO metadata while preserving default fallbacks", () => {
  const api = readFileSync(new URL("../worker/directory/api.js", import.meta.url), "utf8");
  assert.ok(api.includes("ownerSettings?.seo_title"));
  assert.ok(api.includes("ownerSettings?.seo_description"));
  assert.ok(api.includes("ownerSettings?.og_title"));
  assert.ok(api.includes("ownerSettings?.og_description"));
  assert.ok(api.includes('property("og:title",ogTitle||title)'));
  assert.ok(api.includes('property("og:description",ogDescription||description)'));
  assert.ok(api.includes('tag("twitter:title",ogTitle||title)'));
});

test("Owner Studio exposes a responsive SEO Manager for the Discover listing only", () => {
  const api = readFileSync(new URL("../worker/directory/api.js", import.meta.url), "utf8");
  const frontend = readFileSync(new URL("../directory-site/js/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../directory-site/css/styles.css", import.meta.url), "utf8");
  for (const id of ["owner-seo-form", "owner-seo-site", "owner-seo-title", "owner-seo-description", "owner-og-title", "owner-og-description", "owner-seo-status"]) {
    assert.ok(api.includes('id="' + id + '"'), id);
    assert.ok(frontend.includes("#" + id), id);
  }
  assert.ok(api.includes("These settings do not edit the external website."));
  assert.ok(frontend.includes('ownerApi("/owner/settings"'));
  assert.ok(css.includes(".owner-seo-grid"));
  assert.ok(css.includes(".owner-seo-grid{grid-template-columns:1fr}"));
});
