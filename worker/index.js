const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()"
};

const FIREBASE_PROJECT_ID = "studio-5739835328-3b0c7";
const FIREBASE_ISSUER = "https://securetoken.google.com/" + FIREBASE_PROJECT_ID;
const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const PAGE_SIZE = 20;
const SITEMAP_PAGE_SIZE = 45000;
let signingKeysCache = null;
let signingKeysExpiry = 0;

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

function xml(body, status = 200) {
  return secure(new Response(body, {
    status,
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=900" }
  }));
}

function dbBinding(env) {
  const bindings = Object.entries(env || {}).filter(([, value]) =>
    value && typeof value.prepare === "function" && typeof value.batch === "function"
  );
  if (!bindings.length) return null;
  const preferred = bindings.find(([name]) => /^(DISCOVER_DB|DB)$/i.test(name));
  return (preferred || bindings[0])[1];
}

function parseJson(value, fallback) {
  if (value == null || value === "") return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}

function mapDiscovery(row) {
  if (!row) return null;
  return {
    ...row,
    is_featured: row.is_featured === 1 || row.is_featured === true,
    favorites_count: Number(row.favorites_count || 0),
    likes_count: Number(row.likes_count || 0),
    comments_count: Number(row.comments_count || 0),
    categories: parseJson(row.categories_json, []),
    tags: parseJson(row.tags_json, []),
    media: parseJson(row.media_json, []),
    links: parseJson(row.links_json, []),
    search_tokens: parseJson(row.search_tokens_json, [])
  };
}

function base64UrlBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const raw = atob(padded);
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

function decodeJwtPart(value) {
  return JSON.parse(new TextDecoder().decode(base64UrlBytes(value)));
}

async function firebaseSigningKeys() {
  const now = Date.now();
  if (signingKeysCache && now < signingKeysExpiry) return signingKeysCache;
  const response = await fetch(FIREBASE_JWKS_URL, { cf: { cacheTtl: 300, cacheEverything: true } });
  if (!response.ok) throw new Error("Não foi possível obter as chaves públicas de autenticação.");
  const body = await response.json();
  const cacheControl = response.headers.get("cache-control") || "";
  const maxAge = Number((cacheControl.match(/max-age=(\d+)/i) || [])[1] || 3600);
  signingKeysCache = Array.isArray(body.keys) ? body.keys : [];
  signingKeysExpiry = now + Math.max(300, Math.min(maxAge, 86400)) * 1000;
  return signingKeysCache;
}

async function verifyFirebaseToken(token) {
  if (!token || token.length > 12000) throw new Error("Sessão inválida.");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Sessão inválida.");
  const header = decodeJwtPart(parts[0]);
  const claims = decodeJwtPart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("Assinatura de sessão inválida.");
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== FIREBASE_PROJECT_ID || claims.iss !== FIREBASE_ISSUER ||
      typeof claims.sub !== "string" || !claims.sub ||
      !Number.isFinite(claims.exp) || claims.exp <= now ||
      !Number.isFinite(claims.iat) || claims.iat > now + 60 ||
      !Number.isFinite(claims.auth_time) || claims.auth_time > now + 60) {
    throw new Error("A sessão expirou ou não pertence a esta plataforma.");
  }
  const jwk = (await firebaseSigningKeys()).find(key => key.kid === header.kid);
  if (!jwk) {
    signingKeysExpiry = 0;
    const refreshed = await firebaseSigningKeys();
    const replacement = refreshed.find(key => key.kid === header.kid);
    if (!replacement) throw new Error("A chave da sessão já não é válida.");
    return verifyTokenSignature(parts, replacement, claims);
  }
  return verifyTokenSignature(parts, jwk, claims);
}

async function verifyTokenSignature(parts, jwk, claims) {
  const key = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", key, base64UrlBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!valid) throw new Error("A assinatura da sessão não é válida.");
  return claims;
}

async function userFromRequest(request, required = false, verified = false) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    if (required) throw Object.assign(new Error("Inicia sessão para continuar."), { status: 401 });
    return null;
  }
  let claims;
  try { claims = await verifyFirebaseToken(token); }
  catch (error) { throw Object.assign(error, { status: 401 }); }
  if (verified && claims.email_verified !== true) {
    throw Object.assign(new Error("Confirma o teu endereço de email para continuar."), { status: 403 });
  }
  return claims;
}

async function ensureUser(db, claims) {
  const now = Date.now();
  await db.prepare(`
    INSERT INTO users (uid, email, email_verified, display_name, photo_url, preferred_language, created_at, updated_at, last_login_at)
    VALUES (?, ?, ?, ?, ?, 'pt', ?, ?, ?)
    ON CONFLICT(uid) DO UPDATE SET
      email = excluded.email,
      email_verified = excluded.email_verified,
      display_name = CASE WHEN excluded.display_name <> '' THEN excluded.display_name ELSE users.display_name END,
      photo_url = COALESCE(excluded.photo_url, users.photo_url),
      updated_at = excluded.updated_at,
      last_login_at = excluded.last_login_at
  `).bind(
    claims.sub, claims.email || "", claims.email_verified === true ? 1 : 0,
    claims.name || "", claims.picture || null, now, now, now
  ).run();
}

function requireDatabase(env) {
  const db = dbBinding(env);
  if (!db) throw Object.assign(new Error("O binding D1 ainda não está disponível no Worker. Confirma a associação da base de dados."), { status: 503 });
  return db;
}

async function readJson(request, max = 65536) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > max) throw Object.assign(new Error("O pedido é demasiado grande."), { status: 413 });
  let data;
  try { data = await request.json(); } catch { throw Object.assign(new Error("O conteúdo enviado não é JSON válido."), { status: 400 }); }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw Object.assign(new Error("Formato de dados inválido."), { status: 400 });
  return data;
}

function cleanText(value, max, fallback = "") {
  return String(value ?? fallback).trim().slice(0, max);
}

function slugify(value) {
  return cleanText(value, 100).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "project";
}

function parseList(value, limit = 8, maxLength = 64) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(item => cleanText(item, maxLength)).filter(Boolean))].slice(0, limit);
}

function jsonText(value) {
  return JSON.stringify(Array.isArray(value) ? value : []);
}

function cursorEncode(row) {
  return btoa(String(row.published_at || 0) + "|" + row.id).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function cursorDecode(value) {
  if (!value) return null;
  try {
    const [publishedAt, id] = atob(value.replace(/-/g, "+").replace(/_/g, "/")).split("|");
    const timestamp = Number(publishedAt);
    return Number.isFinite(timestamp) && id ? { publishedAt: timestamp, id } : null;
  } catch { return null; }
}

async function listDiscoveries(db, url) {
  const category = cleanText(url.searchParams.get("category"), 80);
  const cursor = cursorDecode(url.searchParams.get("cursor"));
  const limit = Math.max(1, Math.min(Number(url.searchParams.get("limit") || PAGE_SIZE), PAGE_SIZE));
  const conditions = ["status = 'published'", "visibility = 'public'"];
  const params = [];
  if (category) { conditions.push("category_id = ?"); params.push(category); }
  if (cursor) {
    conditions.push("(published_at < ? OR (published_at = ? AND id < ?))");
    params.push(cursor.publishedAt, cursor.publishedAt, cursor.id);
  }
  const rows = await db.prepare(
    `SELECT * FROM discoveries WHERE ${conditions.join(" AND ")} ORDER BY published_at DESC, id DESC LIMIT ?`
  ).bind(...params, limit + 1).all();
  const data = rows.results || [];
  const hasMore = data.length > limit;
  const visible = data.slice(0, limit);
  return {
    items: visible.map(mapDiscovery),
    hasMore,
    nextCursor: hasMore && visible.length ? cursorEncode(visible[visible.length - 1]) : null
  };
}

async function getPublicDiscovery(db, slugOrId) {
  const row = await db.prepare(`
    SELECT * FROM discoveries
    WHERE (slug = ? OR id = ?) AND status = 'published' AND visibility = 'public'
    LIMIT 1
  `).bind(slugOrId, slugOrId).first();
  return mapDiscovery(row);
}

async function searchPublic(db, term) {
  const q = cleanText(term, 100).replace(/[\%_]/g, "");
  if (q.length < 2) return [];
  const words = q.split(/\s+/).filter(Boolean).slice(0, 5);
  const where = words.map(() => "(search_text LIKE ? OR title LIKE ? OR creator_name LIKE ?)").join(" AND ");
  const values = words.flatMap(word => {
    const part = "%" + word + "%";
    return [part, part, part];
  });
  const result = await db.prepare(`
    SELECT * FROM discoveries WHERE status = 'published' AND visibility = 'public'
      AND ${where}
    ORDER BY is_featured DESC, published_at DESC LIMIT 20
  `).bind(...values).all();
  return (result.results || []).map(mapDiscovery);
}

async function accountData(db, claims) {
  await ensureUser(db, claims);
  const creator = await db.prepare("SELECT * FROM creator_profiles WHERE uid = ? LIMIT 1").bind(claims.sub).first();
  const user = await db.prepare("SELECT uid, email, email_verified, display_name, photo_url, preferred_language, created_at, updated_at FROM users WHERE uid = ?").bind(claims.sub).first();
  return { user, creator, isAdmin: claims.admin === true };
}

async function createCreator(db, claims, data) {
  const handle = cleanText(data.handle, 30).toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(handle)) {
    throw Object.assign(new Error("O identificador deve ter 3–30 caracteres, com letras minúsculas, números ou hífen."), { status: 400 });
  }
  const existing = await db.prepare("SELECT uid FROM creator_profiles WHERE uid = ? OR handle = ? LIMIT 1").bind(claims.sub, handle).first();
  if (existing) throw Object.assign(new Error(existing.uid === claims.sub ? "Esta conta já tem um perfil de criador." : "Este identificador já está a ser utilizado."), { status: 409 });
  const name = cleanText(data.public_name, 80);
  if (name.length < 2) throw Object.assign(new Error("Introduz um nome público com pelo menos 2 caracteres."), { status: 400 });
  const kind = ["person", "team", "business", "studio", "organization"].includes(data.account_kind) ? data.account_kind : "person";
  const language = ["pt", "en", "es", "zh-Hans", "hi", "ar", "fr", "bn", "id", "ur"].includes(data.profile_language) ? data.profile_language : "pt";
  const now = Date.now();
  try {
    await db.prepare(`
      INSERT INTO creator_profiles
      (uid, handle, public_name, account_kind, headline, biography, avatar_url, website_url, country_code, region, profile_language, visibility, expertise_json, verification_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'public', '[]', 'unverified', ?, ?)
    `).bind(
      claims.sub, handle, name, kind, cleanText(data.headline, 120),
      cleanText(data.biography, 2400), claims.picture || null, null,
      cleanText(data.country_code, 2), cleanText(data.region, 80),
      language, now, now
    ).run();
  } catch (error) {
    if (/unique/i.test(error.message || "")) throw Object.assign(new Error("Este identificador já está a ser utilizado."), { status: 409 });
    throw error;
  }
  return db.prepare("SELECT * FROM creator_profiles WHERE uid = ?").bind(claims.sub).first();
}

function validateDraft(data) {
  const title = cleanText(data.title, 80);
  const tagline = cleanText(data.tagline, 100);
  const shortDescription = cleanText(data.short_description, 280);
  const description = cleanText(data.description_markdown, 8000);
  const type = ["software","website","physical_product","digital_product","music_audio","book_writing","video_film","business_service","education_project","game","art_design","other"].includes(data.item_type) ? data.item_type : "other";
  const language = ["pt","en","multi","other"].includes(data.language_code) ? data.language_code : "pt";
  const categoryId = cleanText(data.category_id, 80);
  const primaryUrl = cleanText(data.primary_url, 500);
  const tags = parseList(data.tags, 5, 40);
  const coverUrl = cleanText(data.cover_url, 1000);
  if (title.length < 3 || tagline.length < 5 || shortDescription.length < 20) {
    throw Object.assign(new Error("Preenche o nome, a frase de apresentação e uma descrição com pelo menos 20 caracteres."), { status: 400 });
  }
  if (primaryUrl && !/^https:\/\//i.test(primaryUrl)) throw Object.assign(new Error("A ligação oficial deve começar por https://."), { status: 400 });
  if (coverUrl && !/^https:\/\//i.test(coverUrl)) throw Object.assign(new Error("A imagem de capa deve começar por https://."), { status: 400 });
  return { title, tagline, shortDescription, description, type, language, categoryId, primaryUrl, tags, coverUrl };
}

async function saveDraft(db, claims, data, id = null) {
  const creator = await db.prepare("SELECT * FROM creator_profiles WHERE uid = ?").bind(claims.sub).first();
  if (!creator) throw Object.assign(new Error("Cria primeiro o teu perfil de criador."), { status: 403 });
  const draft = validateDraft(data);
  const category = await db.prepare("SELECT * FROM categories WHERE id = ? AND is_active = 1").bind(draft.categoryId).first();
  if (!category) throw Object.assign(new Error("Escolhe uma categoria disponível."), { status: 400 });
  const now = Date.now();
  const media = draft.coverUrl ? [{ role: "cover", url: draft.coverUrl, alt_text: draft.title }] : [];
  const links = draft.primaryUrl ? [{ type: "website", label: "Website oficial", url: draft.primaryUrl }] : [];
  const searchText = [draft.title, draft.tagline, draft.shortDescription, draft.description, ...draft.tags].join(" ");
  const searchTokens = [...new Set(searchText.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(x => x.length > 1))].slice(0, 8);
  const categories = [{ id: category.id, is_primary: true, name_pt: category.name_pt, name_en: category.name_en }];
  if (id) {
    const old = await db.prepare("SELECT id FROM discoveries WHERE id = ? AND creator_uid = ? AND status = 'draft' AND submission_status <> 'pending_review'").bind(id, claims.sub).first();
    if (!old) throw Object.assign(new Error("Este rascunho não existe ou já está em revisão."), { status: 404 });
    await db.prepare(`
      UPDATE discoveries SET
        title = ?, tagline = ?, short_description = ?, description_markdown = ?,
        primary_url = ?, language_code = ?, item_type = ?, category_id = ?, primary_category = ?,
        categories_json = ?, tags_json = ?, media_json = ?, links_json = ?,
        search_tokens_json = ?, search_text = ?, updated_at = ?,
        submission_status = CASE WHEN submission_status = 'changes_requested' THEN 'changes_requested' ELSE 'not_submitted' END
      WHERE id = ? AND creator_uid = ?
    `).bind(
      draft.title, draft.tagline, draft.shortDescription, draft.description, draft.primaryUrl || null,
      draft.language, draft.type, category.id, category.name_pt,
      jsonText(categories), jsonText(draft.tags), jsonText(media), jsonText(links),
      jsonText(searchTokens), searchText, now, id, claims.sub
    ).run();
    return id;
  }
  const projectId = crypto.randomUUID();
  const slug = slugify(draft.title) + "-" + projectId.slice(0, 8);
  await db.prepare(`
    INSERT INTO discoveries (
      id, slug, creator_uid, creator_name, creator_handle, item_type, title, tagline,
      short_description, description_markdown, primary_url, language_code, pricing_model,
      category_id, primary_category, categories_json, tags_json, media_json, links_json,
      search_tokens_json, search_text, status, visibility, is_featured, favorites_count,
      likes_count, comments_count, created_at, updated_at, published_at, submission_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_applicable', ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'private', 0, 0, 0, 0, ?, ?, NULL, 'not_submitted')
  `).bind(
    projectId, slug, claims.sub, creator.public_name, creator.handle, draft.type,
    draft.title, draft.tagline, draft.shortDescription, draft.description,
    draft.primaryUrl || null, draft.language, category.id, category.name_pt,
    jsonText(categories), jsonText(draft.tags), jsonText(media), jsonText(links),
    jsonText(searchTokens), searchText, now, now
  ).run();
  return projectId;
}

async function submitDraft(db, claims, id) {
  const row = await db.prepare("SELECT * FROM discoveries WHERE id = ? AND creator_uid = ? AND status = 'draft'").bind(id, claims.sub).first();
  if (!row) throw Object.assign(new Error("Rascunho não encontrado."), { status: 404 });
  if (row.submission_status === "pending_review") throw Object.assign(new Error("Este projeto já está em revisão."), { status: 409 });
  const item = mapDiscovery(row);
  if (item.title.length < 3 || item.tagline.length < 5 || item.short_description.length < 20 ||
      (item.description_markdown || "").trim().length < 80 || !/^https:\/\//i.test(item.primary_url || "") ||
      !item.category_id || !item.tags.length) {
    throw Object.assign(new Error("Completa a descrição (80 caracteres), ligação HTTPS, categoria e pelo menos uma etiqueta antes de enviar."), { status: 400 });
  }
  const now = Date.now();
  await db.batch([
    db.prepare(`INSERT INTO discovery_submissions (id, discovery_id, creator_uid, title, submitted_at, status, creator_message)
      VALUES (?, ?, ?, ?, ?, 'pending_review', '')
      ON CONFLICT(discovery_id) DO UPDATE SET title = excluded.title, submitted_at = excluded.submitted_at, status = 'pending_review', creator_message = ''`)
      .bind(id, id, claims.sub, row.title, now),
    db.prepare("UPDATE discoveries SET submission_status = 'pending_review', updated_at = ? WHERE id = ? AND creator_uid = ?").bind(now, id, claims.sub)
  ]);
}

async function handleApi(request, env, url) {
  const db = requireDatabase(env);
  const method = request.method.toUpperCase();
  const path = url.pathname.replace(/\/$/, "");
  if (method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS", "access-control-allow-headers": "authorization,content-type" } });

  if (path === "/api/v1/health" && (method === "GET" || method === "HEAD")) {
    const check = await db.prepare("SELECT 1 AS ready").first();
    return json({ ok: true, service: "nexauren-discover", frontend: "html-css-javascript", database: check?.ready === 1 ? "d1" : "unavailable" });
  }

  if (path === "/api/v1/categories" && method === "GET") {
    const result = await db.prepare("SELECT id, id AS slug, name_pt, name_en, description_pt, description_en, types_json, suggested_tags_json, sort_order FROM categories WHERE is_active = 1 ORDER BY sort_order, name_pt").all();
    return json({ categories: (result.results || []).map(row => ({ ...row, name: { pt: row.name_pt, en: row.name_en }, description: { pt: row.description_pt, en: row.description_en }, types: parseJson(row.types_json, []), suggested_tags: parseJson(row.suggested_tags_json, []) })) });
  }

  if (path === "/api/v1/discoveries" && method === "GET") return json(await listDiscoveries(db, url));
  if (path === "/api/v1/search" && method === "GET") return json({ items: await searchPublic(db, url.searchParams.get("q") || "") });

  const publicDetail = path.match(/^\/api\/v1\/discoveries\/([^/]+)$/);
  if (publicDetail && method === "GET") {
    const item = await getPublicDiscovery(db, decodeURIComponent(publicDetail[1]));
    if (!item) return json({ error: "not_found", message: "Esta descoberta não existe ou não está publicada." }, 404);
    return json({ item });
  }

  const creatorPublic = path.match(/^\/api\/v1\/creators\/([^/]+)$/);
  if (creatorPublic && method === "GET") {
    const creator = await db.prepare("SELECT uid, handle, public_name, account_kind, headline, biography, avatar_url, website_url, country_code, region, profile_language, expertise_json, verification_status FROM creator_profiles WHERE handle = ? AND visibility = 'public' LIMIT 1").bind(decodeURIComponent(creatorPublic[1])).first();
    if (!creator) return json({ error: "not_found" }, 404);
    creator.expertise = parseJson(creator.expertise_json, []);
    const projects = await db.prepare("SELECT * FROM discoveries WHERE creator_uid = ? AND status = 'published' AND visibility = 'public' ORDER BY published_at DESC LIMIT 20").bind(creator.uid).all();
    return json({ creator, items: (projects.results || []).map(mapDiscovery) });
  }

  const claims = await userFromRequest(request, true, false);
  await ensureUser(db, claims);

  if (path === "/api/v1/me/account" && method === "GET") return json(await accountData(db, claims));

  if (path === "/api/v1/me/creator" && method === "GET") {
    const creator = await db.prepare("SELECT * FROM creator_profiles WHERE uid = ?").bind(claims.sub).first();
    return json({ creator: creator ? { ...creator, expertise: parseJson(creator.expertise_json, []) } : null });
  }
  if (path === "/api/v1/me/creator" && method === "POST") {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma primeiro o teu email."), { status: 403 });
    const data = await readJson(request);
    const creator = await createCreator(db, claims, data);
    return json({ creator }, 201);
  }

  if (path === "/api/v1/me/saved" && method === "GET") {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma o teu email para aceder aos guardados."), { status: 403 });
    const result = await db.prepare(`
      SELECT d.* FROM saved_discoveries s
      JOIN discoveries d ON d.id = s.discovery_id
      WHERE s.uid = ? AND d.status = 'published' AND d.visibility = 'public'
      ORDER BY s.saved_at DESC LIMIT 40
    `).bind(claims.sub).all();
    return json({ items: (result.results || []).map(mapDiscovery) });
  }

  const savedRoute = path.match(/^\/api\/v1\/me\/saved\/([^/]+)$/);
  if (savedRoute && (method === "PUT" || method === "DELETE")) {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma o teu email para guardar descobertas."), { status: 403 });
    const id = decodeURIComponent(savedRoute[1]);
    if (method === "DELETE") {
      await db.prepare("DELETE FROM saved_discoveries WHERE uid = ? AND discovery_id = ?").bind(claims.sub, id).run();
      await db.prepare("UPDATE discoveries SET favorites_count = MAX(0, favorites_count - 1) WHERE id = ?").bind(id).run();
      return json({ ok: true, saved: false });
    }
    const item = await db.prepare("SELECT id FROM discoveries WHERE id = ? AND status = 'published' AND visibility = 'public'").bind(id).first();
    if (!item) throw Object.assign(new Error("Esta descoberta não está disponível."), { status: 404 });
    const existing = await db.prepare("SELECT 1 FROM saved_discoveries WHERE uid = ? AND discovery_id = ?").bind(claims.sub, id).first();
    if (!existing) {
      await db.batch([
        db.prepare("INSERT OR IGNORE INTO saved_discoveries (uid, discovery_id, saved_at) VALUES (?, ?, ?)").bind(claims.sub, id, Date.now()),
        db.prepare("UPDATE discoveries SET favorites_count = favorites_count + 1 WHERE id = ?").bind(id)
      ]);
    }
    return json({ ok: true, saved: true });
  }

  const likeRoute = path.match(/^\/api\/v1\/me\/likes\/([^/]+)$/);
  if (likeRoute && (method === "PUT" || method === "DELETE")) {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma o teu email para gostar de projetos."), { status: 403 });
    const id = decodeURIComponent(likeRoute[1]);
    const item = await db.prepare("SELECT id FROM discoveries WHERE id = ? AND status = 'published' AND visibility = 'public'").bind(id).first();
    if (!item) throw Object.assign(new Error("Esta descoberta não está disponível."), { status: 404 });
    if (method === "PUT") {
      await db.batch([
        db.prepare("INSERT OR IGNORE INTO discovery_likes (uid, discovery_id, created_at) VALUES (?, ?, ?)").bind(claims.sub, id, Date.now()),
        db.prepare("UPDATE discoveries SET likes_count = (SELECT COUNT(*) FROM discovery_likes WHERE discovery_id = ?) WHERE id = ?").bind(id, id)
      ]);
    } else {
      await db.batch([
        db.prepare("DELETE FROM discovery_likes WHERE uid = ? AND discovery_id = ?").bind(claims.sub, id),
        db.prepare("UPDATE discoveries SET likes_count = (SELECT COUNT(*) FROM discovery_likes WHERE discovery_id = ?) WHERE id = ?").bind(id, id)
      ]);
    }
    return json({ ok: true, liked: method === "PUT" });
  }

  const followRoute = path.match(/^\/api\/v1\/me\/following\/([^/]+)$/);
  if (followRoute && (method === "PUT" || method === "DELETE")) {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma o teu email para seguir criadores."), { status: 403 });
    const creatorUid = decodeURIComponent(followRoute[1]);
    if (creatorUid === claims.sub) throw Object.assign(new Error("Não podes seguir o teu próprio perfil."), { status: 400 });
    if (method === "PUT") {
      await db.prepare("INSERT OR IGNORE INTO creator_follows (follower_uid, creator_uid, created_at) SELECT ?, uid, ? FROM creator_profiles WHERE uid = ? AND visibility = 'public'").bind(claims.sub, Date.now(), creatorUid).run();
    } else {
      await db.prepare("DELETE FROM creator_follows WHERE follower_uid = ? AND creator_uid = ?").bind(claims.sub, creatorUid).run();
    }
    return json({ ok: true, following: method === "PUT" });
  }

  if (path === "/api/v1/me/discoveries" && method === "GET") {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma o teu email para aceder ao Estúdio."), { status: 403 });
    const rows = await db.prepare("SELECT * FROM discoveries WHERE creator_uid = ? ORDER BY updated_at DESC LIMIT 100").bind(claims.sub).all();
    return json({ items: (rows.results || []).map(mapDiscovery) });
  }
  if (path === "/api/v1/me/discoveries" && method === "POST") {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma o teu email para criar projetos."), { status: 403 });
    const id = await saveDraft(db, claims, await readJson(request));
    return json({ id }, 201);
  }
  const draftRoute = path.match(/^\/api\/v1\/me\/discoveries\/([^/]+)(?:\/(submit))?$/);
  if (draftRoute && draftRoute[2] === "submit" && method === "POST") {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma o teu email para enviar projetos."), { status: 403 });
    await submitDraft(db, claims, decodeURIComponent(draftRoute[1]));
    return json({ ok: true, status: "pending_review" });
  }
  if (draftRoute && !draftRoute[2] && method === "PUT") {
    if (claims.email_verified !== true) throw Object.assign(new Error("Confirma o teu email para editar projetos."), { status: 403 });
    const id = decodeURIComponent(draftRoute[1]);
    await saveDraft(db, claims, await readJson(request), id);
    return json({ ok: true, id });
  }

  if (path === "/api/v1/admin/submissions" && method === "GET") {
    if (claims.admin !== true) throw Object.assign(new Error("Esta área é reservada à moderação."), { status: 403 });
    const rows = await db.prepare(`
      SELECT s.id, s.discovery_id AS id, s.title, s.submitted_at, s.status, d.item_type
      FROM discovery_submissions s JOIN discoveries d ON d.id = s.discovery_id
      WHERE s.status = 'pending_review' ORDER BY s.submitted_at ASC LIMIT 100
    `).all();
    return json({ items: rows.results || [] });
  }
  const approveRoute = path.match(/^\/api\/v1\/admin\/submissions\/([^/]+)\/approve$/);
  if (approveRoute && method === "POST") {
    if (claims.admin !== true) throw Object.assign(new Error("Esta área é reservada à moderação."), { status: 403 });
    const id = decodeURIComponent(approveRoute[1]);
    const submission = await db.prepare("SELECT * FROM discovery_submissions WHERE id = ? AND status = 'pending_review'").bind(id).first();
    if (!submission) throw Object.assign(new Error("A submissão já não está pendente."), { status: 404 });
    const now = Date.now();
    await db.batch([
      db.prepare("UPDATE discoveries SET status = 'published', visibility = 'public', submission_status = 'approved', published_at = ?, updated_at = ?, is_featured = 0 WHERE id = ? AND status = 'draft'").bind(now, now, id),
      db.prepare("UPDATE discovery_submissions SET status = 'approved', reviewer_uid = ?, reviewed_at = ?, moderator_message = '' WHERE id = ?").bind(claims.sub, now, id)
    ]);
    return json({ ok: true, status: "published" });
  }

  return json({ error: "not_found", message: "Rota de API não encontrada." }, 404);
}

function xmlEscape(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function isoDate(value) {
  const n = Number(value || 0);
  return n > 0 ? new Date(n).toISOString().slice(0, 10) : "";
}

async function sitemapResponse(db, url, pageIndex = null) {
  const base = "https://discover.nexaurenstory.com";
  const countRow = await db.prepare("SELECT COUNT(*) AS total FROM discoveries WHERE status = 'published' AND visibility = 'public'").first();
  const total = Number(countRow?.total || 0);
  const pageCount = Math.max(1, Math.ceil(total / SITEMAP_PAGE_SIZE));
  if (pageIndex === null && total > SITEMAP_PAGE_SIZE) {
    const body = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      Array.from({ length: pageCount }, (_, i) => `<sitemap><loc>${base}/sitemap-${i + 1}.xml</loc></sitemap>`).join("\n") +
      "\n</sitemapindex>";
    return xml(body);
  }
  const page = pageIndex === null ? 1 : Math.max(1, Math.min(pageIndex, pageCount));
  const offset = (page - 1) * SITEMAP_PAGE_SIZE;
  const rows = await db.prepare(`
    SELECT slug, language_code, updated_at, published_at
    FROM discoveries WHERE status = 'published' AND visibility = 'public'
    ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?
  `).bind(SITEMAP_PAGE_SIZE, offset).all();
  const urls = (rows.results || []).map(row => {
    const locale = row.language_code === "en" ? "en" : "pt";
    const loc = base + "/" + locale + "/discovery/" + encodeURIComponent(row.slug);
    const lastmod = isoDate(row.updated_at || row.published_at);
    return `<url><loc>${xmlEscape(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`;
  }).join("\n");
  return xml(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
}

async function seoDiscovery(request, env, url, assets, slug) {
  const db = dbBinding(env);
  if (!db) return assets.fetch(new Request(new URL("/", url), request));
  const item = await getPublicDiscovery(db, slug);
  if (!item) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const asset = await assets.fetch(new Request(new URL("/", url), request));
  const source = await asset.text();
  const title = xmlEscape(item.title + " | Nexauren Discover");
  const description = xmlEscape(item.short_description || item.tagline || "Descobre projetos no Nexauren Discover.");
  const canonical = "https://discover.nexaurenstory.com/" + (item.language_code === "en" ? "en" : "pt") + "/discovery/" + encodeURIComponent(item.slug);
  const meta = `<title>${title}</title><meta name="description" content="${description}"><link rel="canonical" href="${xmlEscape(canonical)}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:type" content="article">`;
  const html = source.replace(/<title>[^<]*<\/title>/i, "").replace("</head>", meta + "</head>");
  const headers = new Headers(asset.headers);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "public, max-age=60, s-maxage=300");
  return secure(new Response(html, { status: asset.status, headers }));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/v1/health" || url.pathname === "/api/v1/health/") {
        if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD" });
        const db = dbBinding(env);
        const ready = db ? await db.prepare("SELECT 1 AS ready").first() : null;
        const response = json({ ok: true, service: "nexauren-discover", runtime: "cloudflare-worker", frontend: "html-css-javascript", backend: db && ready?.ready === 1 ? "d1" : "d1_not_bound" });
        return request.method === "HEAD" ? new Response(null, { status: response.status, headers: response.headers }) : response;
      }
      if (url.pathname === "/api/v1/" || url.pathname.startsWith("/api/v1/")) return await handleApi(request, env, url);

      if (url.pathname === "/robots.txt") {
        return secure(new Response("User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /account/\nDisallow: /admin/\nDisallow: /studio/\nSitemap: https://discover.nexaurenstory.com/sitemap.xml\n", {
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" }
        }));
      }
      if (url.pathname === "/sitemap.xml") return await sitemapResponse(requireDatabase(env), url);
      const sitemapPart = url.pathname.match(/^\/sitemap-(\d+)\.xml$/);
      if (sitemapPart) return await sitemapResponse(requireDatabase(env), url, Number(sitemapPart[1]));

      const detailPath = url.pathname.match(/^\/(?:pt|en)\/discovery\/([^/]+)\/?$/) || url.pathname.match(/^\/discovery\/([^/]+)\/?$/);
      if (detailPath && env.ASSETS) return await seoDiscovery(request, env, url, env.ASSETS, decodeURIComponent(detailPath[1]));

      if (!env.ASSETS) return json({ error: "static_assets_unavailable" }, 503);
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      if (url.pathname === "/" || url.pathname.endsWith(".html")) {
        headers.set("cache-control", "no-cache, no-store, must-revalidate");
      } else if (/\.(css|js|svg|png|webp|json|ico)$/i.test(url.pathname)) {
        headers.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
      }
      return secure(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
    } catch (error) {
      const status = Number(error?.status) || 500;
      if (status >= 500) console.error("Discover Worker error:", error?.stack || error?.message || error);
      return json({ error: status === 401 ? "unauthorized" : status === 403 ? "forbidden" : "request_failed", message: status >= 500 ? "Ocorreu um erro no serviço. Tenta novamente." : error.message }, status);
    }
  }
};
