import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  DISCOVERY_LINK_TYPES,
  PRIMARY_ACTION_TYPES,
  normalizeDiscoveryLinkType
} from "../worker/discover/link-types.js";

// Mirrors the CHECK constraint reported by the live production D1 database.
const productionD1LinkTypes = new Set([
  "website", "demo", "download", "purchase", "stream", "watch", "read",
  "documentation", "source_code", "support", "contact", "social", "other"
]);

test("stored discovery link types match the production D1 constraint", () => {
  for (const type of DISCOVERY_LINK_TYPES) {
    assert.equal(productionD1LinkTypes.has(type), true, type + " must be accepted by D1");
  }
  assert.deepEqual(new Set(DISCOVERY_LINK_TYPES), productionD1LinkTypes);
});

test("install remains a CTA action but is normalized before writing discovery_links", () => {
  assert.equal(PRIMARY_ACTION_TYPES.has("install"), true);
  assert.equal(normalizeDiscoveryLinkType("install"), "download");
  assert.equal(normalizeDiscoveryLinkType("INSTALL"), "download");
  assert.equal(productionD1LinkTypes.has(normalizeDiscoveryLinkType("install")), true);
});

test("supported stored link types pass unchanged and invalid types are rejected", () => {
  for (const type of DISCOVERY_LINK_TYPES) {
    assert.equal(normalizeDiscoveryLinkType(type), type);
  }
  assert.equal(normalizeDiscoveryLinkType("unknown-action"), null);
  assert.equal(normalizeDiscoveryLinkType(""), "other");
  assert.equal(normalizeDiscoveryLinkType(null), "other");
});

test("creator save and published-edit paths both normalize types before persistence", async () => {
  const api = await readFile(new URL("../worker/discover/api.js", import.meta.url), "utf8");
  assert.match(api, /const type=normalizeDiscoveryLinkType\(link\.type\|\|"other"\)/);
  assert.match(api, /const type = normalizeDiscoveryLinkType\(item\.type \|\| "other"\)/);
  assert.match(api, /PRIMARY_ACTION_TYPES\.has\(action\)/);
});
