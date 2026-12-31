const FIREBASE_PROJECT_ID = "studio-5739835328-3b0c7";
const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let jwksCache = null;

export class DiscoverAuthError extends Error {
  constructor(status, code) {
    super(code);
    this.name = "DiscoverAuthError";
    this.status = status;
    this.code = code;
  }
}

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function decodeJsonPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

async function loadFirebaseJwks() {
  const now = Date.now();
  if (jwksCache && jwksCache.expiresAt > now) return jwksCache.keys;

  const response = await fetch(FIREBASE_JWKS_URL, {
    headers: { accept: "application/json" },
    cf: { cacheTtl: 3600, cacheEverything: true }
  });
  if (!response.ok) throw new DiscoverAuthError(503, "identity_provider_unavailable");

  const payload = await response.json();
  if (!Array.isArray(payload.keys) || payload.keys.length === 0) {
    throw new DiscoverAuthError(503, "identity_keys_unavailable");
  }

  const cacheControl = response.headers.get("cache-control") || "";
  const maxAge = Number(cacheControl.match(/max-age=(\d+)/i)?.[1] || 3600);
  jwksCache = {
    keys: payload.keys,
    expiresAt: now + Math.min(Math.max(maxAge, 300), 86400) * 1000
  };
  return jwksCache.keys;
}

export async function verifyFirebaseIdToken(token, projectId = FIREBASE_PROJECT_ID) {
  if (typeof token !== "string" || token.length > 12000) {
    throw new DiscoverAuthError(401, "invalid_token");
  }

  const parts = token.split(".");
  if (parts.length !== 3) throw new DiscoverAuthError(401, "invalid_token");

  let header;
  let claims;
  try {
    header = decodeJsonPart(parts[0]);
    claims = decodeJsonPart(parts[1]);
  } catch {
    throw new DiscoverAuthError(401, "invalid_token");
  }

  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new DiscoverAuthError(401, "invalid_token");
  }

  const keyData = (await loadFirebaseJwks()).find(key =>
    key.kid === header.kid && key.kty === "RSA" && key.use === "sig"
  );
  if (!keyData) {
    jwksCache = null;
    throw new DiscoverAuthError(401, "unknown_signing_key");
  }

  let publicKey;
  let validSignature = false;
  try {
    publicKey = await crypto.subtle.importKey(
      "jwk",
      keyData,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    validSignature = await crypto.subtle.verify(
      { name: "RSASSA-PKCS1-v1_5" },
      publicKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(parts[0] + "." + parts[1])
    );
  } catch {
    throw new DiscoverAuthError(401, "invalid_token");
  }
  if (!validSignature) throw new DiscoverAuthError(401, "invalid_token");

  const now = Math.floor(Date.now() / 1000);
  if (
    claims.aud !== projectId ||
    claims.iss !== "https://securetoken.google.com/" + projectId ||
    typeof claims.sub !== "string" ||
    claims.sub.length < 1 ||
    claims.sub.length > 128 ||
    !Number.isFinite(claims.exp) ||
    claims.exp <= now ||
    !Number.isFinite(claims.iat) ||
    claims.iat > now + 60 ||
    !Number.isFinite(claims.auth_time) ||
    claims.auth_time > now + 60 ||
    (claims.nbf !== undefined && claims.nbf > now + 60)
  ) {
    throw new DiscoverAuthError(401, "invalid_token_claims");
  }

  return claims;
}

export async function requireDiscoverUser(request, env) {
  const authorization = request.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new DiscoverAuthError(401, "authentication_required");

  const claims = await verifyFirebaseIdToken(match[1], env.FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID);
  if (claims.email_verified !== true || typeof claims.email !== "string" || !claims.email.includes("@")) {
    throw new DiscoverAuthError(403, "verified_email_required");
  }

  if (!env.DB) throw new DiscoverAuthError(503, "database_unavailable");

  const authSubject = claims.sub;
  const email = claims.email.trim().toLowerCase();
  const displayName = typeof claims.name === "string" ? claims.name.trim().slice(0, 100) : null;
  let existing = await env.DB.prepare(
    "SELECT id, auth_subject FROM discover_users WHERE auth_subject = ? LIMIT 1"
  ).bind(authSubject).first();

  // Keep existing creator/projects only when a unique verified email matches.
  if (!existing && claims.email_verified === true) {
    const result = await env.DB.prepare(
      "SELECT id, auth_subject FROM discover_users WHERE lower(email)=? AND email_verified=1 AND auth_provider='firebase' LIMIT 2"
    ).bind(email).all();
    const matches = Array.isArray(result?.results) ? result.results : [];
    if (matches.length === 1) {
      existing = matches[0];
      await env.DB.prepare(
        "UPDATE discover_users SET auth_subject=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND auth_provider='firebase'"
      ).bind(authSubject, existing.id).run();
    }
  }

  const userId = existing?.id || authSubject;
  try {
    await env.DB.prepare(
      `INSERT INTO discover_users
        (id, auth_provider, auth_subject, email, email_verified, display_name, preferred_language, last_login_at)
       VALUES (?, 'firebase', ?, ?, 1, ?, 'pt', CURRENT_TIMESTAMP)
       ON CONFLICT(auth_subject) DO UPDATE SET
         email=excluded.email,email_verified=1,
         display_name=COALESCE(excluded.display_name,discover_users.display_name),
         updated_at=CURRENT_TIMESTAMP,last_login_at=CURRENT_TIMESTAMP`
    ).bind(userId,authSubject,email,displayName).run();
  } catch {
    throw new DiscoverAuthError(409, "account_sync_conflict");
  }

  const user = await env.DB.prepare(
    `SELECT id,email,email_verified,display_name,preferred_language,account_status
     FROM discover_users WHERE id=? LIMIT 1`
  ).bind(userId).first();

  if (!user || user.account_status !== "active") {
    throw new DiscoverAuthError(403, "account_not_active");
  }

  // Bootstrap the verified platform owner account on sign-in. The exact email
  // match is checked only after Firebase ID-token verification and email verification.
  if (email === "nexaurenstore@gmail.com" && user.email_verified === 1) {
    await env.DB.prepare(
      `INSERT INTO admin_memberships
        (user_id, role, permissions_json, is_active, granted_by, granted_at, updated_at)
       VALUES (?, 'owner', '[]', 1, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET
         role='owner', is_active=1, updated_at=CURRENT_TIMESTAMP`
    ).bind(user.id).run();
  }

  return user;
}
