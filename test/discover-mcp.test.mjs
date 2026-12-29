import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { handleDiscoverMcpRequest } from "../worker/directory/mcp.js";
import { handleMcpOAuthRequest } from "../worker/directory/mcp-oauth.js";

const TOKEN = "test-discover-oauth-token";
const TOKEN_HASH = createHash("sha256").update(TOKEN).digest("hex");

function makeRequest(message, token = TOKEN, extraHeaders = {}) {
  return new Request("https://discover.nexaurenstory.com/mcp", {
    method: "POST",
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
      "MCP-Protocol-Version": "2025-03-26",
      ...extraHeaders
    },
    body: JSON.stringify(message)
  });
}
function makeEnv() {
  return {
    DISCOVER_MCP_API_KEY: "internal-test-key",
    DIRECTORY_CANONICAL_ORIGIN: "https://discover.nexaurenstory.com",
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes("FROM mcp_oauth_tokens")) return this.values[0] === TOKEN_HASH
              ? { user_id: "admin-user", email: "nexaurenstore@gmail.com", scope: "discover.read discover.write" } : null;
            if (sql.includes("FROM admin_memberships")) return { role: "owner" };
            return null;
          },
          async all() { return { results: [] }; },
          async run() { return { success: true }; }
        };
      },
      async batch() { return []; }
    }
  };
}

test("MCP rejects invalid OAuth bearer tokens and advertises protected-resource metadata", async () => {
  const response = await handleDiscoverMcpRequest(makeRequest({ jsonrpc: "2.0", id: 1, method: "initialize" }, "wrong-token"), makeEnv());
  assert.equal(response.status, 401);
  assert.match(response.headers.get("www-authenticate"), /oauth-protected-resource/);
});

test("MCP initialize returns protocol identity and Discover icon metadata", async () => {
  const response = await handleDiscoverMcpRequest(makeRequest({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test-client", version: "1.0" } }
  }), makeEnv());
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.result.serverInfo.name, "nexauren-discover");
  assert.equal(body.result.serverInfo.title, "Nexauren Discover");
  assert.equal(body.result.serverInfo.icons[0].src, "https://discover.nexaurenstory.com/brand-icon.png");
  assert.equal(body.result.protocolVersion, "2025-03-26");
  assert.ok(body.result.capabilities.tools);
});

test("MCP tool list exposes directory research and editorial tools", async () => {
  const response = await handleDiscoverMcpRequest(makeRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" }), makeEnv());
  const body = await response.json();
  const names = body.result.tools.map(tool => tool.name);
  for (const name of ["search_websites", "search_catalogue", "list_submissions", "create_listing_preview", "edit_listing_preview", "publish_listing", "decline_listing"]) assert.ok(names.includes(name), name);
});

test("OAuth discovery advertises authorization-code PKCE endpoints and supported scopes", async () => {
  const response = await handleMcpOAuthRequest(new Request("https://discover.nexaurenstory.com/.well-known/oauth-authorization-server"), makeEnv());
  const body = await response.json();
  assert.equal(body.issuer, "https://discover.nexaurenstory.com");
  assert.equal(body.authorization_endpoint, "https://discover.nexaurenstory.com/mcp/oauth/authorize");
  assert.equal(body.token_endpoint, "https://discover.nexaurenstory.com/mcp/oauth/token");
  assert.deepEqual(body.code_challenge_methods_supported, ["S256"]);
  assert.ok(body.scopes_supported.includes("discover.write"));
});

test("OAuth plugin metadata returns a public image and product categories", async () => {
  const response = await handleMcpOAuthRequest(new Request("https://discover.nexaurenstory.com/mcp/metadata.json"), makeEnv());
  const body = await response.json();
  assert.equal(body.icon, "https://discover.nexaurenstory.com/brand-icon.png");
  assert.ok(body.categories.includes("Research & Discovery"));
});

test("MCP catalogue search returns a safe empty result", async () => {
  const response = await handleDiscoverMcpRequest(makeRequest({
    jsonrpc: "2.0", id: 3, method: "tools/call",
    params: { name: "search_catalogue", arguments: { query: "audio", limit: 10 } }
  }), makeEnv());
  const body = await response.json();
  assert.equal(body.result.isError, false);
  assert.deepEqual(body.result.structuredContent.items, []);
  assert.equal(Object.hasOwn(body.result.structuredContent,"total"), false);
});

test("MCP notifications are acknowledged without a JSON-RPC response", async () => {
  const response = await handleDiscoverMcpRequest(makeRequest({ jsonrpc: "2.0", method: "notifications/initialized" }), makeEnv());
  assert.equal(response.status, 202);
});

test("OAuth endpoints reject unsupported grant types", async () => {
  const response = await handleMcpOAuthRequest(new Request("https://discover.nexaurenstory.com/mcp/oauth/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=refresh_token"
  }), makeEnv());
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error, "unsupported_grant_type");
});

test("Production static assets include the Firebase auth module required by MCP consent", async () => {
  const source = await readFile(new URL("../directory-site/js/firebase.js", import.meta.url), "utf8");
  assert.ok(source.includes("firebasejs/13.4.0/firebase-app.js"));
  assert.ok(source.includes("firebasejs/13.4.0/firebase-auth.js"));
  assert.ok(source.includes('from "./firebase-config.js"'));
  assert.ok(source.includes("export const auth = getAuth(app)"));
  assert.ok(source.includes("export const configured = Boolean"));
  assert.ok(source.includes("GoogleAuthProvider"));
  assert.ok(source.includes("signInWithPopup"));
});

test("OAuth client registration rejects unsafe callback schemes and permits HTTPS/loopback callbacks", async () => {
  const unsafe = await handleMcpOAuthRequest(new Request("https://discover.nexaurenstory.com/mcp/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "unsafe-client", redirect_uris: ["javascript://localhost/callback"] })
  }), makeEnv());
  assert.equal(unsafe.status, 400);
  assert.equal((await unsafe.json()).error, "invalid_redirect_uri");

  const safe = await handleMcpOAuthRequest(new Request("https://discover.nexaurenstory.com/mcp/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "local-client", redirect_uris: ["http://127.0.0.1:4567/callback", "https://chatgpt.com/connector/oauth/callback"] })
  }), makeEnv());
  const body = await safe.json();
  assert.equal(safe.status, 201);
  assert.deepEqual(body.redirect_uris, ["http://127.0.0.1:4567/callback", "https://chatgpt.com/connector/oauth/callback"]);
});

test("OAuth consent uses Google sign-in and never asks for an email password", async () => {
  const env = makeEnv();
  env.FIREBASE_API_KEY = "test-firebase-api-key";
  env.DB.prepare = function(sql) {
    return {
      values: [],
      bind(...values) { this.values = values; return this; },
      async first() {
        if (sql.includes("FROM mcp_oauth_clients")) return {
          client_name: "ChatGPT",
          redirect_uris_json: JSON.stringify(["https://chatgpt.com/connector/oauth/callback"])
        };
        return null;
      },
      async run() { return { success: true }; }
    };
  };
  const url = new URL("https://discover.nexaurenstory.com/mcp/oauth/authorize");
  url.searchParams.set("client_id", "registered-client");
  url.searchParams.set("redirect_uri", "https://chatgpt.com/connector/oauth/callback");
  url.searchParams.set("code_challenge", "A".repeat(43));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", "test-state");
  url.searchParams.set("scope", "discover.read discover.write");
  url.searchParams.set("resource", "https://discover.nexaurenstory.com/mcp");
  const response = await handleMcpOAuthRequest(new Request(url), env);
  const page = await response.text();
  assert.equal(response.status, 200);
  assert.match(page, /Continue with Google/);
  assert.ok(page.includes('<button id="google" type="button" disabled>'));
  assert.ok(page.includes('import("/js/firebase.js")'));
  assert.ok(page.includes("firebase.configured"));
  assert.ok(page.includes("auth=firebase.auth"));
  assert.ok(page.includes("firebase.setPersistence(auth,firebase.browserLocalPersistence)"));
  assert.ok(page.includes("firebase.indexedDBLocalPersistence"));
  assert.ok(page.includes("auth.authStateReady()"));
  assert.ok(page.includes("new GoogleAuthProvider()"));
  assert.ok(page.includes('provider.setCustomParameters({prompt:"select_account"})'));
  assert.ok(page.includes("signInWithPopup(auth,provider)"));
  assert.ok(page.includes("prepareAuthentication()"));
  assert.ok(page.includes('button.addEventListener("click"'));
  assert.ok(page.includes('fetch("/mcp/oauth/authorize"'));
  assert.ok(page.includes("callback=new URL(result.redirect);"));
  assert.ok(page.includes('callback.protocol!=="https:"&&!loopback'));
  assert.equal(page.includes("https://chatgpt.com/connector/oauth/callback"), false);
  assert.doesNotMatch(page, /firebasejs\/10\.12\.2/);
  assert.doesNotMatch(page, /login_hint/);
  assert.doesNotMatch(page, /authDomain:\s*["']/);
  assert.doesNotMatch(page, /type="password"/);
  assert.doesNotMatch(page, /signInWithEmailAndPassword/);
  const csp = response.headers.get("content-security-policy") || "";
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /connect-src 'self'/);
});


test("MCP Streamable HTTP GET opens an authenticated SSE stream", async () => {
  const request = new Request("https://discover.nexaurenstory.com/mcp", {
    method: "GET",
    headers: {
      authorization: "Bearer " + TOKEN,
      accept: "text/event-stream",
      "MCP-Protocol-Version": "2025-11-25"
    }
  });
  const response = await handleDiscoverMcpRequest(request, makeEnv());
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /^text\/event-stream(?:;|$)/);
  assert.equal(response.headers.get("MCP-Protocol-Version"), "2025-11-25");
  const eventStream = await response.text();
  assert.match(eventStream, /Nexauren Discover MCP event stream ready/);
  assert.ok(eventStream.endsWith(String.fromCharCode(10, 10)), "SSE comment must end with a blank line");
});

test("MCP Streamable HTTP GET still requires a valid OAuth bearer token", async () => {
  const request = new Request("https://discover.nexaurenstory.com/mcp", {
    method: "GET",
    headers: { accept: "text/event-stream" }
  });
  const response = await handleDiscoverMcpRequest(request, makeEnv());
  const body = await response.json();
  assert.equal(response.status, 401);
  assert.equal(body.error, "unauthorized");
  assert.match(response.headers.get("www-authenticate") || "", /oauth-protected-resource/);
});

test("MCP HEAD performs an authenticated endpoint readiness check", async () => {
  const request = new Request("https://discover.nexaurenstory.com/mcp", {
    method: "HEAD",
    headers: { authorization: "Bearer " + TOKEN }
  });
  const response = await handleDiscoverMcpRequest(request, makeEnv());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("allow"), "GET, HEAD, POST, OPTIONS");
  assert.equal(await response.text(), "");
});
