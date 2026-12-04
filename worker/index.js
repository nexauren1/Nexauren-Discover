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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/v1/health" || url.pathname === "/api/v1/health/") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD" });
      }
      const response = json({
        ok: true,
        service: "nexauren-discover",
        runtime: "cloudflare-worker",
        backend: "firebase"
      });
      return request.method === "HEAD"
        ? new Response(null, { status: response.status, headers: response.headers })
        : response;
    }

    // Application data now goes directly through Firebase SDKs. This response
    // prevents older clients from silently continuing to depend on the retired
    // D1-backed API while the Worker remains a lightweight static host.
    if (url.pathname.startsWith("/api/")) {
      return json({
        error: "legacy_api_retired",
        backend: "firebase",
        message: "Update the app to the Firebase-backed version."
      }, 410);
    }

    if (!env.ASSETS) {
      return json({ error: "static_assets_unavailable" }, 503);
    }

    // Flutter Web is configured as a single-page application in wrangler.jsonc.
    return secure(await env.ASSETS.fetch(request));
  }
};
