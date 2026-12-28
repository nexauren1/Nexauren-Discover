import test from "node:test";
import assert from "node:assert/strict";
import { handleMcpOAuthRequest } from "../worker/directory/oauth.js";

test("Discover MCP publishes OAuth authorization-server metadata with PKCE S256", async () => {
  const request = new Request("https://discover.nexaurenstory.com/.well-known/oauth-authorization-server");
  const response = await handleMcpOAuthRequest(request, { DB: {} });
  assert.equal(response.status, 200);
  const metadata = await response.json();
  assert.equal(metadata.issuer, "https://discover.nexaurenstory.com");
  assert.equal(metadata.authorization_endpoint, "https://discover.nexaurenstory.com/oauth/authorize");
  assert.equal(metadata.token_endpoint, "https://discover.nexaurenstory.com/oauth/token");
  assert.ok(metadata.code_challenge_methods_supported.includes("S256"));
  assert.ok(metadata.scopes_supported.includes("discover.read"));
  assert.ok(metadata.scopes_supported.includes("discover.write"));
});

test("Discover MCP publishes protected-resource metadata for the MCP endpoint", async () => {
  const request = new Request("https://discover.nexaurenstory.com/.well-known/oauth-protected-resource/mcp");
  const response = await handleMcpOAuthRequest(request, {});
  assert.equal(response.status, 200);
  const metadata = await response.json();
  assert.equal(metadata.resource, "https://discover.nexaurenstory.com/mcp");
  assert.deepEqual(metadata.authorization_servers, ["https://discover.nexaurenstory.com"]);
  assert.ok(metadata.scopes_supported.includes("discover.write"));
});
