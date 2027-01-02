import { esc } from "../utils.js?v=20270101-startup-repair-2";
import { checkFirebaseAvailability, getDiscoverToken, signOutDiscover } from "../firebase-auth.js?v=20270101-startup-repair-2";

const API = "/api/v1/discover/admin";
const ROLE_ACCESS = {
  owner: ["read","content","categories","featured","seo","moderation","reports","rights","users","settings","analytics","audit","notifications","roles","payments"],
  administrator: ["read","content","categories","featured","seo","moderation","reports","rights","users","settings","analytics","audit","notifications","roles","payments"],
  editor: ["read","content","categories","featured","seo","analytics","audit"],
  moderator: ["read","moderation","reports","rights","analytics","audit"],
  analyst: ["read","analytics","audit"]
};
const TABS = [
  ["overview","Overview","Dashboard","read"],
  ["review","Review queue","Moderation","read"],
  ["discoveries","Products","Catalogue","read"],
  ["featured","Featured","Highlights","featured"],
  ["users","Users","Accounts","users"],
  ["creators","Creators","Profiles","read"],
  ["reports","Reports","Trust & safety","reports"],
  ["rights","Rights requests","Legal","rights"],
  ["categories","Categories","Taxonomy","categories"],
  ["analytics","Analytics","Insights","analytics"],
  ["payments","Payments","Provider status","payments"],
  ["notifications","Notifications","Broadcasts","notifications"],
  ["settings","Settings","Platform","settings"],
  ["team","Admin team","Access control","roles"],
  ["audit","Audit log","Security history","audit"]
];
const TITLES = Object.fromEntries(TABS.map(([key,label])=>[key,label]));
let adminRole = "";
let currentTab = "overview";
let rootNode = null;
let discoveryFilters = {query:"",status:"all"};
let userSearch = "";
let reportFilter = "open";
let rightsFilter = "received";

function can(permission) {
  if (permission==="roles") return adminRole==="owner";
  return (ROLE_ACCESS[adminRole] || []).includes(permission);
}
function roleLabel(value) {
  return ({owner:"Owner",administrator:"Administrator",moderator:"Moderator",editor:"Editor",analyst:"Analyst"})[value] || String(value || "Unknown");
}
function safeExternalUrl(value) {
  try { const url=new URL(String(value || "")); return url.protocol==="https:" ? url.href : ""; } catch { return ""; }
}
function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}
function badge(value) {
  const word = String(value || "unknown").replaceAll("_"," ");
  return '<span class="admin-badge">'+esc(word)+'</span>';
}
function metric(label,value,detail) {
  return '<article class="admin-metric"><span>'+esc(label)+'</span><strong>'+esc(value ?? 0)+'</strong><small>'+esc(detail || "")+'</small></article>';
}
function record(title,description,meta,actions) {
  return '<article class="admin-record"><div class="admin-record-main"><h3>'+esc(title || "Untitled")+'</h3><p>'+esc(description || "No additional description.")+'</p><div class="admin-record-meta">'+(meta || "")+'</div></div><div class="admin-record-actions">'+(actions || "")+'</div></article>';
}
function button(action,label,attrs="",kind="secondary") {
  return '<button type="button" class="admin-button '+kind+'" data-admin-action="'+esc(action)+'" '+attrs+'>'+esc(label)+'</button>';
}
function empty(title,description) {
  return '<div class="admin-empty"><strong>'+esc(title)+'</strong><p>'+esc(description)+'</p></div>';
}
function pageTitle(title,description,extra="") {
  return '<div class="admin-page-heading"><div><div class="admin-eyebrow">NEXAUREN DISCOVER / ADMIN</div><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p></div>'+extra+'</div>';
}
function errorText(error) {
  const code = String(error?.code || error?.message || "request_failed");
  const messages = {
    authentication_required:"Your session has expired. Sign in again.",
    invalid_token:"Your session has expired. Sign in again.",
    verified_email_required:"Verify the email address on this account before continuing.",
    admin_access_required:"This account does not have access to the Admin console.",
    permission_denied:"Your administrator role does not have permission for this action.",
    origin_not_allowed:"The request was blocked because its origin could not be verified.",
    paypal_credentials_required:"PayPal credentials are not available in the production environment.",
    paypal_provider_auth_failed:"PayPal rejected the configured credentials. No payment was taken.",
    paypal_webhook_url_not_configured:"The PayPal webhook address is not configured.",
    paypal_webhook_registration_failed:"PayPal could not register the webhook.",
    no_push_subscribers:"There are no registered push subscribers yet.",
    push_sender_not_configured:"Push delivery is not configured on the server."
  };
  if (messages[code]) return messages[code];
  return code.replaceAll("_"," ");
}
async function request(path, options={}) {
  const token = await getDiscoverToken();
  const headers = { authorization:"Bearer "+token, accept:"application/json", ...(options.headers || {}) };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(API+path,{
    method:options.method || "GET",
    headers,
    body:options.body === undefined ? undefined : JSON.stringify(options.body),
    cache:"no-store"
  });
  const payload = await response.json().catch(()=>({}));
  if (!response.ok) {
    const code = payload?.error?.code || payload?.error || payload?.code || "request_failed";
    throw Object.assign(new Error(String(code)),{code:String(code),status:response.status});
  }
  return payload;
}
function toast(message,isError=false) {
  const node = rootNode?.querySelector("[data-admin-toast]");
  if (!node) return;
  node.textContent = message;
  node.classList.toggle("is-error",isError);
  node.classList.add("visible");
  clearTimeout(node._timer);
  node._timer = setTimeout(()=>node.classList.remove("visible"),3600);
}
function loginGate(message) {
  rootNode.innerHTML = '<section class="admin-gate"><div class="admin-gate-mark">N</div><div class="admin-eyebrow">NEXAUREN DISCOVER</div><h1>Admin access</h1><p>'+esc(message)+'</p><a class="admin-button primary" href="/login/?next=%2Fadmin%2F">Sign in to Admin ↗</a><a class="admin-back-link" href="/explore/">Return to Discover</a></section>';
}
function buildShell() {
  const visible = TABS.filter(tab=>can(tab[3]));
  rootNode.innerHTML =
    '<div class="admin-layout">'+
      '<aside class="admin-sidebar">'+
        '<a class="admin-brand" href="/explore/"><span class="admin-brand-mark">N</span><span><strong>Nexauren</strong><small>DISCOVER ADMIN</small></span></a>'+
        '<div class="admin-sidebar-caption">WORKSPACE</div>'+
        '<nav class="admin-nav" aria-label="Admin navigation">'+visible.map(tab=>'<button type="button" data-admin-tab="'+tab[0]+'" class="'+(currentTab===tab[0]?'active':'')+'"><span class="admin-nav-symbol">'+esc(tab[2].slice(0,1))+'</span>'+esc(tab[1])+'</button>').join("")+'</nav>'+
        '<div class="admin-sidebar-bottom"><span class="admin-secure-dot"></span> Server-verified access<a href="/explore/">← Open public Discover</a></div>'+
      '</aside>'+
      '<main class="admin-main">'+
        '<header class="admin-topbar"><div><span class="admin-topbar-label">PLATFORM CONTROL</span><strong>'+esc(roleLabel(adminRole))+'</strong></div><div class="admin-topbar-actions"><span class="admin-live-status">Secure session</span><button type="button" class="admin-button secondary" data-admin-action="refresh">Refresh data</button><button type="button" class="admin-button ghost" data-admin-action="signout">Sign out</button></div></header>'+
        '<div class="admin-content"><div data-admin-view><div class="admin-loading">Loading Admin workspace…</div></div></div>'+
        '<footer class="admin-footer"><span>Nexauren Discover</span><span>ADMINISTRATION · ACCESS CONTROLLED</span></footer>'+
      '</main>'+
      '<div class="admin-toast" data-admin-toast role="status" aria-live="polite"></div>'+
    '</div>';
  bindEvents();
}
function bindEvents() {
  rootNode.addEventListener("click",async event=>{
    const tabButton = event.target.closest("[data-admin-tab]");
    if (tabButton) {
      currentTab = tabButton.dataset.adminTab;
      rootNode.querySelectorAll(".admin-nav [data-admin-tab]").forEach(node=>node.classList.toggle("active",node.dataset.adminTab===currentTab));
      await loadTab(currentTab);
      return;
    }
    const actionButton = event.target.closest("[data-admin-action]");
    if (!actionButton) return;
    const action = actionButton.dataset.adminAction;
    try {
      actionButton.disabled = true;
      await handleAction(actionButton,action);
    } catch(error) {
      toast(errorText(error),true);
    } finally {
      actionButton.disabled = false;
    }
  });
  rootNode.addEventListener("submit",async event=>{
    const form = event.target.closest("[data-admin-form]");
    if (!form) return;
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      await handleForm(form,form.dataset.adminForm);
    } catch(error) {
      toast(errorText(error),true);
    } finally {
      if (submit) submit.disabled = false;
    }
  });
  rootNode.addEventListener("change",async event=>{
    if (event.target.matches("[data-admin-discovery-status]")) { discoveryFilters.status=event.target.value; await loadTab(currentTab); }
    if (event.target.matches("[data-admin-report-status]")) { reportFilter=event.target.value; await loadTab(currentTab); }
    if (event.target.matches("[data-admin-rights-status]")) { rightsFilter=event.target.value; await loadTab(currentTab); }
  });
}
async function loadTab(tab) {
  const view = rootNode.querySelector("[data-admin-view]");
  if (!view) return;
  view.innerHTML = '<div class="admin-loading">Loading '+esc(TITLES[tab] || "Admin data")+'…</div>';
  try {
    let html;
    if (tab==="overview") html = await overviewPage();
    else if (tab==="review") html = await reviewPage();
    else if (tab==="discoveries") html = await discoveriesPage();
    else if (tab==="featured") html = await featuredPage();
    else if (tab==="users") html = await usersPage();
    else if (tab==="creators") html = await creatorsPage();
    else if (tab==="reports") html = await reportsPage();
    else if (tab==="rights") html = await rightsPage();
    else if (tab==="categories") html = await categoriesPage();
    else if (tab==="analytics") html = await analyticsPage();
    else if (tab==="payments") html = paymentsPage();
    else if (tab==="notifications") html = await notificationsPage();
    else if (tab==="settings") html = await settingsPage();
    else if (tab==="team") html = await teamPage();
    else if (tab==="audit") html = await auditPage();
    else html = empty("Section unavailable","This Admin section is not available.");
    view.innerHTML = html;
  } catch(error) {
    view.innerHTML = '<section class="admin-error"><strong>Could not load '+esc(TITLES[tab] || "this section")+'</strong><p>'+esc(errorText(error))+'</p><button type="button" class="admin-button secondary" data-admin-action="refresh">Try again</button></section>';
  }
}
async function overviewPage() {
  const values = await Promise.all([request("/overview"),request("/inbox?limit=12")]);
  const o = values[0].overview || {};
  const inbox = values[1];
  const cards = [
    metric("Pending review",o.pendingReview,"Submissions and edits awaiting review"),
    metric("Published discoveries",o.publishedDiscoveries,"Currently published products"),
    metric("Creators",o.creators,"Creator profiles"),
    metric("Open reports",o.openReports,"Reports needing attention"),
    metric("Rights requests",o.openRightsRequests,"Requests awaiting action")
  ].join("");
  const notifications = (inbox.items || []).map(item=>record(
    item.title,item.body,
    '<span>'+esc(dateLabel(item.created_at))+'</span> '+badge(item.event_type),
    item.read_at ? "" : button("inbox-read","Mark read",'data-id="'+esc(item.id)+'"')
  )).join("");
  return pageTitle("Control center","A live view of moderation, platform activity and operational tasks.")+
    '<div class="admin-metrics">'+cards+'</div>'+
    '<section class="admin-panel"><div class="admin-panel-heading"><div><div class="admin-eyebrow">ADMIN INBOX · '+esc(inbox.unread_count ?? 0)+' UNREAD</div><h2>Recent activity</h2><p>'+esc(inbox.pending_review_count ?? 0)+' submissions or edits currently await review.</p></div><button type="button" class="admin-button secondary" data-admin-tab="review">Open review queue</button></div>'+
    (notifications || empty("Inbox is clear","No recent administration notifications were returned."))+'</section>';
}
async function reviewPage() {
  const data = await request("/review-queue?page=1&limit=30");
  const items = data.items || [];
  const mayModerate = can("moderation") || can("content");
  const rows = items.map(item=>{
    const isEdit = item.submission_type==="edit";
    let actions = "";
    if (mayModerate) {
      if (isEdit) {
        actions += button("moderate","Approve edit",'data-id="'+esc(item.id)+'" data-type="edit" data-decision="approve_edit"',"primary");
        if (can("moderation")) actions += button("moderate","Request changes",'data-id="'+esc(item.id)+'" data-type="edit" data-decision="request_edit_changes"');
        if (can("moderation")) actions += button("moderate","Reject",'data-id="'+esc(item.id)+'" data-type="edit" data-decision="reject_edit"',"danger");
      } else {
        actions += button("moderate","Approve & publish",'data-id="'+esc(item.id)+'" data-type="new" data-decision="approve"',"primary");
        if (can("moderation")) actions += button("moderate","Request changes",'data-id="'+esc(item.id)+'" data-type="new" data-decision="request_changes"');
        if (can("moderation")) actions += button("moderate","Reject",'data-id="'+esc(item.id)+'" data-type="new" data-decision="reject"',"danger");
      }
    }
    const cover = item.cover_url ? '<img class="admin-record-thumb" src="'+esc(item.cover_url)+'" alt="" loading="lazy">' : '<span class="admin-record-thumb admin-record-placeholder">N</span>';
    return '<article class="admin-record admin-review-record">'+cover+'<div class="admin-record-main"><h3>'+esc(item.title)+'</h3><p>'+esc(item.short_description || item.tagline || "No summary provided.")+'</p><div class="admin-record-meta">'+badge(isEdit?"edit submission":"new submission")+' <span>By '+esc(item.creator_name || item.creator_handle || "Creator")+'</span><span>'+esc(dateLabel(item.submitted_at || item.created_at))+'</span></div></div><div class="admin-record-actions">'+actions+'</div></article>';
  }).join("");
  return pageTitle("Review queue","Inspect submissions and owner edits before they reach the public catalogue.")+
    '<section class="admin-panel"><div class="admin-panel-heading"><div><div class="admin-eyebrow">EDITORIAL WORKFLOW</div><h2>'+items.length+' waiting item'+(items.length===1?"":"s")+'</h2><p>Publishing approved submissions updates the public catalogue.</p></div></div>'+
    (rows || empty("Nothing waiting for review","The editorial queue is clear."))+'</section>';
}
async function discoveriesPage() {
  const query = discoveryFilters.query;
  const status = discoveryFilters.status;
  const page = Math.max(1,Number(discoveryFilters.page)||1);
  const params = new URLSearchParams({page:String(page),limit:"50",status});
  if (query.trim()) params.set("q",query.trim());
  const data = await request("/products?"+params.toString());
  const items = data.items || [];
  const rows = items.map(item=>{
    const image = safeExternalUrl(item.image_url || item.favicon_url);
    const thumb = image ? '<img class="admin-record-thumb" src="'+esc(image)+'" alt="" loading="lazy">' : '<span class="admin-record-thumb admin-record-placeholder">N</span>';
    const host = (()=>{try{return new URL(item.website_url).hostname.replace(/^www\\./,"");}catch{return item.website_url||"";}})();
    const featured = Number(item.is_featured)===1;
    const sealNames={editor_pick:"Editor's Pick",quick:"Quick Highlight",blue:"Blue Spotlight",gold:"Gold Spotlight",diamond:"Diamond Spotlight"};
    const featuredMeta = featured
      ? '<span class="admin-feature-status">Featured'+(item.featured_badge?' · '+esc(sealNames[item.featured_badge]||item.featured_badge):'')+'</span>'
      : '<span>Not featured</span>';
    const preview = '<a class="admin-button ghost" href="/item/'+encodeURIComponent(item.slug||"")+'/" target="_blank" rel="noopener">Preview ↗</a>';
    const official = safeExternalUrl(item.website_url)
      ? '<a class="admin-button ghost" href="'+esc(safeExternalUrl(item.website_url))+'" target="_blank" rel="noopener noreferrer">Website ↗</a>' : "";
    const highlight = can("featured")
      ? button("manage-featured","Manage Featured",'data-id="'+esc(item.id)+'"')
      : "";
    const actions = preview+official+highlight;
    return '<article class="admin-record admin-product-record">'+thumb+'<div class="admin-record-main"><h3>'+esc(item.website_name)+'</h3><p>'+esc(item.short_description||item.description||"No product description.")+'</p><div class="admin-record-meta">'+badge(item.status)+' <span>'+esc(item.category_slug||"Uncategorised")+'</span><span>'+esc(host)+'</span>'+featuredMeta+'<span>'+esc(dateLabel(item.published_at||item.updated_at))+'</span></div></div><div class="admin-record-actions">'+actions+'</div></article>';
  }).join("");
  const total=Number(data.total||0),limit=Number(data.limit||50),pages=Math.max(1,Math.ceil(total/limit));
  const pagination='<div class="admin-product-pagination"><span>Showing '+(total?((page-1)*limit+1):0)+'–'+Math.min(page*limit,total)+' of '+total+' products</span><div>'+
    (page>1?button("product-page","← Previous",'data-page="'+(page-1)+'"'):"")+
    (page<pages?button("product-page","Next →",'data-page="'+(page+1)+'"'):"")+'</div></div>';
  return pageTitle("Products","Every product in the public catalogue, including independent listings and approved Discover creator products.")+
    '<section class="admin-panel"><form class="admin-filter-row" data-admin-form="discovery-filter"><input class="admin-input" name="q" data-admin-discovery-query value="'+esc(query)+'" placeholder="Search product name, website or description"><select class="admin-select" name="status" data-admin-discovery-status>'+["all","published","hidden","featured","unfeatured"].map(value=>'<option value="'+value+'" '+(status===value?"selected":"")+'>'+value.replaceAll("_"," ")+'</option>').join("")+'</select><button class="admin-button secondary" type="submit">Search</button></form><div class="admin-list">'+(rows || empty("No products found","Try another search or status filter."))+'</div>'+pagination+'</section>';
}
async function featuredPage() {
  const data = await request("/products?page=1&limit=100&status=published");
  const items = data.items || [];
  const featuredCount = items.filter(item=>Number(item.is_featured)===1).length;
  const sealNames={editor_pick:"Editor's Pick",quick:"Quick Highlight",blue:"Blue Spotlight",gold:"Gold Spotlight",diamond:"Diamond Spotlight"};
  const sealOptions=[["","No seal"],["editor_pick","Editor's Pick"],["quick","Quick Highlight"],["blue","Blue Spotlight"],["gold","Gold Spotlight"],["diamond","Diamond Spotlight"]];
  const rows=items.map(item=>{
    const image=safeExternalUrl(item.image_url||item.favicon_url);
    const thumb=image?'<img class="admin-record-thumb" src="'+esc(image)+'" alt="" loading="lazy">':'<span class="admin-record-thumb admin-record-placeholder">N</span>';
    const selectedBadge=String(item.featured_badge||"");
    const options=sealOptions.map(([value,label])=>'<option value="'+value+'" '+(selectedBadge===value?"selected":"")+'>'+label+'</option>').join("");
    const enabled=Number(item.is_featured)===1;
    const order=Number(item.featured_order)>0?Number(item.featured_order):100;
    return '<form class="admin-feature-form" data-admin-form="product-feature" data-id="'+esc(item.id)+'">'+
      '<div class="admin-feature-product">'+thumb+'<div><strong>'+esc(item.website_name)+'</strong><p>'+esc(item.short_description||item.description||"")+'</p><span>'+esc(item.category_slug||"Uncategorised")+'</span></div></div>'+
      '<label class="admin-feature-toggle"><input type="checkbox" name="is_featured" '+(enabled?"checked":"")+'> <span>Show in Featured</span></label>'+
      '<label class="admin-feature-field"><span>Seal</span><select class="admin-select" name="featured_badge">'+options+'</select></label>'+
      '<label class="admin-feature-field admin-feature-order"><span>Priority order</span><input class="admin-input" type="number" name="featured_order" min="1" max="9999" value="'+order+'"></label>'+
      '<button class="admin-button primary" type="submit">Save highlight</button></form>';
  }).join("");
  return pageTitle("Featured","Choose which published products receive editorial prominence and which visual seal appears on their cards.")+
    '<section class="admin-panel"><div class="admin-panel-heading"><div><div class="admin-eyebrow">EDITORIAL CONTROL</div><h2>'+featuredCount+' featured product'+(featuredCount===1?"":"s")+'</h2><p>Manual highlights are editorial placements. They do not create a payment or mark a product as sponsored.</p></div></div>'+
    '<div class="admin-feature-seal-legend"><span class="admin-editorial-seal editor_pick">EDITOR’S PICK</span><span class="admin-editorial-seal quick">QUICK HIGHLIGHT</span><span class="admin-editorial-seal blue">BLUE SPOTLIGHT</span><span class="admin-editorial-seal gold">GOLD SPOTLIGHT</span><span class="admin-editorial-seal diamond">DIAMOND SPOTLIGHT</span></div>'+
    '<div class="admin-feature-list">'+(rows||empty("No published products","Products will appear here once they are published."))+'</div></section>';
}

async function usersPage() {
  const query = userSearch;
  const params = new URLSearchParams();
  if (query.trim()) params.set("q",query.trim());
  const data = await request("/users?"+params.toString());
  const users = Array.isArray(data) ? data : (data.users || []);
  const rows = users.map(user=>{
    const status = String(user.account_status || "active");
    const action = status==="active" ? button("user-status","Suspend",'data-id="'+esc(user.id)+'" data-status="suspended"',"danger") : status==="suspended" ? button("user-status","Reactivate",'data-id="'+esc(user.id)+'" data-status="active"',"primary") : "";
    return record(user.display_name || user.email,user.email || "No email",
      badge(status)+' '+(user.admin_role?badge(user.admin_role):"")+' <span>Joined '+esc(dateLabel(user.created_at))+'</span>',
      action);
  }).join("");
  return pageTitle("Users","Review account status and protect platform access.")+
    '<section class="admin-panel"><form class="admin-filter-row" data-admin-form="user-filter"><input class="admin-input" data-admin-user-query name="q" value="'+esc(query)+'" placeholder="Search email or account name"><button class="admin-button secondary" type="submit">Search</button></form>'+
    (rows || empty("No accounts found","No users matched this search."))+'</section>';
}
async function creatorsPage() {
  const data = await request("/creators");
  const rows = (data.creators || []).map(creator=>{
    const actions = can("users") ? '<select class="admin-select admin-inline-select" data-creator-status="'+esc(creator.id)+'">'+["unverified","pending","verified","rejected"].map(status=>'<option value="'+status+'" '+(creator.verification_status===status?"selected":"")+'>'+status+'</option>').join("")+'</select><button class="admin-button secondary" data-admin-action="creator-save" data-id="'+esc(creator.id)+'" type="button">Save</button>' : "";
    return record(creator.public_name || creator.handle,creator.headline || creator.email || "Creator profile",
      badge(creator.verification_status)+' <span>@'+esc(creator.handle)+'</span><span>'+esc(creator.discovery_count ?? 0)+' discoveries</span>',actions);
  }).join("");
  return pageTitle("Creators","Review creator profiles and verification status.")+
    '<section class="admin-panel">'+(rows || empty("No creators found","Creator profiles will appear here."))+'</section>';
}
async function reportsPage() {
  const status = reportFilter;
  const data = await request("/reports?status="+encodeURIComponent(status));
  const rows = (data.reports || []).map(item=>{
    const actions = [
      ["in_review","Review"],
      ["resolved","Resolve"],
      ["dismissed","Dismiss"]
    ].map(([next,label])=>button("report-status",label,'data-id="'+esc(item.id)+'" data-status="'+next+'"')).join("");
    return record(item.reason || item.report_type || "Content report",item.details || item.description || "No description provided.",
      badge(item.status)+' <span>Reported '+esc(dateLabel(item.created_at))+'</span><span>'+esc(item.reporter_email || "Anonymous")+'</span>',actions);
  }).join("");
  return pageTitle("Content reports","Review reports from the community and record the outcome.")+
    '<section class="admin-panel"><div class="admin-filter-row"><label>Status <select class="admin-select" data-admin-report-status>'+["open","in_review","resolved","dismissed","all"].map(value=>'<option value="'+value+'" '+(status===value?"selected":"")+'>'+value.replaceAll("_"," ")+'</option>').join("")+'</select></label></div>'+
    (rows || empty("No reports in this view","There are no matching content reports."))+'</section>';
}
async function rightsPage() {
  const status = rightsFilter;
  const data = await request("/rights-requests?status="+encodeURIComponent(status));
  const rows = (data.requests || []).map(item=>{
    const actions = [
      ["reviewing","Mark reviewing"],
      ["more_information","Request information"],
      ["action_taken","Action taken"],
      ["rejected","Reject"],
      ["closed","Close"]
    ].map(([next,label])=>button("rights-status",label,'data-id="'+esc(item.id)+'" data-status="'+next+'"')).join("");
    return record(item.subject || item.request_type || "Rights request",item.description || item.message || item.request_details || "No description provided.",
      badge(item.status)+' <span>'+esc(item.contact_email || item.email || "No contact email")+'</span><span>'+esc(dateLabel(item.created_at))+'</span>',actions);
  }).join("");
  return pageTitle("Rights requests","Track ownership, removal and other rights-related requests.")+
    '<section class="admin-panel"><div class="admin-filter-row"><label>Status <select class="admin-select" data-admin-rights-status>'+["received","reviewing","more_information","action_taken","rejected","closed","all"].map(value=>'<option value="'+value+'" '+(status===value?"selected":"")+'>'+value.replaceAll("_"," ")+'</option>').join("")+'</select></label></div>'+
    (rows || empty("No rights requests","There are no requests in this view."))+'</section>';
}
async function categoriesPage() {
  const data = await request("/categories");
  const rows = (data.categories || []).map(category=>{
    const actions = button("category-toggle",Number(category.is_active) ? "Deactivate":"Activate",'data-id="'+esc(category.id)+'" data-active="'+(Number(category.is_active)? "1":"0")+'"');
    return record(category.name_en,category.name_pt+' · /'+category.slug,
      badge(Number(category.is_active)?"active":"inactive")+' <span>'+esc(category.discovery_count ?? 0)+' products</span>',actions);
  }).join("");
  return pageTitle("Categories","Manage the catalogue taxonomy used by public discovery and product submissions.")+
    '<section class="admin-panel"><h2>Add a category</h2><form class="admin-form-grid" data-admin-form="category"><label>English name<input class="admin-input" name="name_en" maxlength="80" required></label><label>Portuguese name<input class="admin-input" name="name_pt" maxlength="80" required></label><label>Slug<input class="admin-input" name="slug" maxlength="80" placeholder="generated-from-name"></label><label>Icon<input class="admin-input" name="icon" maxlength="40" placeholder="Optional icon name"></label><button class="admin-button primary" type="submit">Create category</button></form></section><section class="admin-panel"><h2>Existing categories</h2>'+(rows || empty("No categories","No categories have been returned."))+'</section>';
}
async function analyticsPage() {
  const data = await request("/analytics");
  const analytics = data.analytics || {};
  const totals = analytics.totals || {};
  const cards = [
    metric("Users",totals.users,"Registered accounts"),
    metric("Creators",totals.creators,"Creator profiles"),
    metric("Discoveries",totals.discoveries,"All statuses"),
    metric("Published",totals.published,"Public discoveries"),
    metric("Comments",totals.comments,"Published comments"),
    metric("Reviews",totals.reviews,"Published reviews"),
    metric("Follows",totals.follows,"Creator follows")
  ].join("");
  const statuses = (analytics.discoveries_by_status || []).map(row=>record(row.status,row.total+" discoveries",badge(row.status),"")).join("");
  const top = (analytics.top_discoveries || []).map(row=>record(row.title,"@"+(row.creator_handle || "creator"),
    '<span>'+esc(row.comments ?? 0)+' comments</span>',"")).join("");
  return pageTitle("Analytics","Platform totals and the most engaged public discoveries. These are database records, not invented traffic estimates.")+
    '<div class="admin-metrics">'+cards+'</div><section class="admin-panel"><h2>Discovery status</h2>'+(statuses || empty("No status data","No status aggregates were returned."))+'</section><section class="admin-panel"><h2>Most discussed discoveries</h2>'+(top || empty("No engagement data","No public discoveries have engagement data yet."))+'</section>';
}
function paymentsPage() {
  return pageTitle("Payment connection","Verify the configured PayPal credentials and webhook from this protected Admin area.")+
    '<section class="admin-panel admin-payment-panel"><div class="admin-eyebrow">PAYPAL · SERVER-SIDE CHECK</div><h2>Payment provider health</h2><p>This test authenticates with PayPal and checks webhook registration. It never exposes the client secret or activates a campaign.</p><button type="button" class="admin-button primary" data-admin-action="verify-paypal">Check payment connection</button><div class="admin-result" data-paypal-result role="status">No check has been run in this session.</div></section>';
}
async function notificationsPage() {
  const data = await request("/notifications");
  const history = (data.history || []).map(item=>record(item.title,item.body,
    '<span>'+esc(item.sent_count ?? 0)+' delivered</span><span>'+esc(item.failed_count ?? 0)+' failed</span><span>'+esc(dateLabel(item.created_at))+'</span>',
    '<a class="admin-button ghost" href="'+esc(item.target_url || "/explore/")+'" target="_blank" rel="noopener">Open link ↗</a>')).join("");
  return pageTitle("Notifications","Send a platform-wide push notification to registered Discover subscribers.")+
    '<section class="admin-panel"><div class="admin-eyebrow">DELIVERY STATUS</div><h2>Push delivery</h2><p>Registered push endpoints are used. The server removes expired subscriptions when delivery reports them.</p><div class="admin-metrics">'+
    metric("Subscribers",data.subscriber_count ?? 0,"Registered installations")+
    metric("Sender",data.sender_configured ? "Ready":"Not configured","Server-side delivery credentials")+
    '</div></section><section class="admin-panel"><h2>Compose notification</h2><form class="admin-form-grid" data-admin-form="notification"><label>Title<input class="admin-input" name="title" maxlength="80" required></label><label>Internal link<input class="admin-input" name="target_url" maxlength="400" value="/explore/" required></label><label class="full">Message<textarea class="admin-textarea" name="body" maxlength="240" rows="3" required></textarea></label><button class="admin-button primary" type="submit">Send notification</button></form></section><section class="admin-panel"><h2>Recent notifications</h2>'+(history || empty("No notifications sent","There is no broadcast history yet."))+'</section>';
}
async function settingsPage() {
  const data = await request("/settings");
  const settings = data.settings || [];
  const rows = settings.map(item=>'<form class="admin-setting-card" data-admin-form="setting" data-key="'+esc(item.key)+'"><div><strong>'+esc(item.key)+'</strong><small>Updated '+esc(dateLabel(item.updated_at))+'</small></div><textarea class="admin-textarea" name="value" rows="5" spellcheck="false">'+esc(JSON.stringify(item.value,null,2))+'</textarea><button class="admin-button secondary" type="submit">Save setting</button></form>').join("");
  return pageTitle("Platform settings","Edit supported site settings. Values are stored as JSON and validated by the server.")+
    '<section class="admin-panel">'+(rows || empty("No settings configured","No editable settings were returned by the platform."))+'</section>';
}
async function teamPage() {
  const values = await Promise.all([request("/members"),request("/users?status=active")]);
  const members = values[0].members || [];
  const users = Array.isArray(values[1]) ? values[1] : (values[1].users || []);
  const assigned = new Set(members.filter(item=>Number(item.is_active)).map(item=>item.user_id));
  const options = users.filter(item=>!assigned.has(item.id)).map(item=>'<option value="'+esc(item.id)+'">'+esc(item.email || item.display_name || item.id)+'</option>').join("");
  const rows = members.map(member=>{
    const controls = member.role==="owner" ? "" : Number(member.is_active) ? '<span class="admin-team-role">'+esc(roleLabel(member.role))+'</span> '+button("team-disable","Remove access",'data-id="'+esc(member.user_id)+'"',"danger") : '<span class="admin-team-role">'+esc(roleLabel(member.role))+'</span> '+button("team-enable","Restore access",'data-id="'+esc(member.user_id)+'" data-role="'+esc(member.role)+'"',"primary");
    return record(member.display_name || member.email,member.email || "No email",
      badge(member.role)+' '+badge(Number(member.is_active)?"active":"inactive")+' <span>Added '+esc(dateLabel(member.granted_at))+'</span>',controls);
  }).join("");
  return pageTitle("Admin team","Grant and revoke access to the existing website administration console.")+
    '<section class="admin-panel"><h2>Add an existing account</h2><p>The user must already have a verified Discover account. New roles never include owner privileges.</p><form class="admin-form-grid" data-admin-form="team-add"><label class="full">Account<select class="admin-select" name="user_id" required><option value="">Select an active account</option>'+options+'</select></label><label>Role<select class="admin-select" name="role"><option value="administrator">Administrator</option><option value="moderator">Moderator</option><option value="editor">Editor</option><option value="analyst">Analyst</option></select></label><button class="admin-button primary" type="submit">Grant access</button></form></section><section class="admin-panel"><h2>Current access</h2>'+(rows || empty("No Admin members","No Admin memberships were returned."))+'</section>';
}
async function auditPage() {
  const data = await request("/audit?page=1");
  const rows = (data.items || []).map(item=>record(item.action,item.actor_email || "System",
    badge(item.outcome)+' <span>'+esc(item.target_type || "")+' · '+esc(item.target_id || "")+'</span><span>'+esc(dateLabel(item.created_at))+'</span>',
    '<details class="admin-audit-detail"><summary>Metadata</summary><pre>'+esc(JSON.stringify(item.metadata || {},null,2))+'</pre></details>')).join("");
  return pageTitle("Audit log","Review administrative actions, actor, target and recorded metadata.")+
    '<section class="admin-panel">'+(rows || empty("No audit activity","No administrative events have been returned."))+'</section>';
}
async function showDiscoveryDetail(id) {
  const data = await request("/discoveries/"+encodeURIComponent(id));
  const item = data.discovery;
  if (!item) throw new Error("discovery_not_found");
  const categories = (item.categories || []).map(value=>value.name_en || value.slug).join(", ");
  const links = (item.links || []).map(value=>{ const href=safeExternalUrl(value.url); return href ? '<li>'+esc(value.link_type)+' · <a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(value.label || value.url)+'</a></li>' : ""; }).join("");
  const history = (item.history || []).map(value=>'<li>'+esc(value.decision || value.action || "Updated")+' · '+esc(dateLabel(value.created_at))+'</li>').join("");
  const modal = '<div class="admin-modal-backdrop" data-admin-modal><section class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-detail-title"><button class="admin-modal-close" type="button" data-admin-action="close-modal" aria-label="Close">×</button><div class="admin-eyebrow">DISCOVERY RECORD</div><h2 id="admin-detail-title">'+esc(item.title)+'</h2><p>'+esc(item.short_description || item.tagline || "")+'</p><div class="admin-detail-grid"><div><small>Status</small><strong>'+esc(item.status)+'</strong></div><div><small>Creator</small><strong>'+esc(item.creator_name || item.creator_email || item.creator_handle || "Unknown")+'</strong></div><div><small>Category</small><strong>'+esc(categories || "Uncategorised")+'</strong></div><div><small>Created</small><strong>'+esc(dateLabel(item.created_at))+'</strong></div></div><h3>Official links</h3><ul>'+(links || "<li>No links stored.</li>")+'</ul><h3>Moderation history</h3><ul>'+(history || "<li>No moderation history.</li>")+'</ul></section></div>';
  rootNode.insertAdjacentHTML("beforeend",modal);
}
async function editDraft(id) {
  const data = await request("/discoveries/"+encodeURIComponent(id));
  const item = data.discovery;
  if (!item) throw new Error("discovery_not_found");
  if (item.status==="published") throw new Error("published_discovery_edits_require_review");
  const modal = '<div class="admin-modal-backdrop" data-admin-modal><section class="admin-modal admin-edit-modal" role="dialog" aria-modal="true"><button class="admin-modal-close" type="button" data-admin-action="close-modal" aria-label="Close">×</button><div class="admin-eyebrow">EDIT UNPUBLISHED DISCOVERY</div><h2>Edit draft</h2><form data-admin-form="discovery-edit" data-id="'+esc(id)+'"><label>Title<input class="admin-input" name="title" maxlength="80" required value="'+esc(item.title)+'"></label><label>Tagline<input class="admin-input" name="tagline" maxlength="100" required value="'+esc(item.tagline || "")+'"></label><label>Short description<textarea class="admin-textarea" name="short_description" maxlength="280" required>'+esc(item.short_description || "")+'</textarea></label><label>Full description<textarea class="admin-textarea" name="description_markdown" maxlength="8000" rows="7">'+esc(item.description_markdown || "")+'</textarea></label><label>Primary HTTPS URL<input class="admin-input" name="primary_url" type="url" value="'+esc(item.primary_url || "")+'"></label><label>SEO title<input class="admin-input" name="seo_title" maxlength="90" value="'+esc(item.seo_title || "")+'"></label><label>SEO description<textarea class="admin-textarea" name="seo_description" maxlength="200">'+esc(item.seo_description || "")+'</textarea></label><button class="admin-button primary" type="submit">Save draft changes</button></form></section></div>';
  rootNode.insertAdjacentHTML("beforeend",modal);
}
async function handleAction(node,action) {
  if (action==="refresh") { await loadTab(currentTab); return; }
  if (action==="signout") {
    await signOutDiscover();
    location.replace("/login/?next=%2Fadmin%2F");
    return;
  }
  if (action==="close-modal") { rootNode.querySelector("[data-admin-modal]")?.remove(); return; }
  if (action==="detail") { await showDiscoveryDetail(node.dataset.id); return; }
  if (action==="manage-featured") {
    currentTab="featured";
    rootNode.querySelectorAll(".admin-nav [data-admin-tab]").forEach(item=>item.classList.toggle("active",item.dataset.adminTab==="featured"));
    await loadTab("featured");
    return;
  }
  if (action==="product-page") {
    discoveryFilters.page=Math.max(1,Number(node.dataset.page)||1);
    await loadTab("discoveries");
    return;
  }
  if (action==="edit-draft") { await editDraft(node.dataset.id); return; }
  if (action==="moderate") {
    const decision = node.dataset.decision;
    const isEdit = node.dataset.type==="edit";
    const needsMessage = ["request_changes","reject","remove","request_edit_changes","reject_edit"].includes(decision);
    const message = needsMessage ? window.prompt("Message to the product owner (required):") : "";
    if (needsMessage && !String(message || "").trim()) return;
    const internal = window.prompt("Internal moderation note (optional):") || "";
    await request("/discoveries/"+encodeURIComponent(node.dataset.id)+"/decision",{
      method:"POST",
      body:{decision,submission_type:isEdit?"edit":"new",creator_message:message || "",internal_note:internal}
    });
    toast("Moderation decision saved.");
    await loadTab("review");
    return;
  }
  if (action==="featured") {
    const featured = node.dataset.featured!=="1";
    await request("/discoveries/"+encodeURIComponent(node.dataset.id)+"/featured",{
      method:"POST",body:{is_featured:featured,featured_rank:100}
    });
    toast(featured?"Discovery featured.":"Discovery removed from featured status.");
    await loadTab("discoveries");
    return;
  }
  if (action==="user-status") {
    const status = node.dataset.status;
    if (!window.confirm(status==="suspended"?"Suspend this account?":"Reactivate this account?")) return;
    await request("/users/"+encodeURIComponent(node.dataset.id)+"/status",{method:"POST",body:{status}});
    toast("Account status updated.");
    await loadTab("users");
    return;
  }
  if (action==="creator-save") {
    const select = rootNode.querySelector('[data-creator-status="'+CSS.escape(node.dataset.id)+'"]');
    await request("/creators/"+encodeURIComponent(node.dataset.id)+"/verification",{method:"POST",body:{status:select?.value || "unverified"}});
    toast("Creator verification updated.");
    await loadTab("creators");
    return;
  }
  if (action==="report-status") {
    const note = window.prompt("Resolution note (optional):") || "";
    await request("/reports/"+encodeURIComponent(node.dataset.id)+"/decision",{method:"POST",body:{status:node.dataset.status,resolution_note:note}});
    toast("Report updated.");
    await loadTab("reports");
    return;
  }
  if (action==="rights-status") {
    const note = window.prompt("Decision note (optional):") || "";
    await request("/rights-requests/"+encodeURIComponent(node.dataset.id)+"/decision",{method:"POST",body:{status:node.dataset.status,resolution_note:note}});
    toast("Rights request updated.");
    await loadTab("rights");
    return;
  }
  if (action==="category-toggle") {
    const active = node.dataset.active!=="1";
    await request("/categories/"+encodeURIComponent(node.dataset.id),{method:"PATCH",body:{is_active:active}});
    toast(active?"Category activated.":"Category deactivated.");
    await loadTab("categories");
    return;
  }
  if (action==="team-enable") {
    await request("/members/"+encodeURIComponent(node.dataset.id),{method:"PUT",body:{role:node.dataset.role || "moderator"}});
    toast("Admin access restored.");
    await loadTab("team");
    return;
  }
  if (action==="team-disable") {
    if (!window.confirm("Remove this administrator's access to the website Admin console?")) return;
    await request("/members/"+encodeURIComponent(node.dataset.id),{method:"DELETE"});
    toast("Admin access removed.");
    await loadTab("team");
    return;
  }
  if (action==="verify-paypal") {
    const output = rootNode.querySelector("[data-paypal-result]");
    if (output) output.textContent = "Checking PayPal credentials and webhook…";
    try {
      const result = await request("/payments/verify-provider",{method:"POST",body:{}});
      if (output) output.innerHTML = '<strong class="admin-success">Connection verified</strong><p>Environment: '+esc(result.mode)+'</p><p>Credentials: verified</p><p>Webhook: '+(result.webhook_configured?"configured":"not confirmed")+'</p><p>Checkout ready: '+(result.checkout_ready?"yes":"no")+'</p>';
    } catch(error) {
      if (output) output.innerHTML = '<strong class="admin-failure">Verification failed</strong><p>'+esc(errorText(error))+'</p>';
      throw error;
    }
    return;
  }
  if (action==="inbox-read") {
    await request("/inbox/"+encodeURIComponent(node.dataset.id)+"/read",{method:"POST",body:{}});
    toast("Notification marked as read.");
    await loadTab("overview");
  }
}
async function handleForm(form,kind) {
  const values = Object.fromEntries(new FormData(form).entries());
  if (kind==="discovery-filter") { discoveryFilters.query=String(values.q || "").trim(); discoveryFilters.status=String(values.status || "all"); discoveryFilters.page=1; await loadTab("discoveries"); return; }
  if (kind==="user-filter") { userSearch=String(values.q || "").trim(); await loadTab("users"); return; }
  if (kind==="product-feature") {
    const featured=Object.prototype.hasOwnProperty.call(values,"is_featured");
    const order=Number(values.featured_order||100);
    await request("/products/"+encodeURIComponent(form.dataset.id)+"/featured",{
      method:"POST",
      body:{is_featured:featured,featured_badge:featured?String(values.featured_badge||""):"",featured_order:featured?order:0}
    });
    toast(featured?"Featured highlight saved.":"Product removed from Featured.");
    await loadTab("featured");
    return;
  }
  if (kind==="category") {
    await request("/categories",{method:"POST",body:{
      name_en:values.name_en,name_pt:values.name_pt,slug:values.slug || undefined,icon:values.icon || ""
    }});
    toast("Category created.");
    await loadTab("categories");
    return;
  }
  if (kind==="team-add") {
    if (!values.user_id) throw new Error("Choose an active Discover account.");
    await request("/members/"+encodeURIComponent(values.user_id),{method:"PUT",body:{role:values.role}});
    toast("Admin role granted.");
    await loadTab("team");
    return;
  }
  if (kind==="setting") {
    let parsed;
    try { parsed = JSON.parse(values.value); } catch { throw new Error("The setting must contain valid JSON."); }
    await request("/settings/"+encodeURIComponent(form.dataset.key),{method:"PUT",body:{value:parsed}});
    toast("Platform setting saved.");
    await loadTab("settings");
    return;
  }
  if (kind==="discovery-edit") {
    const body = {
      title:values.title,tagline:values.tagline,short_description:values.short_description,
      description_markdown:values.description_markdown,primary_url:values.primary_url || null,
      seo_title:values.seo_title,seo_description:values.seo_description
    };
    await request("/discoveries/"+encodeURIComponent(form.dataset.id),{method:"PATCH",body});
    rootNode.querySelector("[data-admin-modal]")?.remove();
    toast("Draft changes saved.");
    await loadTab("discoveries");
    return;
  }
  if (kind==="notification") {
    const result = await request("/notifications",{method:"POST",body:{
      title:values.title,body:values.body,target_url:values.target_url
    }});
    toast("Notification sent to "+(result.notification?.accepted_count ?? 0)+" devices.");
    await loadTab("notifications");
  }
}
export function renderAdmin() {
  return '<div class="admin-root" data-admin-root><div class="admin-loading">Preparing secure Admin…</div></div>';
}
export async function initAdmin() {
  rootNode = document.querySelector("[data-admin-root]");
  if (!rootNode) return;
  try {
    const availability = await checkFirebaseAvailability();
    if (!availability.authenticated) {
      loginGate("Sign in with the Nexauren administrator account. Product owners and regular Discover users cannot enter this area.");
      return;
    }
    const access = await request("/role");
    adminRole = String(access.role || "");
    if (!ROLE_ACCESS[adminRole]) {
      loginGate("This account does not have an active administrator role.");
      return;
    }
    buildShell();
    await loadTab(currentTab);
  } catch(error) {
    const code = String(error?.code || "");
    if (code==="admin_access_required" || code==="permission_denied" || error?.status===403) {
      loginGate("This signed-in account is not authorized to administer Nexauren Discover.");
    } else if (error?.status===401 || code==="authentication_required" || code==="invalid_token") {
      loginGate("Your administrator session is not available. Sign in again to continue.");
    } else {
      loginGate("Admin could not verify this session: "+errorText(error)+". Check your connection and try again.");
    }
  }
}
