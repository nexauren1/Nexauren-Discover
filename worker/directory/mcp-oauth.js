import { requireDiscoverUser } from "../discover/auth.js";

const ORIGIN = "https://discover.nexaurenstory.com";
const ISSUER = ORIGIN;
const RESOURCE = ORIGIN + "/mcp";
const SCOPES = ["discover.read", "discover.write"];
const NO_STORE = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...NO_STORE, ...headers } });
}
function html(body, status = 200) {
  const csp = [
    "default-src 'none'",
    "img-src 'self' https://www.gstatic.com",
    "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com",
    "style-src 'unsafe-inline'",
    "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://accounts.google.com https://firebaseinstallations.googleapis.com",
    "frame-src https://*.firebaseapp.com https://accounts.google.com https://*.google.com",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'"
  ].join("; ");
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", ...NO_STORE, "content-security-policy": csp } });
}
function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return [...data].map(value => value.toString(16).padStart(2, "0")).join("");
}
async function hash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
}
async function revokeTokenFamily(env, familyId) {
  if (!familyId) return;
  await env.DB.batch([
    env.DB.prepare("UPDATE mcp_oauth_token_families SET revoked_at=COALESCE(revoked_at,CURRENT_TIMESTAMP) WHERE token_family_id=?").bind(familyId),
    env.DB.prepare("UPDATE mcp_oauth_refresh_tokens SET revoked_at=COALESCE(revoked_at,CURRENT_TIMESTAMP) WHERE token_family_id=?").bind(familyId),
    env.DB.prepare("UPDATE mcp_oauth_tokens SET revoked_at=COALESCE(revoked_at,CURRENT_TIMESTAMP) WHERE token_family_id=?").bind(familyId)
  ]);
}
function safeRedirect(uri) {
  try {
    const url = new URL(uri);
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  } catch { return false; }
}
function formBody(request) {
  return request.formData();
}
function loginPage(requestId, clientName) {
  const safeId = String(requestId).replace(/[^a-f0-9]/g, "");
  const safeName = String(clientName).replace(/[&<>"']/g, "");
  return html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect Nexauren Discover</title><style>*{box-sizing:border-box}body{margin:0;background:#090d18;color:#f5f7ff;font:16px system-ui;min-height:100vh;display:grid;place-items:center;padding:24px}.card{width:min(440px,100%);background:#121a2b;border:1px solid #293650;border-radius:22px;padding:28px;box-shadow:0 24px 80px #0008}img{width:64px;height:64px;border-radius:16px}h1{font-size:25px;margin:18px 0 8px}p{color:#aab6cb;line-height:1.55}button{width:100%;margin-top:20px;padding:14px;border:1px solid #43516b;border-radius:11px;background:#fff;color:#202124;font-weight:650;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:12px}button:disabled{opacity:.55;cursor:not-allowed}button img{width:20px;height:20px}#status{min-height:24px;color:#ffc6a5;font-size:14px}</style><main class="card"><img src="/brand-icon.png" alt="Nexauren Discover"><h1>Connect Nexauren Discover</h1><p><b>${safeName || "ChatGPT"}</b> is requesting access to the Nexauren Discover catalogue and editorial tools. Continue with the Google account that administers Nexauren Discover. You can search the public catalogue, review submissions, prepare and edit listing previews, and publish or decline listings.</p><button id="google" type="button" disabled><img alt="" src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg">Continue with Google</button><p id="status" role="status">Preparing secure Google sign-in…</p><small>Only the authorized Nexauren Discover administrator account can approve this connection. Access tokens renew automatically. Sign in again after 90 days or if administrator access is revoked.</small></main><script>
const button=document.getElementById("google");
const status=document.getElementById("status");
let auth=null;
let GoogleAuthProvider=null;
let signInWithPopup=null;
let firebase=null;
let initialized=false;
let initializing=null;
const showError=(message)=>{status.textContent=message;button.disabled=false;};
async function prepareAuthentication(){
  if(initialized)return;
  if(initializing)return initializing;
  initializing=(async()=>{
    try{
      status.textContent="Preparing secure Google sign-in…";
      // Use the auth-only browser module shipped with the public Discover assets.
      // Its runtime config and Firebase SDK project match the Discover admin UI.
      firebase=await import("/js/firebase.js");
      if(!firebase.configured||!firebase.auth){
        throw new Error("The Discover Firebase Web configuration is incomplete. Check the Firebase settings used by the admin site.");
      }
      auth=firebase.auth;
      GoogleAuthProvider=firebase.GoogleAuthProvider;
      signInWithPopup=firebase.signInWithPopup;
      try{
        await firebase.setPersistence(auth,firebase.browserLocalPersistence);
      }catch(localError){
        console.warn("Firebase local persistence unavailable; trying IndexedDB persistence.",localError);
        await firebase.setPersistence(auth,firebase.indexedDBLocalPersistence);
      }
      await auth.authStateReady();
      initialized=true;
      button.disabled=false;
      status.textContent="";
    }catch(error){
      console.error("Discover MCP Firebase initialization failed:",error?.code||"initialization_error",error?.message||"");
      showError(error?.message||"Could not initialize the Discover Firebase authentication.");
    }finally{
      initializing=null;
    }
  })();
  return initializing;
}
button.addEventListener("click",async()=>{
  if(button.disabled)return;
  if(!initialized){
    button.disabled=true;
    await prepareAuthentication();
    return;
  }
  button.disabled=true;
  status.textContent="Opening Google sign-in…";
  try{
    const provider=new GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account"});
    // Match the admin interface: launch the Google popup directly in the
    // click handler after Firebase auth initialization has completed.
    const credential=await signInWithPopup(auth,provider);
    if(!credential?.user)throw new Error("Google did not return an authenticated user.");
    const idToken=await credential.user.getIdToken(true);
    status.textContent="Verifying administrator permissions…";
    const response=await fetch("/mcp/oauth/authorize",{
      method:"POST",
      headers:{"content-type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({request_id:"${safeId}",id_token:idToken})
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||"Administrator authorization failed.");
    let callback;
    try {
      callback=new URL(result.redirect);
    } catch {
      throw new Error("The authorization server returned an invalid callback URL.");
    }
    const loopback=callback.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(callback.hostname);
    if(callback.protocol!=="https:"&&!loopback){
      throw new Error("The authorization server returned an invalid callback URL.");
    }
    location.assign(callback.toString());
  }catch(error){
    const code=String(error?.code||"");
    const messages={
      "auth/popup-blocked":"The browser blocked the Google sign-in window. Allow pop-ups for this site and try again.",
      "auth/popup-closed-by-user":"Google sign-in was closed before completion.",
      "auth/unauthorized-domain":"The Discover domain is not authorized in Firebase Authentication.",
      "auth/operation-not-allowed":"Google sign-in is not enabled in Firebase Authentication.",
      "auth/network-request-failed":"Firebase could not reach its authentication service. Check the connection and try again."
    };
    const message=messages[code]||error?.message||"Unable to authorize with Google.";
    console.error("Discover MCP Google sign-in failed:",code||"unknown_error",error?.message||"");
    showError(message);
  }
});
prepareAuthentication();
</script></html></html>`);
}

export async function handleMcpOAuthRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "Authorization, Content-Type" } });

  if (path === "/.well-known/oauth-protected-resource/mcp" || path === "/.well-known/oauth-protected-resource") {
    return json({ resource: RESOURCE, authorization_servers: [ISSUER], scopes_supported: SCOPES, bearer_methods_supported: ["header"], resource_documentation: ORIGIN + "/info" });
  }
  if (path === "/.well-known/oauth-authorization-server") {
    return json({ issuer: ISSUER, authorization_endpoint: ISSUER + "/mcp/oauth/authorize", token_endpoint: ISSUER + "/mcp/oauth/token", revocation_endpoint: ISSUER + "/mcp/oauth/revoke", registration_endpoint: ISSUER + "/mcp/oauth/register", revocation_endpoint_auth_methods_supported: ["none"], response_types_supported: ["code"], response_modes_supported: ["query"], grant_types_supported: ["authorization_code", "refresh_token"], token_endpoint_auth_methods_supported: ["none"], code_challenge_methods_supported: ["S256"], scopes_supported: SCOPES, service_documentation: ORIGIN + "/info" });
  }
  if (path === "/mcp/metadata.json") {
    return json({ name: "Nexauren Discover", description: "Research and manage the Nexauren Discover directory: discover websites, inspect listings, classify categories, prepare editorial previews and publish approved submissions.", icon: ORIGIN + "/brand-icon.png", icons: [{ src: ORIGIN + "/brand-icon.png", mimeType: "image/png", sizes: ["256x256"] }], categories: ["Research & Discovery", "Web Directory", "Editorial Management"], server_url: RESOURCE, oauth: true });
  }
  if (path === "/mcp/oauth/register" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const redirects = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    if (!redirects.length || redirects.length > 10 || redirects.some(uri => typeof uri !== "string" || !safeRedirect(uri))) return json({ error: "invalid_redirect_uri" }, 400, { "www-authenticate": 'Bearer error="invalid_client_metadata"' });
    const clientId = randomToken(24);
    const clientName = String(body.client_name || "MCP client").slice(0, 120);
    await env.DB.prepare("INSERT INTO mcp_oauth_clients (client_id,client_name,redirect_uris_json) VALUES (?,?,?)").bind(clientId, clientName, JSON.stringify([...new Set(redirects)])).run();
    return json({ client_id: clientId, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: clientName, redirect_uris: [...new Set(redirects)], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, 201);
  }
  if (path === "/mcp/oauth/authorize" && request.method === "GET") {
    const clientId = String(url.searchParams.get("client_id") || "");
    const redirectUri = String(url.searchParams.get("redirect_uri") || "");
    const challenge = String(url.searchParams.get("code_challenge") || "");
    const method = String(url.searchParams.get("code_challenge_method") || "");
    const state = String(url.searchParams.get("state") || "");
    const responseType = String(url.searchParams.get("response_type") || "");
    const scope = String(url.searchParams.get("scope") || "discover.read discover.write");
    const resource = String(url.searchParams.get("resource") || RESOURCE);
    const client = await env.DB.prepare("SELECT client_name,redirect_uris_json FROM mcp_oauth_clients WHERE client_id=?").bind(clientId).first();
    let redirects = []; try { redirects = JSON.parse(client?.redirect_uris_json || "[]"); } catch {}
    if (!client || resource !== RESOURCE || !redirects.includes(redirectUri) || !safeRedirect(redirectUri) || responseType !== "code" || method !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge) || !state || scope.split(" ").some(value => !SCOPES.includes(value))) return json({ error: "invalid_authorization_request" }, 400);
    if (!String(env.FIREBASE_API_KEY || "").trim()) return json({ error: "firebase_login_not_configured" }, 503);
    const requestId = randomToken(24);
    await env.DB.prepare("INSERT INTO mcp_oauth_pending (request_id_hash,client_id,redirect_uri,state,code_challenge,scope,expires_at) VALUES (?,?,?,?,?,?,datetime('now','+10 minutes'))").bind(await hash(requestId), clientId, redirectUri, state, challenge, scope).run();
    return loginPage(requestId, client.client_name);
  }
  if (path === "/mcp/oauth/authorize" && request.method === "POST") {
    const form = await formBody(request);
    const requestId = String(form.get("request_id") || "");
    const idToken = String(form.get("id_token") || "");
    const pending = await env.DB.prepare("SELECT * FROM mcp_oauth_pending WHERE request_id_hash=? AND expires_at>datetime('now') LIMIT 1").bind(await hash(requestId)).first();
    if (!pending) return json({ error: "authorization_request_expired" }, 400);
    let user;
    try {
      user = await requireDiscoverUser(new Request(ORIGIN + "/mcp/oauth/authorize", { headers: { authorization: "Bearer " + idToken } }), env);
    } catch {
      return json({ error: "verified_administrator_login_required" }, 401);
    }
    if (String(user.email || "").toLowerCase() !== String(env.DIRECTORY_ADMIN_EMAIL || "nexaurenstore@gmail.com").toLowerCase()) return json({ error: "administrator_account_required" }, 403);
    const membership = await env.DB.prepare("SELECT role FROM admin_memberships WHERE user_id=? AND is_active=1 LIMIT 1").bind(user.id).first();
    if (!membership || !["owner", "administrator"].includes(membership.role)) return json({ error: "admin_access_required" }, 403);
    const consumedRequest = await env.DB.prepare("DELETE FROM mcp_oauth_pending WHERE request_id_hash=? AND expires_at>datetime('now')").bind(await hash(requestId)).run();
    if (Number(consumedRequest?.meta?.changes || 0) !== 1) return json({ error: "authorization_request_expired" }, 400);
    const code = randomToken(32);
    await env.DB.prepare("INSERT INTO mcp_oauth_codes (code_hash,client_id,redirect_uri,code_challenge,scope,user_id,email,expires_at) VALUES (?,?,?,?,?,?,?,datetime('now','+90 seconds'))").bind(await hash(code), pending.client_id, pending.redirect_uri, pending.code_challenge, pending.scope, user.id, user.email).run();
    const redirect = new URL(pending.redirect_uri);
    redirect.searchParams.set("code", code);
    redirect.searchParams.set("state", pending.state);
    return json({ redirect: redirect.toString() });
  }
  if (path === "/mcp/oauth/revoke" && request.method === "POST") {
    const form = await formBody(request);
    const token = String(form.get("token") || "");
    const clientId = String(form.get("client_id") || "");
    if (token && clientId) {
      const tokenHash = await hash(token);
      const refreshRow = await env.DB.prepare("SELECT token_family_id FROM mcp_oauth_refresh_tokens WHERE token_hash=? AND client_id=? LIMIT 1").bind(tokenHash, clientId).first();
      const accessRow = await env.DB.prepare("SELECT token_family_id FROM mcp_oauth_tokens WHERE token_hash=? AND client_id=? LIMIT 1").bind(tokenHash, clientId).first();
      const familyId = refreshRow?.token_family_id || accessRow?.token_family_id;
      if (familyId) {
        await revokeTokenFamily(env, familyId);
      } else {
        await env.DB.batch([
          env.DB.prepare("UPDATE mcp_oauth_tokens SET revoked_at=COALESCE(revoked_at,CURRENT_TIMESTAMP) WHERE token_hash=? AND client_id=?").bind(tokenHash, clientId),
          env.DB.prepare("UPDATE mcp_oauth_refresh_tokens SET revoked_at=COALESCE(revoked_at,CURRENT_TIMESTAMP) WHERE token_hash=? AND client_id=?").bind(tokenHash, clientId)
        ]);
      }
    }
    return new Response(null, { status: 200, headers: NO_STORE });
  }
  if (path === "/mcp/oauth/token" && request.method === "POST") {
    const form = await formBody(request);
    const grant = String(form.get("grant_type") || "");
    const clientId = String(form.get("client_id") || "");

    if (grant === "authorization_code") {
      const code = String(form.get("code") || "");
      const redirectUri = String(form.get("redirect_uri") || "");
      const verifier = String(form.get("code_verifier") || "");
      if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return json({ error: "invalid_grant" }, 400);
      const row = await env.DB.prepare("SELECT * FROM mcp_oauth_codes WHERE code_hash=? AND client_id=? AND redirect_uri=? AND used_at IS NULL AND expires_at>datetime('now') LIMIT 1").bind(await hash(code), clientId, redirectUri).first();
      if (!row) return json({ error: "invalid_grant" }, 400);
      const challenge = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      if (challenge !== row.code_challenge) return json({ error: "invalid_grant" }, 400);
      const consumedCode = await env.DB.prepare("UPDATE mcp_oauth_codes SET used_at=CURRENT_TIMESTAMP WHERE code_hash=? AND used_at IS NULL AND expires_at>datetime('now')").bind(await hash(code)).run();
      if (Number(consumedCode?.meta?.changes || 0) !== 1) return json({ error: "invalid_grant" }, 400);

      const accessToken = randomToken(32);
      const refreshToken = randomToken(32);
      const familyId = randomToken(16);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO mcp_oauth_token_families (token_family_id,client_id,user_id,email,scope,absolute_expires_at) VALUES (?,?,?,?,?,datetime('now','+90 days'))")
          .bind(familyId, clientId, row.user_id, row.email, row.scope),
        env.DB.prepare("INSERT INTO mcp_oauth_tokens (token_hash,client_id,user_id,email,scope,expires_at,token_family_id) VALUES (?,?,?,?,?,datetime('now','+1 hour'),?)")
          .bind(await hash(accessToken), clientId, row.user_id, row.email, row.scope, familyId),
        env.DB.prepare("INSERT INTO mcp_oauth_refresh_tokens (token_hash,client_id,user_id,email,scope,token_family_id,expires_at,absolute_expires_at) VALUES (?,?,?,?,?,?,datetime('now','+30 days'),datetime('now','+90 days'))")
          .bind(await hash(refreshToken), clientId, row.user_id, row.email, row.scope, familyId)
      ]);
      return json({ access_token: accessToken, token_type: "Bearer", expires_in: 3600, refresh_token: refreshToken, scope: row.scope });
    }

    if (grant === "refresh_token") {
      const refreshToken = String(form.get("refresh_token") || "");
      if (!refreshToken || !clientId) return json({ error: "invalid_grant" }, 400);
      const refreshHash = await hash(refreshToken);
      const row = await env.DB.prepare("SELECT * FROM mcp_oauth_refresh_tokens WHERE token_hash=? AND client_id=? LIMIT 1").bind(refreshHash, clientId).first();
      if (!row) return json({ error: "invalid_grant" }, 400);
      const family = await env.DB.prepare("SELECT revoked_at,absolute_expires_at FROM mcp_oauth_token_families WHERE token_family_id=? AND client_id=? LIMIT 1").bind(row.token_family_id, clientId).first();
      if (!family || family.revoked_at || !family.absolute_expires_at) return json({ error: "invalid_grant" }, 400);
      if (row.used_at) {
        // Reuse of a rotated refresh token signals a replay. Revoke the whole grant family.
        await revokeTokenFamily(env, row.token_family_id);
        return json({ error: "invalid_grant" }, 400);
      }
      if (row.revoked_at) return json({ error: "invalid_grant" }, 400);
      const requestedScope = String(form.get("scope") || "");
      if (requestedScope && requestedScope !== row.scope) return json({ error: "invalid_scope" }, 400);

      const consumed = await env.DB.prepare("UPDATE mcp_oauth_refresh_tokens SET used_at=CURRENT_TIMESTAMP WHERE token_hash=? AND client_id=? AND used_at IS NULL AND revoked_at IS NULL AND expires_at>datetime('now') AND absolute_expires_at>datetime('now')")
        .bind(refreshHash, clientId).run();
      if (Number(consumed?.meta?.changes || 0) !== 1) {
        const current = await env.DB.prepare("SELECT used_at,revoked_at,token_family_id FROM mcp_oauth_refresh_tokens WHERE token_hash=? AND client_id=? LIMIT 1").bind(refreshHash, clientId).first();
        if (current?.used_at && !current?.revoked_at) await revokeTokenFamily(env, current.token_family_id);
        return json({ error: "invalid_grant" }, 400);
      }

      const accessToken = randomToken(32);
      const rotatedRefreshToken = randomToken(32);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO mcp_oauth_tokens (token_hash,client_id,user_id,email,scope,expires_at,token_family_id) VALUES (?,?,?,?,?,datetime('now','+1 hour'),?)")
          .bind(await hash(accessToken), clientId, row.user_id, row.email, row.scope, row.token_family_id),
        env.DB.prepare("INSERT INTO mcp_oauth_refresh_tokens (token_hash,client_id,user_id,email,scope,token_family_id,expires_at,absolute_expires_at) VALUES (?,?,?,?,?,?,min(datetime('now','+30 days'),?),?)")
          .bind(await hash(rotatedRefreshToken), clientId, row.user_id, row.email, row.scope, row.token_family_id, family.absolute_expires_at, family.absolute_expires_at)
      ]);
      return json({ access_token: accessToken, token_type: "Bearer", expires_in: 3600, refresh_token: rotatedRefreshToken, scope: row.scope });
    }

    return json({ error: "unsupported_grant_type" }, 400);
  }
  return json({ error: "not_found" }, 404);
}

export async function authenticateMcpOAuthToken(request, env) {
  const match = String(request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const tokenHash = await hash(match[1]);
  const token = await env.DB.prepare("SELECT t.user_id,t.email,t.scope FROM mcp_oauth_tokens t LEFT JOIN mcp_oauth_token_families f ON f.token_family_id=t.token_family_id WHERE t.token_hash=? AND t.revoked_at IS NULL AND t.expires_at>datetime('now') AND (t.token_family_id IS NULL OR (f.token_family_id IS NOT NULL AND f.revoked_at IS NULL AND f.absolute_expires_at>datetime('now'))) LIMIT 1").bind(tokenHash).first();
  if (!token) return null;
  const membership = await env.DB.prepare("SELECT role FROM admin_memberships WHERE user_id=? AND is_active=1 LIMIT 1").bind(token.user_id).first();
  if (!membership || !["owner", "administrator"].includes(membership.role)) return null;
  return { user_id: token.user_id, email: token.email, scope: token.scope };
}
