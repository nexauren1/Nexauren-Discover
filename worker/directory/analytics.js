const MAX_QUERY_LENGTH = 100;

function safeSearchQuery(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/\b(?:\+?\d[\d ()-]{7,}\d)\b/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
}

function requestContext(request) {
  const agent = String(request.headers.get("user-agent") || "").toLowerCase();
  const deviceType = /ipad|tablet/.test(agent)
    ? "tablet"
    : /mobi|android|iphone|ipod/.test(agent)
      ? "mobile"
      : "desktop";
  const country = String(request.cf?.country || request.headers.get("cf-ipcountry") || "").toUpperCase();
  let referrerHost = "";
  try {
    const referrer = new URL(request.headers.get("referer") || "");
    if (referrer.protocol === "https:" || referrer.protocol === "http:") {
      referrerHost = referrer.hostname.replace(/^www\./i, "").slice(0, 120);
    }
  } catch {
    // Direct visits and browsers that omit referrers remain valid.
  }
  return {
    countryCode: /^[A-Z]{2}$/.test(country) ? country : null,
    deviceType,
    referrerHost: referrerHost || null
  };
}

function classifyPage(pathname) {
  if (pathname === "/") return { pageType: "home", productSlug: null };
  const category = pathname.match(/^\/category\/([a-z0-9-]+)\/?$/i);
  if (category) return { pageType: "category", categorySlug: category[1], productSlug: null };
  const product = pathname.match(/^\/website\/([a-z0-9-]+)\/?$/i);
  if (product) return { pageType: "product", productSlug: product[1] };
  return { pageType: "public_page", productSlug: null };
}

async function insertEvent(env, record) {
  if (!env?.DB) return false;
  try {
    await env.DB.prepare(
      "INSERT INTO directory_analytics_events (id,event_type,page_path,page_type,product_slug,search_query,category_slug,result_count,referrer_host,country_code,device_type) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(
      crypto.randomUUID(),
      record.eventType,
      record.pagePath || "",
      record.pageType || "other",
      record.productSlug || null,
      record.searchQuery || null,
      record.categorySlug || null,
      Number.isInteger(record.resultCount) ? record.resultCount : null,
      record.referrerHost || null,
      record.countryCode || null,
      record.deviceType || null
    ).run();
    return true;
  } catch (error) {
    console.warn("Discover analytics event could not be stored", String(error?.message || "analytics_storage_failed").slice(0, 160));
    return false;
  }
}

export async function recordDirectoryPageView(env, request, response) {
  if (!env?.DB || request.method !== "GET" || response.status !== 200) return false;
  const agent=String(request.headers.get("user-agent")||"").toLowerCase();
  if(/bot|crawler|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegrambot|discordbot|twitterbot/.test(agent))return false;
  const contentType = String(response.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("text/html")) return false;
  const url = new URL(request.url);
  if (/^\/(?:admin|review(?:\/|$)|manage(?:\/|$)|api\/|mcp(?:\/|$))/.test(url.pathname)) return false;
  const pathname = url.pathname.length > 200 ? url.pathname.slice(0, 200) : url.pathname;
  const page = classifyPage(pathname);
  const context = requestContext(request);
  return insertEvent(env, {
    eventType: "page_view",
    pagePath: pathname,
    pageType: page.pageType,
    productSlug: page.productSlug,
    categorySlug: page.categorySlug,
    ...context
  });
}

export async function recordDirectorySearch(env, request, query, resultCount, categorySlug = "") {
  const searchQuery = safeSearchQuery(query);
  if (!env?.DB || searchQuery.length < 2) return false;
  const context = requestContext(request);
  let pagePath = "/";
  try {
    const source = new URL(request.headers.get("referer") || "");
    if (source.origin === new URL(request.url).origin) pagePath = source.pathname.slice(0, 200);
  } catch {
    // Omit unknown/external search origins from the report.
  }
  return insertEvent(env, {
    eventType: "search",
    pagePath,
    pageType: "search",
    searchQuery,
    categorySlug: String(categorySlug || "").slice(0, 64) || null,
    resultCount: Math.max(0, Math.min(1000, Number(resultCount) || 0)),
    ...context
  });
}

export { safeSearchQuery, classifyPage };
