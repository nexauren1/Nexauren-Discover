import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { generateKeyPairSync, sign } from "node:crypto";
import { handleRebuildApi } from "../worker/rebuild/api.js";

const projectId = "studio-5739835328-3b0c7";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "owner-edit-test-key", kty: "RSA", use: "sig", alg: "RS256" };
const originalFetch = globalThis.fetch;
globalThis.fetch = async input => {
  const url = typeof input === "string" ? input : input?.url || "";
  if (url === "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com") {
    return new Response(JSON.stringify({ keys: [jwk] }), {
      status: 200,
      headers: { "content-type": "application/json", "cache-control": "max-age=3600" }
    });
  }
  return originalFetch(input);
};

function tokenFor(subject) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid: jwk.kid })).toString("base64url");
  const claims = Buffer.from(JSON.stringify({
    aud: projectId,
    iss: "https://securetoken.google.com/" + projectId,
    sub: subject,
    email: subject + "@example.com",
    email_verified: true,
    exp: now + 3600,
    iat: now,
    auth_time: now
  })).toString("base64url");
  const payload = header + "." + claims;
  return payload + "." + sign("RSA-SHA256", Buffer.from(payload), privateKey).toString("base64url");
}

const publishedOwnerListing = {
  id: "site-123",
  slug: "my-product",
  source_submission_id: "submission-123",
  website_name: "My Product",
  website_url: "https://my-product.example/",
  url_key: "https://my-product.example/",
  category_slug: "tools-software",
  description: "A published product description that is long enough to be edited.",
  tagline: "A practical product",
  short_description: "A published product description that is long enough to be edited.",
  long_description: "A longer product description that explains the product and its purpose for people who may want to use it.",
  tags_json: '["tools"]',
  pricing_model: "free",
  platforms_json: '["Web"]',
  favicon_url: null,
  image_url: null,
  features_json: '["Fast"]'
};

function createEnvironment(ownerId = "owner-uid") {
  const calls = [];
  const batches = [];
  const userEmail = ownerId + "@example.com";
  const DB = {
    prepare(sql) {
      const statement = {
        sql,
        args: [],
        bind(...args) { this.args = args; return this; },
        async first() {
          if (sql.includes("FROM discover_users WHERE auth_subject")) return null;
          if (sql.includes("SELECT id,email,email_verified,display_name")) {
            return { id: statement.args[0], email: userEmail, email_verified: 1, account_status: "active" };
          }
          if (sql.includes("FROM directory_sites s JOIN directory_site_owners o")) {
            return statement.args[1] === "owner-uid" ? publishedOwnerListing : null;
          }
          if (sql.includes("FROM directory_categories")) return { slug: "tools-software" };
          if (sql.includes("SELECT id FROM directory_sites WHERE url_key")) return null;
          if (sql.includes("SELECT id FROM directory_submissions WHERE url_key")) return null;
          return null;
        },
        async all() {
          if (sql.includes("FROM discover_users WHERE lower(email)")) return { results: [] };
          return { results: [] };
        },
        async run() {
          calls.push({ sql, args: statement.args });
          return { success: true, meta: { changes: 1 } };
        }
      };
      return statement;
    },
    async batch(statements) {
      const items = statements.map(statement => ({ sql: statement.sql, args: statement.args }));
      batches.push(items);
      return items.map(() => ({ success: true, meta: { changes: 1 } }));
    }
  };
  return {
    calls, batches,
    env: { DB, FIREBASE_PROJECT_ID: projectId }
  };
}

function editRequest(subject, body) {
  return new Request("https://discover.nexaurenstory.com/api/owner/listings/site-123", {
    method: "PATCH",
    headers: {
      authorization: "Bearer " + tokenFor(subject),
      origin: "https://discover.nexaurenstory.com",
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
}

const validEdit = {
  website_name: "My Product Updated",
  website_url: "https://updated-product.example/",
  category_slug: "tools-software",
  tagline: "A better practical product",
  short_description: "A refreshed short description that explains the product clearly to new visitors.",
  long_description: "A refreshed long description explaining what the product does, who it serves and why the features are useful. It is intentionally longer than the minimum.",
  logo_url: "",
  cover_url: "https://cdn.example.com/product-cover.png",
  pricing_model: "freemium",
  platforms: ["Web", "Android"],
  tags: ["productivity", "workflow"],
  features: ["Fast workflow", "Simple setup"]
};

test("a verified owner can edit a published product and its source submission", async () => {
  const { env, batches } = createEnvironment();
  const response = await handleRebuildApi(editRequest("owner-uid", validEdit), env);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.ok, true);
  assert.equal(result.updated, true);
  assert.equal(result.listing.website_name, "My Product Updated");
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 2);
  assert.match(batches[0][0].sql, /UPDATE directory_sites SET website_url=/);
  assert.match(batches[0][0].sql, /directory_site_owners WHERE site_id=\? AND user_id=\?/);
  assert.match(batches[0][1].sql, /UPDATE directory_submissions SET website_url=/);
  assert.match(batches[0][1].sql, /owner_user_id=\?/);
  assert.match(batches[0][1].sql, /directory_site_owners o ON o.site_id=s.id/);
});

test("a different signed-in user cannot edit another owner's product", async () => {
  const { env, batches } = createEnvironment("other-uid");
  const response = await handleRebuildApi(editRequest("other-uid", validEdit), env);
  const result = await response.json();

  assert.equal(response.status, 404);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "listing_not_owned");
  assert.equal(batches.length, 0);
});

test("owner edit UI is only attached to verified owned listings and sends authenticated PATCH requests", async () => {
  const app = await readFile(new URL("../rebuild-site/js/app.js", import.meta.url), "utf8");
  const studio = await readFile(new URL("../rebuild-site/js/pages/studio.js", import.meta.url), "utf8");
  const api = await readFile(new URL("../worker/rebuild/api.js", import.meta.url), "utf8");

  assert.match(app, /Edit product/);
  assert.match(app, /data-edit-listing/);
  assert.match(app, /data-owner-edit-form/);
  assert.match(app, /method:"PATCH"/);
  assert.match(app, /authorization:"Bearer "\+token/);
  assert.match(api, /JOIN directory_site_owners o ON o\.site_id=s\.id/);
  assert.match(api, /o\.user_id=\?/);
  assert.match(api, /ownerListingEdit && request\.method === "PATCH"/);
  assert.match(studio, /Manage, edit and review your published products/);
});

test.after(() => {
  globalThis.fetch = originalFetch;
});
