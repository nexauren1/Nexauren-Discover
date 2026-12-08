export class PushError extends Error {
  constructor(status, code, details = undefined) {
    super(code);
    this.name = "PushError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let accessTokenCache = null;

function base64Url(value) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function decodePrivateKey(pem) {
  const base64 = String(pem || "").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  if (!base64) throw new PushError(503, "push_sender_key_invalid");
  const binary = atob(base64);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function getFcmAccessToken(env) {
  let credentials;
  try {
    credentials = JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON || "");
  } catch {
    throw new PushError(503, "push_sender_credentials_invalid");
  }
  if (!credentials?.client_email || !credentials?.private_key || !credentials?.project_id) {
    throw new PushError(503, "push_sender_credentials_invalid");
  }

  const now = Math.floor(Date.now() / 1000);
  if (accessTokenCache?.projectId === credentials.project_id && accessTokenCache.expiresAt > now + 60) {
    return { token: accessTokenCache.token, projectId: credentials.project_id };
  }

  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(JSON.stringify({
    iss: credentials.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  let privateKey;
  try {
    privateKey = await crypto.subtle.importKey(
      "pkcs8",
      decodePrivateKey(credentials.private_key),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"]
    );
  } catch {
    throw new PushError(503, "push_sender_key_invalid");
  }
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsigned)
  );
  const assertion = unsigned + "." + base64Url(new Uint8Array(signature));
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const tokenPayload = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenPayload.access_token) {
    throw new PushError(503, "push_sender_authentication_failed");
  }
  accessTokenCache = {
    token: tokenPayload.access_token,
    projectId: credentials.project_id,
    expiresAt: now + Math.max(120, Number(tokenPayload.expires_in || 3600))
  };
  return { token: tokenPayload.access_token, projectId: credentials.project_id };
}

export async function sendCreatorPublicationPush(db, env, discovery, origin) {
  const rows = await db.prepare(
    "SELECT DISTINCT ps.installation_id FROM creator_follows f " +
    "JOIN discover_push_subscriptions ps ON ps.user_id=f.follower_user_id " +
    "WHERE f.creator_profile_id=? ORDER BY ps.updated_at DESC LIMIT 1000"
  ).bind(discovery.creator_id).all();
  const installationIds = (rows?.results || [])
    .map(row => String(row.installation_id || ""))
    .filter(Boolean);

  if (!installationIds.length) {
    return {
      recipient_count: 0,
      accepted_count: 0,
      failed_count: 0,
      configured: Boolean(env.FCM_SERVICE_ACCOUNT_JSON),
      reason: "no_followers_with_push"
    };
  }
  if (!env.FCM_SERVICE_ACCOUNT_JSON) {
    return {
      recipient_count: installationIds.length,
      accepted_count: 0,
      failed_count: 0,
      configured: false,
      reason: "push_sender_not_configured"
    };
  }

  const { token: accessToken, projectId } = await getFcmAccessToken(env);
  const baseOrigin = String(origin || "https://discover.nexaurenstory.com");
  const targetUrl = new URL("/discovery/" + encodeURIComponent(discovery.slug), baseOrigin).toString();
  const notificationId = "discovery-" + String(discovery.id);
  const title = ("Nova descoberta de " + String(discovery.creator_name || "um criador")).slice(0, 80);
  const messageBody = String(discovery.title || discovery.tagline || "Uma nova descoberta foi publicada.").slice(0, 240);

  let accepted = 0;
  let failed = 0;
  let stale = 0;

  for (let index = 0; index < installationIds.length; index += 20) {
    const batch = installationIds.slice(index, index + 20);
    const outcomes = await Promise.all(batch.map(async installationId => {
      try {
        const result = await fetch(
          "https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(projectId) + "/messages:send",
          {
            method: "POST",
            headers: {
              authorization: "Bearer " + accessToken,
              "content-type": "application/json"
            },
            body: JSON.stringify({
              message: {
                fid: installationId,
                data: {
                  title,
                  body: messageBody,
                  link: targetUrl,
                  notificationId
                },
                webpush: {
                  headers: { TTL: "86400", Urgency: "high" }
                }
              }
            })
          }
        );
        if (result.ok) return { ok: true };
        const payload = await result.json().catch(() => ({}));
        const errorText = JSON.stringify(payload).toUpperCase();
        const invalidInstallation = result.status === 404 ||
          errorText.includes("UNREGISTERED") ||
          errorText.includes("FID_NOT_FOUND") ||
          errorText.includes("REGISTRATION_TOKEN_NOT_REGISTERED");
        if (invalidInstallation) {
          await db.prepare("DELETE FROM discover_push_subscriptions WHERE installation_id=?")
            .bind(installationId).run();
          return { ok: false, stale: true };
        }
        return { ok: false };
      } catch {
        return { ok: false };
      }
    }));

    for (const outcome of outcomes) {
      if (outcome.ok) accepted++;
      else {
        failed++;
        if (outcome.stale) stale++;
      }
    }
  }

  return {
    recipient_count: installationIds.length,
    accepted_count: accepted,
    failed_count: failed,
    removed_expired_tokens: stale,
    configured: true,
    target_url: targetUrl
  };
}

export async function getAdminPushOverview(db, env) {
  const [count, history] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS total FROM discover_push_subscriptions").first(),
    db.prepare(`SELECT id,title,body,target_url,recipient_count,sent_count,failed_count,created_at
      FROM discover_admin_notifications ORDER BY created_at DESC LIMIT 10`).all()
  ]);
  return {
    subscriber_count: Number(count?.total || 0),
    sender_configured: Boolean(env.FCM_SERVICE_ACCOUNT_JSON),
    history: history?.results || []
  };
}

export async function sendAdminPush(db, env, actor, body, origin) {
  const title = String(body.title || "").trim();
  const messageBody = String(body.body || "").trim();
  if (title.length < 2 || title.length > 80) throw new PushError(422, "notification_title_invalid");
  if (messageBody.length < 2 || messageBody.length > 240) throw new PushError(422, "notification_body_invalid");

  let target;
  try {
    target = new URL(String(body.target_url || "/"), origin);
  } catch {
    throw new PushError(422, "notification_link_invalid");
  }
  if (target.origin !== origin || target.username || target.password) {
    throw new PushError(422, "notification_link_must_be_internal");
  }

  const rows = await db.prepare(
    "SELECT installation_id FROM discover_push_subscriptions ORDER BY updated_at DESC LIMIT 1000"
  ).all();
  const installationIds = (rows?.results || []).map(row => String(row.installation_id || "")).filter(Boolean);
  if (!installationIds.length) throw new PushError(409, "no_push_subscribers");
  if (!env.FCM_SERVICE_ACCOUNT_JSON) throw new PushError(503, "push_sender_not_configured");

  const { token: accessToken, projectId } = await getFcmAccessToken(env);
  const notificationId = crypto.randomUUID();
  let accepted = 0;
  let failed = 0;
  let stale = 0;

  for (let index = 0; index < installationIds.length; index += 20) {
    const batch = installationIds.slice(index, index + 20);
    const outcomes = await Promise.all(batch.map(async installationId => {
      try {
        const result = await fetch(
          "https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(projectId) + "/messages:send",
          {
            method: "POST",
            headers: {
              authorization: "Bearer " + accessToken,
              "content-type": "application/json"
            },
            body: JSON.stringify({
              message: {
                fid: installationId,
                data: {
                  title,
                  body: messageBody,
                  link: target.toString(),
                  notificationId
                },
                webpush: {
                  headers: { TTL: "86400", Urgency: "normal" }
                }
              }
            })
          }
        );
        if (result.ok) return { ok: true };
        const payload = await result.json().catch(() => ({}));
        const errorText = JSON.stringify(payload).toUpperCase();
        const invalidToken = result.status === 404 ||
          errorText.includes("UNREGISTERED") ||
          errorText.includes("FID_NOT_FOUND") ||
          errorText.includes("REGISTRATION_TOKEN_NOT_REGISTERED");
        if (invalidToken) {
          await db.prepare("DELETE FROM discover_push_subscriptions WHERE installation_id=?").bind(installationId).run();
          return { ok: false, stale: true };
        }
        return { ok: false };
      } catch {
        return { ok: false };
      }
    }));
    for (const outcome of outcomes) {
      if (outcome.ok) accepted++;
      else {
        failed++;
        if (outcome.stale) stale++;
      }
    }
  }

  await db.prepare(`INSERT INTO discover_admin_notifications
    (id,title,body,target_url,audience,recipient_count,sent_count,failed_count,sent_by,created_at)
    VALUES (?,?,?,?,'all',?,?,?,?,CURRENT_TIMESTAMP)`)
    .bind(notificationId, title, messageBody, target.toString(), installationIds.length, accepted, failed, actor.id)
    .run();

  return {
    id: notificationId,
    recipient_count: installationIds.length,
    accepted_count: accepted,
    failed_count: failed,
    removed_expired_tokens: stale,
    target_url: target.toString()
  };
}
