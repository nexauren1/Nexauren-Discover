import { handleDiscoverApi } from "./discover/api.js";


const SITE_ORIGIN = "https://discover.nexaurenstory.com";
const SITEMAP_PAGE_SIZE = 45000;

function xmlEscape(value) {
  return String(value ?? "").replace(/[<>&"']/g, char => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;"
  })[char]);
}

function xmlResponse(xml) {
  return new Response(xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600"
    }
  });
}

function urlEntry(loc, lastmod = null) {
  return "<url><loc>" + xmlEscape(loc) + "</loc>" +
    (lastmod ? "<lastmod>" + xmlEscape(String(lastmod).slice(0, 10)) + "</lastmod>" : "") +
    "</url>";
}

async function sitemap(request, env, pathname) {
  if (pathname === "/robots.txt") {
    return new Response(
      "User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: " + SITE_ORIGIN + "/sitemap.xml\n",
      { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } }
    );
  }
  if (!pathname.startsWith("/sitemap")) return null;
  if (!env.DB) return new Response("Sitemap database unavailable", { status: 503 });

  try {
    const publicFilter="d.status='published' AND d.visibility='public' AND cp.visibility='public'";
    if (pathname === "/sitemap-static.xml") {
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        urlEntry(SITE_ORIGIN + "/") +
        '</urlset>');
    }

    if (pathname === "/sitemap-creators.xml") {
      const rows=await env.DB.prepare("SELECT handle,updated_at FROM creator_profiles WHERE visibility='public' ORDER BY handle").all();
      const entries=(rows.results||[]).map(row=>
        urlEntry(SITE_ORIGIN+"/creator/"+encodeURIComponent(row.handle),row.updated_at)
      ).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + '</urlset>');
    }

    if (pathname === "/sitemap-categories.xml") {
      const rows=await env.DB.prepare(\`SELECT slug,updated_at FROM discover_categories
        WHERE is_active=1 ORDER BY sort_order,name_en\`).all();
      const entries=(rows.results||[]).map(row=>
        urlEntry(SITE_ORIGIN+"/category/"+encodeURIComponent(row.slug),row.updated_at)
      ).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + '</urlset>');
    }

    const globalPageMatch=pathname.match(/^\\/sitemap-discoveries-(\\d+)\\.xml$/);
    if (globalPageMatch) {
      const page=Number(globalPageMatch[1]);
      const countRow=await env.DB.prepare(
        "SELECT COUNT(*) AS total FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE "+publicFilter
      ).first();
      const pages=Math.max(1,Math.ceil(Number(countRow?.total||0)/SITEMAP_PAGE_SIZE));
      if(!Number.isSafeInteger(page)||page<1||page>pages)return new Response("Sitemap page not found",{status:404});
      const rows=await env.DB.prepare(
        "SELECT d.slug,COALESCE(d.updated_at,d.published_at) AS lastmod FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE "+publicFilter+" ORDER BY d.published_at DESC LIMIT ? OFFSET ?"
      ).bind(SITEMAP_PAGE_SIZE,(page-1)*SITEMAP_PAGE_SIZE).all();
      const entries=(rows.results||[]).map(row=>
        urlEntry(SITE_ORIGIN+"/discovery/"+encodeURIComponent(row.slug),row.lastmod)
      ).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + '</urlset>');
    }

    const categoryPageMatch=pathname.match(/^\\/sitemap-category-([a-z0-9-]+)-(\\d+)\\.xml$/i);
    if(categoryPageMatch) {
      const slug=categoryPageMatch[1].toLowerCase();
      const page=Number(categoryPageMatch[2]);
      const category=await env.DB.prepare("SELECT id FROM discover_categories WHERE slug=? AND is_active=1 LIMIT 1").bind(slug).first();
      if(!category)return new Response("Category sitemap not found",{status:404});
      const countRow=await env.DB.prepare(\`SELECT COUNT(DISTINCT d.id) AS total
        FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
        JOIN discovery_categories dc ON dc.discovery_id=d.id
        WHERE \${publicFilter} AND dc.category_id=?\`).bind(category.id).first();
      const pages=Math.max(1,Math.ceil(Number(countRow?.total||0)/SITEMAP_PAGE_SIZE));
      if(!Number.isSafeInteger(page)||page<1||page>pages)return new Response("Category sitemap page not found",{status:404});
      const rows=await env.DB.prepare(\`SELECT DISTINCT d.slug,COALESCE(d.updated_at,d.published_at) AS lastmod
        FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
        JOIN discovery_categories dc ON dc.discovery_id=d.id
        WHERE \${publicFilter} AND dc.category_id=?
        ORDER BY d.published_at DESC LIMIT ? OFFSET ?\`)
        .bind(category.id,SITEMAP_PAGE_SIZE,(page-1)*SITEMAP_PAGE_SIZE).all();
      const entries=(rows.results||[]).map(row=>
        urlEntry(SITE_ORIGIN+"/discovery/"+encodeURIComponent(row.slug),row.lastmod)
      ).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + '</urlset>');
    }

    if (pathname === "/sitemap.xml") {
      const [countRow,categoryRows]=await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS total FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE "+publicFilter).first(),
        env.DB.prepare(\`SELECT c.id,c.slug,COUNT(DISTINCT CASE WHEN cp.visibility='public' THEN d.id END) AS total
          FROM discover_categories c
          LEFT JOIN discovery_categories dc ON dc.category_id=c.id
          LEFT JOIN discoveries d ON d.id=dc.discovery_id AND d.status='published' AND d.visibility='public'
          LEFT JOIN creator_profiles cp ON cp.id=d.creator_id AND cp.visibility='public'
          WHERE c.is_active=1 GROUP BY c.id,c.slug ORDER BY c.sort_order,c.name_en\`).all()
      ]);
      const total=Number(countRow?.total||0);
      const globalPages=Math.max(1,Math.ceil(total/SITEMAP_PAGE_SIZE));
      const children=[
        "<sitemap><loc>"+SITE_ORIGIN+"/sitemap-static.xml</loc></sitemap>",
        "<sitemap><loc>"+SITE_ORIGIN+"/sitemap-categories.xml</loc></sitemap>",
        "<sitemap><loc>"+SITE_ORIGIN+"/sitemap-creators.xml</loc></sitemap>"
      ];
      for(let page=1;page<=globalPages;page++){
        children.push("<sitemap><loc>"+SITE_ORIGIN+"/sitemap-discoveries-"+page+".xml</loc></sitemap>");
      }
      for(const category of (categoryRows.results||[])){
        const pages=Math.max(1,Math.ceil(Number(category.total||0)/SITEMAP_PAGE_SIZE));
        for(let page=1;page<=pages;page++){
          children.push("<sitemap><loc>"+SITE_ORIGIN+"/sitemap-category-"+encodeURIComponent(category.slug)+"-"+page+".xml</loc></sitemap>");
        }
      }
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        children.join("") + '</sitemapindex>');
    }
    return new Response("Sitemap not found", { status: 404 });
  } catch (error) {
    return new Response("Sitemap generation failed", { status: 503, headers: { "cache-control": "no-store" } });
  }
}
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
    const sitemapResponse = await sitemap(request, env, url.pathname);
    if (sitemapResponse) return secure(sitemapResponse);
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
