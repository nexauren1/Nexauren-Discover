import { requireDiscoverUser } from "../discover/auth.js";

const ORIGIN = "https://discover.nexaurenstory.com";
const RESOURCE = ORIGIN + "/mcp";
const DEFAULT_SCOPES = ["discover.read", "discover.write"];

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "pragma": "no-cache",
      "x-content-type-options": "nosniff",
      ...headers
    }
  });
}
function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return [...data].map(value => value.toString(16).padStart(2, "0")).join("");
}
async function hash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
}
function safeRedirect(uri) {
  try {
    const url = new URL(uri);
    return (url.protocol === "https:" || url.hostname === "localhost" && url.protocol === "http:") &&
      !url.username && !url.password && !url.hash ? url.toString() : null;
  } catch { return null; }
}
function scopes(value) {
  const requested = [...new Set(String(value || DEFAULT_SCOPES.join(" ")).split(/\s+/).filter(Boolean))];
  return requested.length && requested.every(scope => DEFAULT_SCOPES.includes(scope)) ? requested : null;
}
function html(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
function page(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; script-src 'self' https://www.gstatic.com https://apis.google.com 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com; frame-src https://*.firebaseapp.com https://accounts.google.com; img-src 'self' data: https:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer"
    }
  });
}
function errorPage(message, status = 400) {
  return page("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Connect Nexauren Discover</title><body style=\"font:16px system-ui;background:#0b1220;color:#f4f7fb;padding:40px;max-width:620px;margin:auto\"><h1>Unable to connect</h1><p>" + html(message) + "</p></body></html>", status);
}
async function adminUserFromFirebaseToken(request, env, token) {
  const authenticated = new Request(request.url, { headers: { authorization: "Bearer " + token } });
  const user = await requireDiscoverUser(authenticated, env);
  const membership = await env.DB.prepare(
    "SELECT role FROM admin_memberships WHERE user_id=? AND is_active=1 LIMIT 1"
  ).bind(user.id).first();
  if (!membership || !["owner", "administrator"].includes(membership.role)) {
    const error = new Error("A Nexauren Discover administrator account is required.");
    error.status = 403;
    throw error;
  }
  return user;
}
async function registerClient(request, env) {
  let input;
  try { input = await request.json(); } catch { return json({ error: "invalid_client_metadata" }, 400); }
  const uris = Array.isArray(input.redirect_uris) ? [...new Set(input.redirect_uris.map(safeRedirect).filter(Boolean))] : [];
  if (!uris.length || uris.length > 10) return json({ error: "invalid_redirect_uri" }, 400);
  const clientId = "ndc_" + randomToken(20);
  const name = String(input.client_name || "MCP client").trim().slice(0, 100) || "MCP client";
  await env.DB.prepare(
    "INSERT INTO discover_mcp_oauth_clients (client_id,client_name,redirect_uris_json,token_endpoint_auth_method) VALUES (?,?,?,'none')"
  ).bind(clientId, name, JSON.stringify(uris)).run();
  return json({
    client_id: clientId,
    client_name: name,
    redirect_uris: uris,
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code"],
    response_types: ["code"],
    scope: DEFAULT_SCOPES.join(" ")
  }, 201);
}
async function authorize(request, env) {
  const url = new URL(request.url);
  const clientId = url.searchParams.get("client_id") || "";
  const redirectUri = safeRedirect(url.searchParams.get("redirect_uri") || "");
  const challenge = url.searchParams.get("code_challenge") || "";
  const method = url.searchParams.get("code_challenge_method") || "";
  const requestedScopes = scopes(url.searchParams.get("scope"));
  const state = url.searchParams.get("state") || "";
  const client = await env.DB.prepare("SELECT client_id,client_name,redirect_uris_json FROM discover_mcp_oauth_clients WHERE client_id=? LIMIT 1").bind(clientId).first();
  let registered = [];
  try { registered = JSON.parse(client?.redirect_uris_json || "[]"); } catch {}
  if (!client || !redirectUri || !registered.includes(redirectUri) || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge) || method !== "S256" || !requestedScopes || state.length > 1024) {
    return errorPage("The authorization request is invalid. Return to the app and reconnect.", 400);
  }
  const requestId = randomToken(24);
  await env.DB.prepare(
    "INSERT INTO discover_mcp_oauth_requests (request_id,client_id,redirect_uri,state,code_challenge,scope,expires_at) VALUES (?,?,?,?,?,?,?)"
  ).bind(requestId, clientId, redirectUri, state, challenge, requestedScopes.join(" "), Math.floor(Date.now() / 1000) + 600).run();

  const config = {
    apiKey: String(env.FIREBASE_API_KEY || ""),
    authDomain: String(env.FIREBASE_AUTH_DOMAIN || ""),
    projectId: String(env.FIREBASE_PROJECT_ID || ""),
    appId: String(env.FIREBASE_WEB_APP_ID || "")
  };
  if (!config.apiKey || !config.authDomain || !config.projectId || !config.appId) {
    return errorPage("The Discover sign-in configuration is incomplete. Contact the administrator.", 503);
  }
  return page(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Authorize Nexauren Discover</title><style>body{margin:0;background:#0b1220;color:#f4f7fb;font:16px system-ui}.wrap{max-width:520px;margin:8vh auto;padding:28px}.panel{background:#121c2e;border:1px solid #263650;border-radius:22px;padding:28px}h1{font-size:27px;margin:0 0 8px}.muted{color:#9baac0;line-height:1.6}.brand{color:#9c8cff;font-weight:700;letter-spacing:.12em;font-size:12px}button{width:100%;padding:14px;border:0;border-radius:12px;background:#7965f5;color:white;font-weight:700;font-size:15px;margin-top:14px}button:disabled{opacity:.5}#status{min-height:24px;color:#ffca8a}</style></head><body><main class="wrap"><div class="panel"><div class="brand">NEXAUREN DISCOVER</div><h1>Connect your Discover account</h1><p class="muted"><strong>${html(client.client_name)}</strong> is requesting access to your Nexauren Discover workspace.</p><p class="muted">Requested permissions: ${html(requestedScopes.join(", "))}. Only an authorized Discover administrator can approve this connection.</p><button id="signin">Continue with Google</button><button id="approve" disabled>Approve access</button><p id="status" role="status"></p><p class="muted">You can close this page to cancel. Access can be revoked by an administrator.</p></div></main><script type="module">
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, getIdToken } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
const app=initializeApp(${JSON.stringify(config)});
const auth=getAuth(app);
let idToken="";
const signin=document.getElementById("signin"),approve=document.getElementById("approve"),status=document.getElementById("status");
signin.addEventListener("click",async()=>{signin.disabled=true;status.textContent="Signing in…";try{const result=await signInWithPopup(auth,new GoogleAuthProvider());idToken=await getIdToken(result.user);signin.textContent="Signed in as "+(result.user.email||"administrator");approve.disabled=false;status.textContent="Review the permissions, then approve."; }catch(e){status.textContent=e.message||"Sign-in failed.";signin.disabled=false;}});
approve.addEventListener("click",async()=>{approve.disabled=true;status.textContent="Verifying administrator access…";try{const r=await fetch("/oauth/authorize/consent",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({request_id:${JSON.stringify(requestId)},id_token:idToken})});const data=await r.json();if(!r.ok)throw new Error(data.error_description||data.error||"Authorization failed");location.assign(data.redirect_to);}catch(e){status.textContent=e.message||"Authorization failed.";approve.disabled=false;}});
</script></body></html>`);
}
async function consent(request, env) {
  let input;
  try { input = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  const requestId = String(input.request_id || "");
  const idToken = String(input.id_token || "");
  if (!/^[a-f0-9]{48}$/.test(requestId) || !idToken || idToken.length > 12000) return json({ error: "invalid_request" }, 400);
  const pending = await env.DB.prepare(
    "SELECT * FROM discover_mcp_oauth_requests WHERE request_id=? AND consumed_at IS NULL AND expires_at>? LIMIT 1"
  ).bind(requestId, Math.floor(Date.now() / 1000)).first();
  if (!pending) return json({ error: "authorization_request_expired" }, 400);
  try {
    const user = await adminUserFromFirebaseToken(request, env, idToken);
    const now = Math.floor(Date.now() / 1000);
    const consumed = await env.DB.prepare("UPDATE discover_mcp_oauth_requests SET consumed_at=? WHERE request_id=? AND consumed_at IS NULL AND expires_at>?")
      .bind(now, requestId, now).run();
    if (Number(consumed?.meta?.changes || 0) !== 1) return json({ error: "authorization_request_already_used" }, 409);
    const code = randomToken(32);
    await env.DB.prepare(
      "INSERT INTO discover_mcp_oauth_codes (code_hash,client_id,redirect_uri,code_challenge,code_challenge_method,user_id,scope,expires_at) VALUES (?,?,?,?, 'S256',?,?,?)"
    ).bind(await hash(code), pending.client_id, pending.redirect_uri, pending.code_challenge, user.id, pending.scope, now + 90).run();
    const redirect = new URL(pending.redirect_uri);
    redirect.searchParams.set("code", code);
    if (pending.state) redirect.searchParams.set("state", pending.state);
    return json({ redirect_to: redirect.toString() });
  } catch (error) {
    return json({ error: "access_denied", error_description: error?.message || "Administrator authorization failed." }, error?.status || 403);
  }
}
async function token(request, env) {
  const form = await request.formData().catch(() => null);
  if (!form) return json({ error: "invalid_request" }, 400, { "www-authenticate": "Basic" });
  const grant = String(form.get("grant_type") || "");
  if (grant !== "authorization_code") return json({ error: "unsupported_grant_type" }, 400);
  const code = String(form.get("code") || "");
  const clientId = String(form.get("client_id") || "");
  const redirectUri = safeRedirect(String(form.get("redirect_uri") || ""));
  const verifier = String(form.get("code_verifier") || "");
  if (!code || !clientId || !redirectUri || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return json({ error: "invalid_request" }, 400);
  const row = await env.DB.prepare(
    "SELECT * FROM discover_mcp_oauth_codes WHERE code_hash=? AND client_id=? AND redirect_uri=? AND consumed_at IS NULL AND expires_at>? LIMIT 1"
  ).bind(await hash(code), clientId, redirectUri, Math.floor(Date.now() / 1000)).first();
  if (!row) return json({ error: "invalid_grant" }, 400);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  if (challenge !== row.code_challenge) return json({ error: "invalid_grant" }, 400);
  const now = Math.floor(Date.now() / 1000);
  const accessToken = randomToken(32);
  const consumed = await env.DB.prepare("UPDATE discover_mcp_oauth_codes SET consumed_at=? WHERE code_hash=? AND consumed_at IS NULL AND expires_at>?")
    .bind(now, row.code_hash, now).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) return json({ error: "invalid_grant" }, 400);
  await env.DB.prepare("INSERT INTO discover_mcp_oauth_tokens (token_hash,client_id,user_id,scope,expires_at) VALUES (?,?,?,?,?)")
    .bind(await hash(accessToken), clientId, row.user_id, row.scope, now + 3600).run();
  return json({ access_token: accessToken, token_type: "Bearer", expires_in: 3600, scope: row.scope });
}
export async function validateMcpAccessToken(token, env) {
  if (!token || token.length > 256 || !env.DB) return null;
  const row = await env.DB.prepare(
    "SELECT token_hash,client_id,user_id,scope,expires_at FROM discover_mcp_oauth_tokens WHERE token_hash=? AND revoked_at IS NULL AND expires_at>? LIMIT 1"
  ).bind(await hash(token), Math.floor(Date.now() / 1000)).first();
  return row || null;
}
export async function handleMcpOAuthRequest(request, env) {
  const path = new URL(request.url).pathname;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "Authorization, Content-Type" } });
  if (path === "/.well-known/oauth-authorization-server" && request.method === "GET") return json({
    issuer: ORIGIN,
    authorization_endpoint: ORIGIN + "/oauth/authorize",
    token_endpoint: ORIGIN + "/oauth/token",
    registration_endpoint: ORIGIN + "/oauth/register",
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: DEFAULT_SCOPES
  });
  if ((path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp") && request.method === "GET") return json({
    resource: RESOURCE,
    authorization_servers: [ORIGIN],
    bearer_methods_supported: ["header"],
    scopes_supported: DEFAULT_SCOPES
  });
  if (path === "/oauth/register" && request.method === "POST") return registerClient(request, env);
  if (path === "/oauth/authorize" && request.method === "GET") return authorize(request, env);
  if (path === "/oauth/authorize/consent" && request.method === "POST") return consent(request, env);
  if (path === "/oauth/token" && request.method === "POST") return token(request, env);
  if (path.startsWith("/oauth/") || path.startsWith("/.well-known/oauth")) return json({ error: "method_not_allowed" }, 405, { allow: "GET, POST, OPTIONS" });
  return null;
}
