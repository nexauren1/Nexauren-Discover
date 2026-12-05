import { handleDiscoverApi } from "./discover/api.js";

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()"
};

function secure(response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function json(data, status = 200, extraHeaders = {}) {
  return secure(new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders
    }
  }));
}

async function health(env) {
  if (!env.DB) {
    return json({
      ok: false,
      service: "nexauren-discover",
      database: "binding_missing"
    }, 503);
  }

  try {
    const result = await env.DB.prepare("SELECT 1 AS ok").first();
    return json({
      ok: result?.ok === 1,
      service: "nexauren-discover",
      runtime: "cloudflare-worker",
      database: "connected"
    }, result?.ok === 1 ? 200 : 503);
  } catch {
    return json({
      ok: false,
      service: "nexauren-discover",
      database: "unavailable"
    }, 503);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isDiscoverApi =
      url.pathname === "/api/v1/discover" ||
      url.pathname.startsWith("/api/v1/discover/");

    if (url.pathname === "/api/v1/health" ||
        url.pathname === "/api/v1/health/") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD" });
      }
      const response = await health(env);
      return request.method === "HEAD"
        ? new Response(null, { status: response.status, headers: response.headers })
        : response;
    }

    if (isDiscoverApi) {
      return secure(await handleDiscoverApi(request, env));
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "api_route_not_found" }, 404);
    }

    if (!env.ASSETS) {
      return json({ error: "static_assets_unavailable" }, 503);
    }

    // Flutter Web is configured as a single-page application in wrangler.jsonc.
    // The ASSETS binding therefore serves index.html for non-file routes.
    return secure(await env.ASSETS.fetch(request));
  }
};
