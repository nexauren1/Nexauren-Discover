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
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function json(data, status = 200, extraHeaders = {}) {
  return secure(new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders }
  }));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/v1/health" || url.pathname === "/api/v1/health/") {
      if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD" });
      const response = json({
        ok: true, service: "nexauren-discover", runtime: "cloudflare-worker",
        backend: "firebase", frontend: "html-css-javascript"
      });
      return request.method === "HEAD" ? new Response(null, { status: response.status, headers: response.headers }) : response;
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "legacy_api_retired", backend: "firebase" }, 410);
    if (!env.ASSETS) return json({ error: "static_assets_unavailable" }, 503);

    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    if (url.pathname === "/" || url.pathname.endsWith(".html")) {
      headers.set("cache-control", "no-cache, no-store, must-revalidate");
    } else if (/\.(css|js|svg|png|webp|json|ico)$/i.test(url.pathname)) {
      headers.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
    }
    return secure(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
  }
};
