const API="/api/v2/directory";
const CATEGORIES=[
  ["tools-software","Tools & Software"],["ai-technology","AI & Technology"],
  ["websites-platforms","Websites & Platforms"],["apps-games","Apps & Games"],
  ["business-services","Business & Services"],["education-resources","Education & Learning"],
  ["design-creativity","Design & Creativity"],["ideas-inspiration","Ideas & Inspiration"],["marketplace","Marketplace"],["other","Other Projects"]
];
const PRICING={unknown:"Not specified",free:"Free",freemium:"Freemium",paid:"Paid","open-source":"Open source"};
const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const splitList=value=>String(value||"").split(",").map(item=>item.trim()).filter(Boolean);
const parseArray=value=>{try{const data=JSON.parse(value||"[]");return Array.isArray(data)?data:[];}catch{return [];}};
const getCategoryName=slug=>CATEGORIES.find(item=>item[0]===slug)?.[1]||"Independent product";
async function api(path,options={}){
  const response=await fetch(API+path,{...options,headers:{"accept":"application/json",...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(data.message||data.error||"The request could not be completed.");error.status=response.status;error.code=data.error||"";throw error;}
  return data;
}
function siteCard(site){
  const name=escapeHtml(site.website_name||"Product");
  const host=(()=>{try{return escapeHtml(new URL(site.website_url).hostname.replace(/^www\./,""));}catch{return "";}})();
  const icon=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':"";
  const tags=parseArray(site.tags_json).slice(0,2).map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("");
  const featured=Number(site.is_featured||0)===1?'<span class="editorial-chip">EDITOR’S PICK</span>':"";
  return '<article class="site-card'+(featured?' site-card-featured':'')+'"><div class="site-card-head"><div class="site-icon"><span>'+escapeHtml(name.slice(0,1).toUpperCase())+'</span>'+icon+'</div><div class="site-card-badges">'+featured+'<span class="category-pill">'+escapeHtml(getCategoryName(site.category_slug))+'</span></div></div><h3><a href="/website/'+encodeURIComponent(site.slug)+'">'+name+'</a></h3>'+(site.tagline?'<p class="site-tagline">'+escapeHtml(site.tagline)+'</p>':"")+'<p class="site-host">'+host+'</p><p class="site-description">'+escapeHtml(site.short_description||site.description)+'</p><div class="site-card-tags">'+tags+'</div><div class="site-card-bottom"><span class="pricing-pill">'+escapeHtml(PRICING[site.pricing_model]||PRICING.unknown)+'</span><a class="card-cta button button-primary" href="/website/'+encodeURIComponent(site.slug)+'" aria-label="Explore '+name+'">Explore product <span aria-hidden="true">↗</span></a></div></article>';
}
function setActiveNav(){
  const path=location.pathname;
  document.querySelectorAll("[data-nav]").forEach(link=>{
    const active=(path==="/"&&link.dataset.nav==="home")||
      (path.startsWith("/categories")||path.startsWith("/category/"))&&link.dataset.nav==="categories"||
      path==="/about"&&link.dataset.nav==="about";
    link.classList.toggle("is-active",Boolean(active));
  });
}
function message(node,text,type){
  if(!node)return;
  node.textContent=text;
  node.className="form-message is-visible "+(type==="success"?"is-success":"is-error");
}
function initSubmission(){
  const form=document.querySelector("#submission-form");
  if(!form)return;
  const submit=form.querySelector('button[type="submit"]'),status=document.querySelector("#form-message");
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const data=new FormData(form);
    const payload={
      website_url:data.get("website_url"),
      contact_email:data.get("contact_email"),
      confirmation:form.querySelector('[name="confirmation"]').checked,
      marketing_opt_in:Boolean(form.querySelector('[name="marketing_opt_in"]')?.checked),
      company_website:data.get("company_website")
    };
    submit.disabled=true;submit.textContent="Submitting…";status.className="form-message";
    try{
      const result=await api("/submissions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
      status.className="form-message is-visible is-success";
      status.innerHTML='<div class="submission-confirmation"><strong>Submission received</strong><p>Your website is now in the editorial review queue. Our team will check the site, prepare its public preview and decide whether it belongs in the catalogue.</p><p>You will receive one email only if the listing is published, with a link to the public page. No approval emails or reminders are sent.</p></div>';
      form.reset();
    }catch(error){message(status,error.message,"error");}
    finally{submit.disabled=false;submit.innerHTML='Submit website <span aria-hidden="true">↗</span>';}
  });
}
function initSearch(){
  const form=document.querySelector("#directory-search"),input=document.querySelector("#directory-search-input");
  const results=document.querySelector("#site-results"),section=document.querySelector("#search-results"),heading=document.querySelector("#search-results-heading");
  if(!form||!input||!results)return;
  form.addEventListener("submit",async event=>{
    event.preventDefault();const q=input.value.trim();if(!q){input.focus();return;}
    const button=form.querySelector("button");if(section)section.hidden=false;button.disabled=true;button.textContent="Searching…";
    try{
      const data=await api("/sites?q="+encodeURIComponent(q)+"&limit=18");
      if(heading)heading.textContent='Results for "'+q+'"';
      results.innerHTML=data.items.length?'<div class="site-grid">'+data.items.map(siteCard).join("")+'</div>':'<div class="empty-state"><div class="empty-icon">⌕</div><h2>No results found</h2><p>Try another search or explore the categories.</p><a class="button button-quiet" href="/categories">Browse categories</a></div>';
      results.scrollIntoView({behavior:"smooth",block:"start"});
    }catch(error){if(heading)heading.textContent=error.message;}
    finally{button.disabled=false;button.innerHTML='Search <span aria-hidden="true">⌕</span>';}
  });
}
function adminAuthError(error){
  const code=String(error?.code||""),reason=String(error?.message||"");
  if(reason==="admin_access_required")return "This Google account is signed in, but it is not authorized to administer Nexauren Discover. Sign out and choose nexaurenstore@gmail.com.";
  if(reason==="verified_email_required")return "Google did not verify this account's email address. Check the Google account and sign in again.";
  if(reason==="account_not_active")return "This Discover account is not active. Contact the platform owner.";
  if(reason==="account_sync_conflict")return "Discover could not safely match this Google account to its user record. No permissions were changed.";
  if(["authentication_required","invalid_token","invalid_token_claims","unknown_signing_key"].includes(reason))return "The Google session could not be verified. Sign out and sign in again.";
  if(code==="auth/popup-blocked")return "The browser blocked the Google sign-in window. Allow pop-ups for test.nexaurenstory.com and try again.";
  if(code==="auth/popup-closed-by-user")return "The Google sign-in window was closed before authentication finished. Try again.";
  if(code==="auth/cancelled-popup-request")return "A Google sign-in request is already in progress. Wait a moment and try again.";
  if(code==="auth/network-request-failed")return "The connection interrupted Google sign-in. Check your internet connection and try again.";
  if(code==="auth/unauthorized-domain")return "This domain is not authorized in Firebase Authentication. Check the authorized domains in Firebase settings.";
  if(code==="auth/operation-not-allowed")return "Google sign-in is not enabled for this Firebase project.";
  return reason||"Google sign-in could not be completed. Please try again.";
}
function adminDescriptionMarkup(value){
  const raw=String(value||"").replace(/\r/g,"").trim();
  if(!raw)return "";
  let paragraphs=raw.split(/\n{2,}/).map(part=>part.trim()).filter(Boolean);
  if(paragraphs.length===1&&paragraphs[0].length>420){
    const sentences=paragraphs[0].match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g)||[paragraphs[0]];
    paragraphs=[];let group="";
    for(const sentence of sentences){
      const next=(group+" "+sentence.trim()).trim();
      if(group&&next.length>420){paragraphs.push(group);group=sentence.trim();}
      else group=next;
    }
    if(group)paragraphs.push(group);
  }
  return paragraphs.map(paragraph=>'<p>'+escapeHtml(paragraph)+'</p>').join("");
}
function listingPreview(item){
  const name=escapeHtml(item.website_name||"Product");
  const host=(()=>{try{return escapeHtml(new URL(item.website_url).hostname.replace(/^www\./,""));}catch{return escapeHtml(item.website_url||"");}})();
  const tags=parseArray(item.tags_json),features=parseArray(item.features_json);
  const favicon=item.favicon_url?'<img src="'+escapeHtml(item.favicon_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">':'';
  const image=item.image_url?'<img src="'+escapeHtml(item.image_url)+'" alt="'+name+' product screenshot" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false">':'';
  const cover=image?'<div class="admin-preview-cover">'+image+'<div class="admin-preview-cover-fallback" hidden>No valid product image</div></div>':'<div class="admin-preview-cover admin-preview-cover-empty">'+favicon+'<span>No product screenshot detected</span></div>';
  const statusLabel=({pending:"Needs editorial review",published:"Published",rejected:"Declined"}[item.status]||item.status);
  const categoryOptions=CATEGORIES.map(([slug,label])=>'<option value="'+slug+'" '+(item.category_slug===slug?'selected':'')+'>'+escapeHtml(label)+'</option>').join("");
  const pricingOptions=Object.entries(PRICING).map(([value,label])=>'<option value="'+value+'" '+((item.pricing_model||"unknown")===value?'selected':'')+'>'+escapeHtml(label)+'</option>').join("");
  const editForm=item.status==="pending"
    ?'<form class="admin-edit-form" data-edit-form>'+
      '<label>Product name<input name="website_name" maxlength="80" required value="'+escapeHtml(item.website_name||"")+'"></label>'+
      '<label>Tagline<input name="tagline" maxlength="100" value="'+escapeHtml(item.tagline||"")+'"></label>'+
      '<label>Short description<textarea name="short_description" rows="4" minlength="40" maxlength="600" required>'+escapeHtml(item.short_description||item.description||"")+'</textarea></label>'+
      '<label>Full description<textarea name="long_description" rows="7" maxlength="4000">'+escapeHtml(item.long_description||"")+'</textarea></label>'+
      '<div class="admin-edit-two"><label>Category<select name="category_slug">'+categoryOptions+'</select></label><label>Pricing<select name="pricing_model">'+pricingOptions+'</select></label></div>'+
      '<label>Tags<input name="tags" value="'+escapeHtml(tags.join(", "))+'" placeholder="productivity, free, online"></label>'+
      '<label>Key features<textarea name="features" rows="3">'+escapeHtml(features.join(", "))+'</textarea></label>'+
      '<label>Platforms<input name="platforms" value="'+escapeHtml(parseArray(item.platforms_json).join(", "))+'" placeholder="Web, Android, iOS"></label>'+
      '<label>Product image URL<input name="image_url" type="url" value="'+escapeHtml(item.image_url||"")+'" placeholder="https://…"></label>'+
      '<label>Favicon URL<input name="favicon_url" type="url" value="'+escapeHtml(item.favicon_url||"")+'" placeholder="https://…"></label>'+
      '<div class="admin-listing-actions"><button type="button" class="button button-quiet" data-action="save">Save preview</button><button type="button" class="button button-primary" data-action="publish">Publish listing</button><button type="button" class="button button-quiet" data-action="reject">Decline</button></div>'+
      '<p class="admin-edit-hint">The contact email is private. The owner receives one confirmation only after publication.</p></form>'
    :'';
  const actions=item.status==="pending"?editForm:'';
  return '<article class="admin-listing" data-id="'+escapeHtml(item.id)+'"><div class="admin-listing-visual">'+cover+'</div><div class="admin-listing-body"><div class="admin-listing-heading"><div class="admin-listing-logo">'+favicon+'</div><div class="admin-listing-title"><h4>'+name+'</h4><a href="'+escapeHtml(item.website_url)+'" target="_blank" rel="noopener noreferrer">'+host+' ↗</a></div><span class="admin-status">'+statusLabel+'</span></div>'+
    (item.tagline?'<p class="admin-listing-tagline">'+escapeHtml(item.tagline)+'</p>':'')+
    '<p class="admin-listing-description">'+escapeHtml(item.short_description||item.description||"No short description detected.")+'</p>'+
    '<div class="admin-listing-meta"><span>'+escapeHtml(getCategoryName(item.category_slug))+'</span><span>'+escapeHtml(PRICING[item.pricing_model]||PRICING.unknown)+'</span><span>'+escapeHtml(item.contact_email||"No contact email")+'</span><span>Language: '+escapeHtml(item.detected_language||"unknown")+'</span></div>'+
    '<details class="admin-preview-details" open><summary>Preview and edit listing</summary><div class="admin-preview-content">'+
    '<p><strong>Official website:</strong> <a href="'+escapeHtml(item.website_url)+'" target="_blank" rel="noopener noreferrer">'+host+'</a></p>'+
    '<p><strong>Submitted:</strong> '+escapeHtml(item.submitted_at||"—")+'</p>'+
    (item.long_description?'<h5>Current full description</h5><div class="admin-preview-description">'+adminDescriptionMarkup(item.long_description)+'</div>':'')+
    actions+'</div></details></div></article>';
}
async function loadAdminQueue(token,status="pending"){
  const dashboard=document.querySelector("#admin-dashboard"),list=document.querySelector("#admin-listings");
  const stats=document.querySelector("#admin-stats"),countNode=document.querySelector("#admin-list-count");
  const title=document.querySelector("#admin-list-title"),description=document.querySelector("#admin-list-description");
  const messageNode=document.querySelector("#admin-message"),refresh=document.querySelector("#admin-refresh");
  if(!dashboard||!list)return;
  dashboard.hidden=false;if(refresh)refresh.disabled=true;
  list.innerHTML='<div class="admin-loading"><span class="admin-spinner"></span><p>Loading listings…</p></div>';
  try{
    const statuses=["pending","published","rejected"];
    const results=await Promise.all(statuses.map(async value=>[value,await api("/admin/submissions?status="+value,{headers:{authorization:"Bearer "+token}})]));
    const collections=Object.fromEntries(results.map(([key,value])=>[key,value.submissions||[]]));
    const labels={pending:"Listings to review",published:"Published listings",rejected:"Declined listings"};
    const statLabels={pending:["Needs review","Waiting for editorial decision"],published:["Published","Visible in the catalogue"],rejected:["Declined","Not added to the catalogue"]};
    if(stats)stats.innerHTML=statuses.map(value=>'<div class="admin-stat"><span>'+statLabels[value][0]+'</span><strong>'+collections[value].length+'</strong><small>'+statLabels[value][1]+'</small></div>').join("");
    document.querySelectorAll(".admin-tabs [data-status]").forEach(tab=>tab.classList.toggle("is-active",tab.dataset.status===status));
    if(title)title.textContent=labels[status]||labels.pending;
    if(description)description.textContent=status==="pending"?"Check the source website, refine the generated preview and publish when the listing is ready.":"Review the history of editorial decisions.";
    if(countNode)countNode.textContent=collections[status].length+" listings";
    list.innerHTML=collections[status].length?collections[status].map(listingPreview).join(""):'<div class="admin-empty"><div>✓</div><h3>'+({pending:"Nothing to review",published:"No published listings yet",rejected:"No declined listings"}[status])+'</h3><p>'+({pending:"New suggestions and curated discoveries will appear here.",published:"Published products will appear in the public catalogue.",rejected:"Declined suggestions are kept out of the public catalogue."}[status])+'</p></div>';
    list.querySelectorAll("[data-action]").forEach(button=>button.addEventListener("click",async()=>{
      const card=button.closest("[data-id]"),id=card?.dataset.id,action=button.dataset.action;
      if(!id)return;
      const editForm=card.querySelector("[data-edit-form]");
      const data=editForm?new FormData(editForm):null;
      const payload=data?{
        website_name:data.get("website_name"),
        tagline:data.get("tagline"),
        short_description:data.get("short_description"),
        long_description:data.get("long_description"),
        category_slug:data.get("category_slug"),
        pricing_model:data.get("pricing_model"),
        tags:splitList(data.get("tags")),
        features:splitList(data.get("features")),
        platforms:splitList(data.get("platforms")),
        image_url:data.get("image_url"),
        favicon_url:data.get("favicon_url")
      }:{};
      if(action==="reject"&&!confirm("Decline this listing? No email will be sent."))return;
      if(action==="publish"&&!confirm("Publish this listing to the public Discover catalogue? The contact receives one confirmation email after publication."))return;
      button.disabled=true;const original=button.textContent;button.textContent=action==="publish"?"Publishing…":action==="save"?"Saving…":"Declining…";
      try{
        if(action==="save"){
          const result=await api("/admin/submissions/"+encodeURIComponent(id),{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(payload)});
          if(messageNode)messageNode.textContent=result.message||"Preview saved.";
          await loadAdminQueue(token,"pending");
        }else if(action==="publish"){
          await api("/admin/submissions/"+encodeURIComponent(id),{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(payload)});
          const result=await api("/admin/submissions/"+encodeURIComponent(id)+"/publish",{method:"POST",headers:{authorization:"Bearer "+token}});
          if(messageNode)messageNode.textContent=result.public_url?"Published: "+result.public_url:"Listing published.";
          await loadAdminQueue(token,"published");
        }else{
          const note=prompt("Internal editorial note (optional):","")||"";
          await api("/admin/submissions/"+encodeURIComponent(id)+"/reject",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({note})});
          if(messageNode)messageNode.textContent="The listing was declined. No email was sent.";
          await loadAdminQueue(token,"pending");
        }
      }catch(error){if(messageNode)messageNode.textContent=adminAuthError(error);button.disabled=false;button.textContent=original;}
    }));
    if(messageNode&&messageNode.textContent==="Loading listings…")messageNode.textContent="Dashboard ready.";
  }catch(error){list.innerHTML='<div class="admin-error">'+escapeHtml(adminAuthError(error))+'</div>';throw error;}
  finally{if(refresh)refresh.disabled=false;}
}
async function loadAdminOperations(token){
  const statsNode=document.querySelector("#admin-ops-stats"),list=document.querySelector("#admin-zero-results");
  if(!statsNode||!list)return;
  list.innerHTML='<p class="admin-loading">Loading search demand…</p>';
  try{
    const data=await api("/admin/operations",{headers:{authorization:"Bearer "+token}});
    const stats=data.stats||{};
    statsNode.innerHTML=[
      ["Published products",stats.published_products||0],["Pending review",stats.pending_submissions||0],
      ["Searches · 30 days",stats.searches_30d||0],["No-result searches",stats.zero_result_searches_30d||0]
    ].map(([label,value])=>'<article class="admin-ops-stat"><span>'+escapeHtml(label)+'</span><strong>'+Number(value).toLocaleString("en-US")+'</strong><small>Live production data</small></article>').join("");
    const rows=data.zero_result_searches||[];
    list.innerHTML=rows.length?rows.map(item=>{
      const query=String(item.query_text||"");
      const google="https://www.google.com/search?q="+encodeURIComponent(query);
      return '<div class="admin-zero-row"><div><div class="admin-zero-query">'+escapeHtml(query)+'</div><div class="admin-zero-meta">'+Number(item.searches||0)+' searches · Last: '+escapeHtml(item.last_seen||"—")+' · '+escapeHtml(item.category_slug||"All categories")+'</div></div><a class="button button-quiet" href="'+google+'" target="_blank" rel="noopener noreferrer">Research product ↗</a></div>';
    }).join(""):'<div class="admin-empty"><h3>No unmatched searches</h3><p>New search terms will appear here as demand is recorded.</p></div>';
  }catch(error){list.innerHTML='<p class="form-message is-error">'+escapeHtml(error.message||"Could not load search analytics.")+'</p>';}
}
async function loadAdminContacts(token,append=false){
  const node=document.querySelector("#admin-contacts");if(!node)return;
  const countNode=document.querySelector("#admin-contact-count");
  const moreButton=document.querySelector("#admin-contacts-more");
  const offset=append?Number(node.dataset.nextOffset||0):0;
  if(!append)node.innerHTML='<tr><td colspan="4">Loading contacts…</td></tr>';
  if(countNode&&!append)countNode.textContent="Loading the contact registry…";
  if(moreButton){moreButton.disabled=true;if(append)moreButton.textContent="Loading…";}
  try{
    const data=await api("/admin/contacts?limit=100&offset="+offset,{headers:{authorization:"Bearer "+token}});
    const contacts=Array.isArray(data.contacts)?data.contacts:[];
    const rows=contacts.map(item=>'<tr><td>'+escapeHtml(item.email||"")+'</td><td>'+Number(item.submissions||0)+'</td><td>'+escapeHtml(item.last_seen||"—")+'</td><td><span class="admin-consent '+(Number(item.marketing_opt_in)===1?"yes":"no")+'">'+(Number(item.marketing_opt_in)===1?"Opted in":"Editorial only")+'</span></td></tr>').join("");
    if(append){if(rows)node.insertAdjacentHTML("beforeend",rows);}
    else node.innerHTML=rows||'<tr><td colspan="4">No contact records yet.</td></tr>';
    const total=Math.max(0,Number(data.total??contacts.length));
    const shown=Math.min(total,offset+contacts.length);
    const nextOffset=data.next_offset;
    node.dataset.nextOffset=nextOffset==null?"":String(nextOffset);
    if(countNode)countNode.textContent="Showing "+shown.toLocaleString()+" of "+total.toLocaleString()+" unique contact emails";
    if(moreButton){
      moreButton.hidden=nextOffset==null;
      moreButton.disabled=false;
      moreButton.textContent="Load more contacts";
    }
  }catch(error){
    if(!append)node.innerHTML='<tr><td colspan="4">'+escapeHtml(error.message||"Could not load contacts.")+'</td></tr>';
    if(countNode)countNode.textContent=append?"More contacts could not be loaded. Use Refresh to try again.":"The contact registry could not be loaded.";
    if(moreButton){moreButton.hidden=!append;moreButton.disabled=false;moreButton.textContent="Retry loading contacts";}
  }
}
async function loadAdminRelations(token){
  const siteSelect=document.querySelector("#relation-site"),relatedSelect=document.querySelector("#relation-related-site"),list=document.querySelector("#admin-relation-list");
  if(!siteSelect||!relatedSelect||!list)return;
  list.innerHTML='<p>Loading relationships…</p>';
  try{
    const [products,links]=await Promise.all([api("/sites?limit=48"),api("/admin/relations",{headers:{authorization:"Bearer "+token}})]);
    const options=(products.items||[]).map(item=>'<option value="'+escapeHtml(item.id)+'">'+escapeHtml(item.website_name)+'</option>').join("");
    siteSelect.innerHTML='<option value="">Choose original product</option>'+options;
    relatedSelect.innerHTML='<option value="">Choose related product</option>'+options;
    const relations=links.relations||[];
    list.innerHTML=relations.length?relations.map(item=>'<div class="admin-relation-row"><div><strong>'+escapeHtml(item.site_name)+' → '+escapeHtml(item.related_name)+'</strong><div class="admin-zero-meta">'+escapeHtml(item.relation_type)+' · order '+Number(item.display_order||0)+'</div></div><button class="button button-quiet" type="button" data-remove-relation="'+escapeHtml(item.id)+'">Remove</button></div>').join(""):'<p>No curated product relationships yet.</p>';
    list.querySelectorAll("[data-remove-relation]").forEach(button=>button.addEventListener("click",async()=>{
      button.disabled=true;
      try{await api("/admin/relations/"+encodeURIComponent(button.dataset.removeRelation),{method:"DELETE",headers:{authorization:"Bearer "+token}});await loadAdminRelations(token);}
      catch(error){button.disabled=false;list.insertAdjacentHTML("afterbegin",'<p class="form-message is-error">'+escapeHtml(error.message)+'</p>');}
    }));
  }catch(error){list.innerHTML='<p>'+escapeHtml(error.message||"Could not load relationships.")+'</p>';}
}
async function loadAdminIntegrations(token){
  const emailNode=document.querySelector("#admin-email-integration"),promoNode=document.querySelector("#admin-promo-integration");
  try{
    const data=await api("/admin/integrations",{headers:{authorization:"Bearer "+token}});
    const gmail=data.integrations?.gmail||{},paypal=data.integrations?.paypal_live||{};
    if(emailNode)emailNode.innerHTML='<article class="admin-integration-card"><span class="admin-integration-status">'+(gmail.credentials_configured?"Credentials available":"Credentials missing")+'</span><h4>Gmail</h4><p>'+(gmail.credentials_configured?"OAuth credentials are present. A sender account connection is still required.":"Add the three Gmail OAuth Worker secrets before connecting the sender.")+'</p><small>GMAIL_OAUTH_CLIENT_ID · GMAIL_OAUTH_CLIENT_SECRET · GMAIL_TOKEN_ENCRYPTION_KEY</small></article>';
    if(promoNode)promoNode.innerHTML='<article class="admin-integration-card"><span class="admin-integration-status">'+(paypal.credentials_configured?"Client credentials installed":"Client credentials missing")+'</span><h4>PayPal Live</h4><p>'+(paypal.credentials_configured?(paypal.webhook_configured?"Client credentials and webhook ID are present. Paid promotion still requires verified ownership and a validated capture flow.":"Production client credentials are present. Add PAYPAL_WEBHOOK_ID and complete verified ownership/payment handling before enabling paid promotions."):"Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET as protected production Worker secrets.")+'</p><small>PAYPAL_CLIENT_ID · PAYPAL_CLIENT_SECRET · PAYPAL_WEBHOOK_ID</small></article>';
  }catch(error){
    if(emailNode)emailNode.innerHTML='<p>'+escapeHtml(error.message||"Gmail status unavailable.")+'</p>';
    if(promoNode)promoNode.innerHTML='<p>'+escapeHtml(error.message||"PayPal status unavailable.")+'</p>';
  }
}
async function loadAdminPanel(panel,token){
  if(panel==="searches")return loadAdminOperations(token);
  if(panel==="contacts")return loadAdminContacts(token);
  if(panel==="relations")return loadAdminRelations(token);
  if(panel==="emails"||panel==="promotions")return loadAdminIntegrations(token);
}

async function initAdmin(){
  const signInButton=document.querySelector("#admin-google-signin");
  if(!signInButton)return;
  const signOutButton=document.querySelector("#admin-signout");
  const messageNode=document.querySelector("#admin-message"),accountNode=document.querySelector("#admin-account");
  const dashboard=document.querySelector("#admin-dashboard"),refreshButton=document.querySelector("#admin-refresh");
  const tabs=document.querySelector(".admin-tabs"),authPanel=document.querySelector("#admin-auth");
  const candidateForm=document.querySelector("#admin-candidate-form"),candidateMessage=document.querySelector("#admin-candidate-message");
  signInButton.disabled=true;
  let authSdk,auth,provider,loadedUid=null,loadingUid=null,currentStatus="pending",activeToken=null;
  const renderUser=async user=>{
    if(!user){
      loadedUid=null;loadingUid=null;activeToken=null;
      authPanel?.classList.remove("is-authenticated");
      signInButton.hidden=false;signInButton.disabled=false;signOutButton.hidden=true;
      accountNode.textContent="";dashboard.hidden=true;
      messageNode.textContent="Sign in with the authorized Google account to administer Nexauren Discover.";
      return;
    }
    authPanel?.classList.add("is-authenticated");
    signInButton.hidden=true;signOutButton.hidden=false;
    accountNode.textContent="Google account: "+(user.email||"authenticated user");
    if(loadedUid===user.uid||loadingUid===user.uid)return;
    loadingUid=user.uid;messageNode.textContent="Checking administrator permissions…";
    try{const token=await user.getIdToken(true);activeToken=token;await loadAdminQueue(token,currentStatus);await loadAdminOperations(token);await loadAdminContacts(token);await loadAdminRelations(token);await loadAdminIntegrations(token);loadedUid=user.uid;}
    catch(error){messageNode.textContent=adminAuthError(error);}
    finally{if(loadingUid===user.uid)loadingUid=null;}
  };
  try{
    const config=await api("/client-config");
    if(!config.apiKey||!config.authDomain||!config.projectId||!config.appId)throw new Error("Firebase client configuration is incomplete.");
    const [appSdk,loadedAuthSdk]=await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js")
    ]);
    authSdk=loadedAuthSdk;const appName="nexauren-discover-admin";
    const firebaseApp=appSdk.getApps().find(item=>item.name===appName)||appSdk.initializeApp({apiKey:config.apiKey,authDomain:config.authDomain,projectId:config.projectId,appId:config.appId},appName);
    auth=authSdk.getAuth(firebaseApp);await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
    provider=new authSdk.GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account",login_hint:"nexaurenstore@gmail.com"});
    authSdk.onAuthStateChanged(auth,user=>{void renderUser(user);});
    signInButton.disabled=false;
    signInButton.addEventListener("click",async()=>{
      signInButton.disabled=true;messageNode.textContent="Opening Google sign-in…";
      try{const credential=await authSdk.signInWithPopup(auth,provider);if(!credential?.user)throw new Error("Google did not return an authenticated account.");await renderUser(credential.user);}
      catch(error){messageNode.textContent=adminAuthError(error);signInButton.disabled=false;}
    });
    signOutButton.addEventListener("click",async()=>{signOutButton.disabled=true;try{await authSdk.signOut(auth);}catch(error){messageNode.textContent=adminAuthError(error);}finally{signOutButton.disabled=false;}});
    if(refreshButton)refreshButton.addEventListener("click",()=>{if(activeToken)void loadAdminQueue(activeToken,currentStatus);});
    if(tabs)tabs.addEventListener("click",event=>{const tab=event.target.closest("[data-status]");if(!tab)return;currentStatus=tab.dataset.status;if(activeToken)void loadAdminQueue(activeToken,currentStatus);});
    document.querySelectorAll("[data-admin-panel]").forEach(button=>button.addEventListener("click",()=>{
      const panel=button.dataset.adminPanel;
      document.querySelectorAll("[data-admin-panel]").forEach(item=>item.classList.toggle("is-active",item===button));
      document.querySelectorAll("[data-admin-area]").forEach(section=>{section.hidden=section.dataset.adminArea!==panel;});
      if(activeToken)void loadAdminPanel(panel,activeToken);
    }));
    document.querySelectorAll("[data-refresh-panel]").forEach(button=>button.addEventListener("click",()=>{if(activeToken)void loadAdminPanel(button.dataset.refreshPanel,activeToken);}));
    const moreContactsButton=document.querySelector("#admin-contacts-more");
    if(moreContactsButton)moreContactsButton.addEventListener("click",()=>{if(activeToken)void loadAdminContacts(activeToken,true);});
    const relationForm=document.querySelector("#admin-relation-form");
    if(relationForm)relationForm.addEventListener("submit",async event=>{
      event.preventDefault();if(!activeToken||!relationForm.reportValidity())return;
      const submit=relationForm.querySelector('button[type="submit"]'),data=new FormData(relationForm),status=document.querySelector("#admin-relation-message");
      submit.disabled=true;
      try{
        const result=await api("/admin/relations",{method:"POST",headers:{authorization:"Bearer "+activeToken,"content-type":"application/json"},body:JSON.stringify({site_id:data.get("site_id"),related_site_id:data.get("related_site_id"),relation_type:data.get("relation_type"),display_order:data.get("display_order")})});
        message(status,result.message||"Relationship saved.","success");await loadAdminRelations(activeToken);
      }catch(error){message(status,error.message||"Could not save product relationship.","error");}
      finally{submit.disabled=false;}
    });
    if(candidateForm)candidateForm.addEventListener("submit",async event=>{
      event.preventDefault();if(!candidateForm.reportValidity()||!activeToken)return;
      const submit=candidateForm.querySelector('button[type="submit"]'),data=new FormData(candidateForm);
      submit.disabled=true;submit.textContent="Preparing draft…";candidateMessage.className="form-message";
      try{
        const result=await api("/admin/candidates",{method:"POST",headers:{authorization:"Bearer "+activeToken,"content-type":"application/json"},body:JSON.stringify({website_url:data.get("website_url"),owner_email:data.get("owner_email")})});
        message(candidateMessage,result.message||"Draft prepared.","success");candidateForm.reset();
        currentStatus="pending";await loadAdminQueue(activeToken,"pending");
      }catch(error){message(candidateMessage,error.message,"error");}
      finally{submit.disabled=false;submit.innerHTML='Prepare draft <span aria-hidden="true">↗</span>';}
    });
  }catch(error){messageNode.textContent=adminAuthError(error);signInButton.disabled=true;}
}
async function initOwnerReview(){
  const approve=document.querySelector("#owner-approve"),decline=document.querySelector("#owner-decline");
  if(!approve&&!decline)return;
  const token=decodeURIComponent(location.pathname.split("/").filter(Boolean).pop()||"");
  const status=document.querySelector("#owner-review-message");
  const finish=async(action)=>{
    approve.disabled=true;decline.disabled=true;
    if(action==="decline"&&!confirm("Decline this product page? Nothing will be published.")){approve.disabled=false;decline.disabled=false;return;}
    try{
      const result=await api("/owner-review/"+encodeURIComponent(token)+"/"+action,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({})});
      message(status,result.message||"Your decision has been recorded.","success");
      approve.hidden=true;decline.hidden=true;
      if(action==="approve"&&result.public_url){
        const publicLink=document.createElement("p");
        publicLink.innerHTML='<strong>Public share link</strong><br><a href="'+escapeHtml(result.public_url)+'">'+escapeHtml(result.public_url)+'</a>';
        status.append(publicLink);
        if(result.manage_url){
          const manageLink=document.createElement("p");
          manageLink.innerHTML='<strong>Private edit link</strong><br><a href="'+escapeHtml(result.manage_url)+'">Edit your product page ↗</a><br><small>Keep this private link secure. It allows anyone who has it to edit your page.</small>';
          status.append(manageLink);
        }
      }
    }catch(error){message(status,error.message,"error");approve.disabled=false;decline.disabled=false;}
  };
  approve?.addEventListener("click",()=>void finish("approve"));
  decline?.addEventListener("click",()=>void finish("decline"));
}
function initOwnerManage(){
  const form=document.querySelector("#owner-edit-form");
  if(!form)return;
  const token=decodeURIComponent(location.pathname.split("/").filter(Boolean).pop()||"");
  const status=document.querySelector("#owner-edit-message");
  const submit=form.querySelector('button[type="submit"]');
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const data=new FormData(form);
    const payload={
      website_name:data.get("website_name"),
      tagline:data.get("tagline"),
      short_description:data.get("short_description"),
      long_description:data.get("long_description"),
      tags:splitList(data.get("tags")),
      features:splitList(data.get("features")),
      platforms:splitList(data.get("platforms"))
    };
    submit.disabled=true;submit.textContent="Saving…";
    try{
      const result=await api("/owner-manage/"+encodeURIComponent(token),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
      message(status,result.message||"Your product page has been updated.","success");
      if(result.public_url){
        const link=document.createElement("p");
        link.innerHTML='<a href="'+escapeHtml(result.public_url)+'" target="_blank" rel="noopener noreferrer">View your public page ↗</a>';
        status.append(link);
      }
    }catch(error){message(status,error.message,"error");}
    finally{submit.disabled=false;submit.textContent="Save changes";}
  });
}
function init(){
  const year=document.querySelector("#year");if(year)year.textContent=String(new Date().getFullYear());
  setActiveNav();initSubmission();initSearch();initAdmin();initOwnerReview();initOwnerManage();
}
init();
