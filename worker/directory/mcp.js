import { handleDirectoryRequest } from "./api.js";
import { authenticateMcpOAuthToken } from "./mcp-oauth.js";

const PROTOCOL_VERSION = "2025-03-26";
const TOOLS = [
  {
    name: "search_websites",
    description: "Search the public web for useful websites, software, tools, apps and independent projects. Returns source URLs and short descriptions. Searching does not publish anything.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 2, maxLength: 180 },
        max_results: { type: "integer", minimum: 1, maximum: 10, default: 6 }
      },
      required: ["query"],
      additionalProperties: false
    }
  },
  {
    name: "search_catalogue",
    description: "Search the public Nexauren Discover catalogue for already published listings.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", maxLength: 120 },
        category: { type: "string", maxLength: 64 },
        limit: { type: "integer", minimum: 1, maximum: 24, default: 12 }
      },
      additionalProperties: false
    }
  },
  {
    name: "list_submissions",
    description: "List Discover editorial submissions. Use status pending, published or rejected. Contact emails are private operational data.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["pending", "published", "rejected"] }
      },
      required: ["status"],
      additionalProperties: false
    }
  },
  {
    name: "create_listing_preview",
    description: "Inspect a website and create an editable Nexauren Discover editorial preview using only its HTTPS URL and a contact email. The listing remains pending and is not public. No email is sent.",
    inputSchema: {
      type: "object",
      properties: {
        website_url: { type: "string", format: "uri", maxLength: 2048 },
        contact_email: { type: "string", format: "email", maxLength: 254 }
      },
      required: ["website_url", "contact_email"],
      additionalProperties: false
    }
  },
  {
    name: "edit_listing_preview",
    description: "Edit a pending submission by submission ID, or update an already-published catalogue listing by passing its published listing ID in submission_id. Published edits require 150–300 words of original editorial copy and preserve the public URL.",
    inputSchema: {
      type: "object",
      properties: {
        submission_id: { type: "string", minLength: 8, maxLength: 64 },
        website_name: { type: "string", maxLength: 80 },
        tagline: { type: "string", maxLength: 100 },
        short_description: { type: "string", minLength: 40, maxLength: 600 },
        long_description: { type: "string", maxLength: 4000 },
        category_slug: { type: "string", maxLength: 64 },
        pricing_model: { type: "string", enum: ["unknown", "free", "freemium", "paid", "open-source"] },
        tags: { type: "array", items: { type: "string", maxLength: 120 }, maxItems: 8 },
        features: { type: "array", items: { type: "string", maxLength: 120 }, maxItems: 8 },
        platforms: { type: "array", items: { type: "string", maxLength: 120 }, maxItems: 8 },
        image_url: { type: "string", maxLength: 2048 },
        favicon_url: { type: "string", maxLength: 2048 }
      },
      required: ["submission_id"],
      additionalProperties: false
    }
  },
  {
    name: "edit_published_listing",
    description: "Update an already-published catalogue entry through the authenticated editorial API. Supply original editorial copy written for Nexauren Discover (150–300 words), not scraped or copied site text. The existing public URL is preserved; this does not create, publish or email a new submission.",
    inputSchema: {
      type: "object",
      properties: {
        listing_id: { type: "string", minLength: 8, maxLength: 64 },
        website_name: { type: "string", minLength: 2, maxLength: 80 },
        tagline: { type: "string", minLength: 5, maxLength: 100 },
        short_description: { type: "string", minLength: 40, maxLength: 600 },
        long_description: { type: "string", minLength: 900, maxLength: 4000 },
        category_slug: { type: "string", maxLength: 64 },
        pricing_model: { type: "string", enum: ["unknown", "free", "freemium", "paid", "open-source"] },
        tags: { type: "array", items: { type: "string", maxLength: 120 }, maxItems: 8 },
        features: { type: "array", items: { type: "string", maxLength: 120 }, maxItems: 8 },
        platforms: { type: "array", items: { type: "string", maxLength: 120 }, maxItems: 6 },
        is_featured: { type: "boolean" },
        featured_order: { type: "integer", minimum: 0, maximum: 10 }
      },
      required: ["listing_id", "website_name", "tagline", "short_description", "long_description", "category_slug", "pricing_model"],
      additionalProperties: false
    }
  },
  {
    name: "publish_listing",
    description: "Publish an existing pending Nexauren Discover listing after editorial review. This makes the listing public and triggers the single publication-confirmation email to its contact, if one is valid. Requires an explicit publication instruction.",
    inputSchema: {
      type: "object",
      properties: { submission_id: { type: "string", minLength: 8, maxLength: 64 } },
      required: ["submission_id"],
      additionalProperties: false
    }
  },
  {
    name: "decline_listing",
    description: "Decline a pending Nexauren Discover listing. This removes it from the public editorial queue and sends no email to the contact.",
    inputSchema: {
      type: "object",
      properties: {
        submission_id: { type: "string", minLength: 8, maxLength: 64 },
        note: { type: "string", maxLength: 500 }
      },
      required: ["submission_id"],
      additionalProperties: false
    }
  }
];

function response(data, status = 200, headers = {}) {
  return new Response(data === null ? null : JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
      "access-control-allow-headers": "Authorization, Content-Type, MCP-Protocol-Version, MCP-Session-Id",
      "access-control-expose-headers": "MCP-Protocol-Version",
      ...headers
    }
  });
}

function secureEqual(a, b) {
  const left = String(a || "");
  const right = String(b || "");
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, number) => String.fromCodePoint(Number(number)))
    .replace(/&#x([0-9a-f]+);/gi, (_, number) => String.fromCodePoint(parseInt(number, 16)))
    .replace(/<[^>]*>/g, "")
    .trim();
}

async function searchWebsites(query, maxResults) {
  const url = new URL("https://www.bing.com/search");
  url.searchParams.set("format", "rss");
  url.searchParams.set("q", query);
  url.searchParams.set("count", String(maxResults));
  const upstream = await fetch(url, {
    headers: {
      accept: "application/rss+xml, application/xml, text/xml;q=0.9",
      "user-agent": "NexaurenDiscoverMCP/1.0 (+https://discover.nexaurenstory.com)"
    },
    signal: AbortSignal.timeout(12000)
  });
  if (!upstream.ok) throw new Error("The web search provider returned HTTP " + upstream.status + ".");
  const xml = await upstream.text();
  const results = [];
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const item of items.slice(0, maxResults)) {
    const title = decodeHtml((item.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "");
    const link = decodeHtml((item.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || "");
    const snippet = decodeHtml((item.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || "");
    try {
      const parsed = new URL(link);
      if (!["http:", "https:"].includes(parsed.protocol) || !title) continue;
      results.push({ title, url: parsed.toString(), snippet: snippet.slice(0, 500) });
    } catch {}
  }
  return { query, results, provider: "Bing RSS", searched_at: new Date().toISOString() };
}

async function callDirectoryApi(env, path, method = "GET", body = undefined, token = "") {
  const headers = new Headers({ accept: "application/json" });
  if (token) headers.set("authorization", "Bearer " + token);
  if (body !== undefined) headers.set("content-type", "application/json");
  const request = new Request("https://discover.nexaurenstory.com" + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const apiResponse = await handleDirectoryRequest(request, env);
  const result = await apiResponse.json().catch(() => ({}));
  if (!apiResponse.ok) {
    const error = new Error(result.message || result.error || "Discover API request failed.");
    error.status = apiResponse.status;
    error.code = result.error || "discover_api_error";
    throw error;
  }
  return result;
}

async function executeTool(name, args, env, token) {
  switch (name) {
    case "search_websites": {
      const query = String(args.query || "").trim();
      if (query.length < 2) throw new Error("Enter a more specific search query.");
      const max = Math.max(1, Math.min(10, Number(args.max_results) || 6));
      return await searchWebsites(query, max);
    }
    case "search_catalogue": {
      const params = new URLSearchParams();
      if (args.query) params.set("q", String(args.query).slice(0, 120));
      if (args.category) params.set("category", String(args.category).slice(0, 64));
      params.set("limit", String(Math.max(1, Math.min(24, Number(args.limit) || 12))));
      return await callDirectoryApi(env, "/api/v2/directory/sites?" + params.toString());
    }
    case "list_submissions": {
      const status = String(args.status || "pending");
      if (!["pending", "published", "rejected"].includes(status)) throw new Error("Unsupported submission status.");
      return await callDirectoryApi(env, "/api/v2/directory/admin/submissions?status=" + encodeURIComponent(status), "GET", undefined, token);
    }
    case "create_listing_preview": {
      const websiteUrl = String(args.website_url || "").trim();
      const contactEmail = String(args.contact_email || "").trim();
      if (!/^https:\/\//i.test(websiteUrl)) throw new Error("Only public HTTPS website URLs can be reviewed.");
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contactEmail)) throw new Error("Enter a valid contact email.");
      return await callDirectoryApi(env, "/api/v2/directory/admin/candidates", "POST", {
        website_url: websiteUrl,
        owner_email: contactEmail
      }, token);
    }
    case "edit_listing_preview": {
      const id = String(args.submission_id || "").trim();
      if (!id) throw new Error("A submission ID is required.");
      const { submission_id, ...updates } = args;
      return await callDirectoryApi(env, "/api/v2/directory/admin/submissions/" + encodeURIComponent(id), "PATCH", updates, token);
    }
    case "edit_published_listing": {
      const id = String(args.listing_id || "").trim();
      if (!id) throw new Error("A published listing ID is required.");
      const { listing_id, ...updates } = args;
      return await callDirectoryApi(env, "/api/v2/directory/admin/sites/" + encodeURIComponent(id), "PATCH", updates, env.DISCOVER_MCP_API_KEY);
    }
    case "publish_listing": {
      const id = String(args.submission_id || "").trim();
      if (!id) throw new Error("A submission ID is required.");
      return await callDirectoryApi(env, "/api/v2/directory/admin/submissions/" + encodeURIComponent(id) + "/publish", "POST", {}, token);
    }
    case "decline_listing": {
      const id = String(args.submission_id || "").trim();
      if (!id) throw new Error("A submission ID is required.");
      return await callDirectoryApi(env, "/api/v2/directory/admin/submissions/" + encodeURIComponent(id) + "/reject", "POST", {
        note: String(args.note || "").slice(0, 500)
      }, token);
    }
    default:
      throw new Error("Unknown Discover MCP tool: " + name);
  }
}

function rpcResult(id, result, protocolVersion) {
  return response({ jsonrpc: "2.0", id, result }, 200, { "MCP-Protocol-Version": protocolVersion });
}

function rpcError(id, code, message, protocolVersion) {
  return response({ jsonrpc: "2.0", id, error: { code, message } }, 200, { "MCP-Protocol-Version": protocolVersion });
}

function sseReadyResponse(protocolVersion) {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(": Nexauren Discover MCP event stream ready" + String.fromCharCode(10, 10)));
      // This server currently sends every tool result in its POST response and
      // has no server-initiated notifications. A short, valid SSE stream keeps
      // Streamable HTTP GET discovery compatible without holding an idle Worker.
      controller.close();
    }
  });
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-cache, no-transform",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow",
      "x-accel-buffering": "no",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
      "access-control-allow-headers": "Authorization, Content-Type, MCP-Protocol-Version, MCP-Session-Id",
      "access-control-expose-headers": "MCP-Protocol-Version",
      "MCP-Protocol-Version": protocolVersion,
      "allow": "GET, HEAD, POST, OPTIONS"
    }
  });
}

function unauthorizedMcpResponse() {
  return response(
    { error: "unauthorized" },
    401,
    { "www-authenticate": 'Bearer resource_metadata="https://discover.nexaurenstory.com/.well-known/oauth-protected-resource/mcp"' }
  );
}

export async function handleDiscoverMcpRequest(request, env) {
  if (request.method === "OPTIONS") {
    return response(null, 204, { allow: "GET, HEAD, POST, OPTIONS" });
  }
  if (!["GET", "HEAD", "POST"].includes(request.method)) {
    return response({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD, POST, OPTIONS" });
  }
  if (!env.DB) return response({ error: "database_unavailable" }, 503);

  const oauthIdentity = await authenticateMcpOAuthToken(request, env);
  if (!oauthIdentity) return unauthorizedMcpResponse();

  if (request.method === "HEAD") {
    return response(null, 200, { allow: "GET, HEAD, POST, OPTIONS" });
  }
  if (request.method === "GET") {
    const requestedVersion = String(request.headers.get("MCP-Protocol-Version") || PROTOCOL_VERSION);
    return sseReadyResponse(requestedVersion);
  }
  const contentType = String(request.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) return response({ error: "application_json_required" }, 415);
  let message;
  try { message = await request.json(); } catch { return response({ error: "invalid_json" }, 400); }
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return response({ error: "invalid_json_rpc_request" }, 400);
  }
  const id = message.id ?? null;
  const version = String(request.headers.get("MCP-Protocol-Version") || message.params?.protocolVersion || PROTOCOL_VERSION);
  if (message.method === "notifications/initialized" || message.method.startsWith("notifications/")) {
    return response(null, 202, { "MCP-Protocol-Version": version });
  }
  if (message.method === "initialize") {
    return rpcResult(id, {
      protocolVersion: message.params?.protocolVersion || PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "nexauren-discover", title: "Nexauren Discover", version: "2.0.0", websiteUrl: "https://discover.nexaurenstory.com", icons: [{ src: "https://discover.nexaurenstory.com/brand-icon.png", mimeType: "image/png", sizes: ["256x256"] }], _meta: { "com.nexauren.plugin/categories": ["Research & Discovery", "Web Directory", "Editorial Management"] } },
      instructions: "Use search_websites to find candidates. Create a pending preview before publication. Publish only after an explicit editorial instruction."
    }, version);
  }
  if (message.method === "ping") return rpcResult(id, {}, version);
  if (message.method === "tools/list") return rpcResult(id, { tools: TOOLS }, version);
  if (message.method === "tools/call") {
    const toolName = String(message.params?.name || "");
    const args = message.params?.arguments && typeof message.params.arguments === "object" ? message.params.arguments : {};
    try {
      const readOnly = toolName === "search_websites" || toolName === "search_catalogue";
      if (!readOnly && !String(oauthIdentity.scope || "").split(" ").includes("discover.write")) throw new Error("insufficient_scope: discover.write is required for editorial operations.");
      const result = await executeTool(toolName, args, env, env.DISCOVER_MCP_API_KEY);
      return rpcResult(id, {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: result,
        isError: false
      }, version);
    } catch (error) {
      const messageText = String(error?.message || "Tool execution failed.");
      return rpcResult(id, {
        content: [{ type: "text", text: messageText }],
        isError: true
      }, version);
    }
  }
  return rpcError(id, -32601, "Method not found: " + message.method, version);
}
