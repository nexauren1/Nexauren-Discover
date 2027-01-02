const SITE_ORIGIN = "https://discover.nexaurenstory.com";
const SOCIAL_IMAGE = SITE_ORIGIN + "/favicon-512x512.png";
const SITEMAP_PAGE_SIZE = 45000;
const CRAWLER = /googlebot|google-inspectiontool|bingbot|yandex|duckduckbot|baiduspider|slurp|crawler|spider|headless|lighthouse|pagespeed|preview|facebookexternalhit|facebot|whatsapp|telegram|discord|twitterbot|linkedinbot|pinterest|slackbot|skypeuripreview|embedly|quora link preview|vkshare/i;

function htmlEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, function (char) {
    return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char];
  });
}
function xmlEscape(value) {
  return String(value ?? "").replace(/[<>&"']/g, function (char) {
    return { "<":"&lt;", ">":"&gt;", "&":"&amp;", '"':"&quot;", "'":"&apos;" }[char];
  });
}
function cleanText(value) {
  return String(value || "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/[*_>#~]/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}
function truncateText(value, maximum) {
  const max = maximum || 160;
  const text = cleanText(value);
  if (text.length <= max) return text;
  const shortened = text.slice(0, max - 1).replace(/\s+\S*$/, "").trim();
  return (shortened || text.slice(0, max - 1).trim()) + "…";
}
function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
function parseJsonList(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.map(function (item) {
      return cleanText(typeof item === "string" ? item : item && (item.name || item.title) || "");
    }).filter(Boolean).slice(0, 20);
  } catch { return []; }
}
function categoryLabel(value) {
  return cleanText(String(value || "Discovery").replace(/[-_]+/g, " "));
}
function setMeta(html, attribute, name, content) {
  const pattern = new RegExp("<meta\\b(?=[^>]*\\b" + attribute + "\\s*=\\s*['\"]" + name + "['\"])[^>]*>", "i");
  const tag = '<meta ' + attribute + '="' + htmlEscape(name) + '" content="' + htmlEscape(content) + '">';
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", tag + "\n</head>");
}
function setTitle(html, title) {
  const tag = "<title>" + htmlEscape(title) + "</title>";
  return /<title>[\s\S]*?<\/title>/i.test(html)
    ? html.replace(/<title>[\s\S]*?<\/title>/i, tag)
    : html.replace("</head>", tag + "\n</head>");
}
function applySocialMetadata(html, options) {
  const title = options.title;
  const description = options.description;
  const image = options.image || SOCIAL_IMAGE;
  const canonical = options.canonical;
  const privatePage = options.privatePage === true;
  const robots = privatePage ? "noindex,nofollow" : "index,follow,max-image-preview:large";
  html = setTitle(html, title);
  html = setMeta(html, "name", "description", description);
  html = setMeta(html, "name", "robots", robots);
  html = setMeta(html, "name", "googlebot", robots);
  if (privatePage) return html;

  html = html.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, "");
  html = html.replace("</head>", '<link rel="canonical" href="' + htmlEscape(canonical) + '">\n</head>');
  html = html.replace(/<html\b([^>]*)>/i, function (_match, attributes) {
    const cleaned = String(attributes || "").replace(/\s+lang=["'][^"']*["']/i, "");
    return '<html' + cleaned + ' lang="' + htmlEscape(options.language || "en") + '">';
  });
  const imageAlt = options.imageAlt || title;
  const language = options.language || "en";
  const tags = [
    ["property", "og:site_name", "Nexauren Discover"],
    ["property", "og:type", "website"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", canonical],
    ["property", "og:image", image],
    ["property", "og:image:secure_url", image],
    ["property", "og:image:alt", imageAlt],
    ["property", "og:image:width", "512"],
    ["property", "og:image:height", "512"],
    ["property", "og:image:type", "image/png"],
    ["property", "og:locale", String(language).toLowerCase() === "pt" ? "pt_PT" : "en_US"],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", image],
    ["name", "twitter:image:alt", imageAlt]
  ];
  tags.forEach(function (tag) { html = setMeta(html, tag[0], tag[1], tag[2]); });
  return html;
}

function xmlResponse(xml, method) {
  return new Response(method === "HEAD" ? null : xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
      "x-content-type-options": "nosniff"
    }
  });
}
function sitemapEntry(url, lastmod, imageUrl) {
  return "<url><loc>" + xmlEscape(url) + "</loc>" +
    (lastmod ? "<lastmod>" + xmlEscape(String(lastmod).slice(0, 10)) + "</lastmod>" : "") +
    (imageUrl ? "<image:image><image:loc>" + xmlEscape(imageUrl) + "</image:loc></image:image>" : "") +
    "</url>";
}
export async function handleSitemapRoute(request, env, pathname) {
  if (pathname === "/robots.txt") {
    return new Response(
      "User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /studio/\nDisallow: /login/\nDisallow: /register/\nDisallow: /forgot-password/\nDisallow: /welcome/\nSitemap: " + SITE_ORIGIN + "/sitemap.xml\n",
      { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } }
    );
  }
  const productSitemap = /^\/sitemap-products-\d+\.xml$/.test(pathname);
  if (pathname !== "/sitemap.xml" && pathname !== "/sitemap-static.xml" && !productSitemap) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "allow": "GET, HEAD" } });
  }
  if (!env.DB) return new Response("Sitemap database unavailable", { status: 503, headers: { "cache-control": "no-store" } });

  try {
    if (pathname === "/sitemap.xml") {
      const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE status='published'").first();
      const pages = Math.max(1, Math.ceil(Number(count && count.total || 0) / SITEMAP_PAGE_SIZE));
      const children = ['<sitemap><loc>' + SITE_ORIGIN + '/sitemap-static.xml</loc></sitemap>'];
      for (let page = 1; page <= pages; page += 1) {
        children.push('<sitemap><loc>' + SITE_ORIGIN + '/sitemap-products-' + page + '.xml</loc></sitemap>');
      }
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + children.join("") + "</sitemapindex>", request.method);
    }
    if (pathname === "/sitemap-static.xml") {
      const categories = await env.DB.prepare(
        "SELECT c.slug FROM directory_categories c WHERE c.is_active=1 AND EXISTS(" +
        "SELECT 1 FROM directory_sites s WHERE s.category_slug=c.slug AND s.status='published') ORDER BY c.sort_order,c.name"
      ).all();
      const staticPaths = ["/explore/", "/products/", "/recent/", "/collections/", "/pricing/", "/about/", "/help/", "/privacy/", "/terms/"];
      const entries = staticPaths.map(function (path) { return sitemapEntry(SITE_ORIGIN + path); }).concat(
        (categories.results || []).map(function (row) {
          return sitemapEntry(SITE_ORIGIN + "/category/" + encodeURIComponent(row.slug) + "/");
        })
      );
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries.join("") + "</urlset>", request.method);
    }
    const page = Number(pathname.match(/^\/sitemap-products-(\d+)\.xml$/)[1]);
    const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE status='published'").first();
    const pages = Math.max(1, Math.ceil(Number(count && count.total || 0) / SITEMAP_PAGE_SIZE));
    if (!Number.isSafeInteger(page) || page < 1 || page > pages) {
      return new Response("Product sitemap page not found", { status: 404, headers: { "cache-control": "no-store" } });
    }
    const rows = await env.DB.prepare(
      "SELECT slug,COALESCE(updated_at,published_at) AS lastmod," +
      "COALESCE(NULLIF(image_url,''),NULLIF(favicon_url,'')) AS image_url " +
      "FROM directory_sites WHERE status='published' ORDER BY published_at DESC LIMIT ? OFFSET ?"
    ).bind(SITEMAP_PAGE_SIZE, (page - 1) * SITEMAP_PAGE_SIZE).all();
    const entries = (rows.results || []).map(function (row) {
      return sitemapEntry(
        SITE_ORIGIN + "/item/" + encodeURIComponent(row.slug) + "/",
        row.lastmod,
        safeHttpsUrl(row.image_url)
      );
    }).join("");
    return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' +
      entries + "</urlset>", request.method);
  } catch {
    return new Response("Sitemap generation failed", { status: 503, headers: { "cache-control": "no-store" } });
  }
}

export function getProductSlug(pathname) {
  const match = String(pathname || "").match(/^\/item\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    const slug = decodeURIComponent(match[1]);
    return /^[a-z0-9][a-z0-9-]{0,179}$/.test(slug) ? slug : null;
  } catch { return null; }
}
export function legacyProductSlug(pathname) {
  const match = String(pathname || "").match(/^\/website\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    const slug = decodeURIComponent(match[1]);
    return /^[a-z0-9][a-z0-9-]{0,179}$/.test(slug) ? slug : null;
  } catch { return null; }
}
export async function findLegacyProductDestination(env, slug) {
  if (!slug || !env.DB) return "/explore/";
  const row = await env.DB.prepare(
    "SELECT slug,status,category_slug FROM directory_sites WHERE slug=? LIMIT 1"
  ).bind(slug).first();
  if (row && row.status === "published") return "/item/" + encodeURIComponent(row.slug) + "/";
  if (row && row.category_slug) return "/category/" + encodeURIComponent(row.category_slug) + "/";
  return "/explore/";
}
export async function getPublicProduct(env, slug) {
  if (!slug || !env.DB) return null;
  return await env.DB.prepare(
    "SELECT slug,website_name,website_url,category_slug,description,tagline,short_description,long_description," +
    "favicon_url,image_url,language_code,features_json,tags_json,published_at,updated_at " +
    "FROM directory_sites WHERE status='published' AND slug=? LIMIT 1"
  ).bind(slug).first();
}
async function relatedProducts(env, row) {
  if (!row || !row.category_slug || !env.DB) return [];
  const result = await env.DB.prepare(
    "SELECT slug,website_name,short_description,description,category_slug FROM directory_sites " +
    "WHERE status='published' AND category_slug=? AND slug<>? ORDER BY published_at DESC LIMIT 4"
  ).bind(row.category_slug, row.slug).all();
  return result.results || [];
}
function productParagraphs(value) {
  return String(value || "").split(/\n\s*\n/).map(cleanText).filter(Boolean).map(function (paragraph) {
    return "<p>" + htmlEscape(paragraph) + "</p>";
  }).join("");
}
export function renderProductForCrawler(row, related) {
  const name = cleanText(row.website_name) || "Discover this product";
  const category = categoryLabel(row.category_slug).toUpperCase();
  const image = safeHttpsUrl(row.image_url || row.favicon_url);
  const tagline = cleanText(row.tagline);
  const description = cleanText(row.short_description || row.description);
  const longDescription = row.long_description || row.description || description;
  const features = parseJsonList(row.features_json);
  const tags = parseJsonList(row.tags_json);
  const imageBlock = image ? '<div class="detail-art"><img src="' + htmlEscape(image) + '" alt="' + htmlEscape(name) + '"></div>' : "";
  const featuresBlock = features.length ? '<section><h2>What it offers</h2><ul>' +
    features.map(function (item) { return "<li>" + htmlEscape(item) + "</li>"; }).join("") + "</ul></section>" : "";
  const tagsBlock = tags.length ? '<section><h2>Topics</h2><ul>' +
    tags.map(function (item) { return "<li>" + htmlEscape(item) + "</li>"; }).join("") + "</ul></section>" : "";
  const relatedBlock = related && related.length ? '<section><h2>Similar products</h2><p>More approved products from the same category.</p><ul>' +
    related.map(function (item) {
      return '<li><a href="/item/' + encodeURIComponent(item.slug) + '/">' +
        htmlEscape(cleanText(item.website_name)) + "</a> — " +
        htmlEscape(truncateText(item.short_description || item.description, 140)) + "</li>";
    }).join("") + "</ul></section>" : "";
  const officialUrl = safeHttpsUrl(row.website_url);
  const visitLink = officialUrl ? '<p><a href="' + htmlEscape(officialUrl) + '" rel="nofollow noopener">Visit official website</a></p>' : "";
  return '<main><section><p>APPROVED DISCOVERY · ' + htmlEscape(category) + "</p>" + imageBlock +
    "<h1>" + htmlEscape(name) + "</h1>" +
    (tagline ? "<p>" + htmlEscape(tagline) + "</p>" : "") +
    (description ? "<p>" + htmlEscape(description) + "</p>" : "") + visitLink + "</section>" +
    '<section><h2>About this discovery</h2>' + productParagraphs(longDescription) + "</section>" +
    featuresBlock + tagsBlock + relatedBlock +
    '<p><a href="/category/' + encodeURIComponent(row.category_slug || "") + '/">Browse ' +
    htmlEscape(categoryLabel(row.category_slug)) + '</a> · <a href="/explore/">Back to Discover</a></p></main>';
}
export async function renderProductPrerender(env, row) {
  return renderProductForCrawler(row, await relatedProducts(env, row));
}
const LISTING_PAGES = {
  "/explore/": ["Explore useful discoveries", "Search approved products, tools, apps and businesses on Nexauren Discover."],
  "/products/": ["All approved products", "Browse the complete Nexauren Discover catalogue of approved products, tools, apps and independent services."],
  "/recent/": ["Recently added products", "Explore the newest approved products recently added to the Nexauren Discover catalogue."]
};
export async function getListingPrerender(env, pathname) {
  if (!env.DB) return null;
  const match = String(pathname).match(/^\/category\/([a-z0-9-]{1,60})\/$/);
  if (!match && !LISTING_PAGES[pathname]) return null;
  const category = match ? match[1] : "";
  try {
    const result = await env.DB.prepare(
      "SELECT slug,website_name,short_description,description FROM directory_sites " +
      "WHERE status='published' AND (?='' OR category_slug=?) ORDER BY published_at DESC LIMIT 100"
    ).bind(category, category).all();
    const rows = result.results || [];
    if (category && !rows.length) return null;
    const label = categoryLabel(category).replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    const page = category
      ? [label + " products", "Approved " + label + " products, tools and websites listed on Nexauren Discover."]
      : LISTING_PAGES[pathname];
    const items = rows.map(function (row) {
      return '<li><a href="/item/' + encodeURIComponent(row.slug) + '/">' + htmlEscape(cleanText(row.website_name)) +
        "</a> — " + htmlEscape(truncateText(row.short_description || row.description, 140)) + "</li>";
    }).join("");
    return {
      title: page[0] + " | Nexauren Discover",
      description: page[1],
      markup: '<main class="container"><h1>' + htmlEscape(page[0]) + "</h1><p>" + htmlEscape(page[1]) + "</p><ul>" + items + "</ul></main>"
    };
  } catch { return null; }
}
export function injectProductPrerender(html, markup) {
  const start = html.indexOf('<div id="app">');
  const end = html.indexOf("</body>", start);
  if (start < 0 || end < 0) return html;
  return html.slice(0, start) + '<div id="app">' + markup + "</div>\n" + html.slice(end);
}
export function isSocialCrawler(userAgent) {
  return CRAWLER.test(String(userAgent || ""));
}
export function applyProductMetadata(html, row, canonical) {
  const name = cleanText(row.website_name) || "Discover this product";
  const title = truncateText(name + " | Nexauren Discover", 70);
  const description = truncateText(row.short_description || row.description || row.tagline || row.long_description || name, 160);
  const image = safeHttpsUrl(row.image_url) || safeHttpsUrl(row.favicon_url) || SOCIAL_IMAGE;
  const language = String(row.language_code || "en");
  html = applySocialMetadata(html, { canonical:canonical, title:title, description:description, image:image, imageAlt:name, language:language });
  const data = {
    "@context":"https://schema.org",
    "@type":"WebPage",
    name:title,
    description:description,
    url:canonical,
    inLanguage:language,
    primaryImageOfPage:{"@type":"ImageObject",url:image,caption:name},
    mainEntity:{"@type":"CreativeWork",name:name,description:description,url:safeHttpsUrl(row.website_url)||canonical,inLanguage:language,image:image}
  };
  const script = '<script type="application/ld+json">' + JSON.stringify(data).replace(/</g, "\\u003c") + "</script>";
  const pattern = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i;
  return pattern.test(html) ? html.replace(pattern, script) : html.replace("</head>", script + "\n</head>");
}
export function applySiteMetadata(html, canonical, privatePage, listing) {
  const pathname = (() => { try { return new URL(canonical).pathname; } catch { return "/"; } })();
  const pageMetadata = {
    "/pricing/": {
      title: "Campaign packages | Nexauren Discover",
      description: "Promote your listing on Nexauren Discover with a clearly labelled, one-time sponsored campaign."
    },
    "/about/": {
      title: "About | Nexauren Discover",
      description: "What Nexauren Discover is and how products are approved and listed."
    },
    "/products/": {
      title: "All Approved Products | Nexauren Discover",
      description: "Browse the complete Nexauren Discover catalogue of approved products, tools, apps and independent services."
    },
    "/recent/": {
      title: "Recently Added Products | Nexauren Discover",
      description: "Explore the newest approved products recently added to the Nexauren Discover catalogue."
    }
  };
  const metadata = listing || pageMetadata[pathname] || {
    title: "Nexauren Discover — Discover something better",
    description: "Discover useful products, thoughtful tools, independent businesses and ideas worth exploring."
  };
  return applySocialMetadata(html, {canonical:canonical,title:metadata.title,description:metadata.description,image:SOCIAL_IMAGE,
    imageAlt:"Nexauren Discover — Discover useful products, thoughtful tools and independent projects",language:"en",privatePage:privatePage});
}
export function missingProductResponse() {
  const html = "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='robots' content='noindex,follow'><meta name='googlebot' content='noindex,follow'><title>Product not found | Nexauren Discover</title></head><body><main><h1>Product not found</h1><p>This public discovery is no longer available.</p><a href='/explore/'>Browse Discover</a></main></body></html>";
  return new Response(html, {status:404,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex,follow"}});
}
