const API="/api/v2/directory";
const CATEGORIES=[
  ["tools-software","Tools & Software"],["ai-technology","AI & Technology"],
  ["websites-platforms","Websites & Platforms"],["apps-games","Apps & Games"],
  ["business-services","Business & Services"],["education-resources","Education & Learning"],
  ["design-creativity","Design & Creativity"],["other","Other Projects"]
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
  const cover=site.image_url||parseArray(site.gallery_json)[0]||"";
  const icon=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':"";
  const image=cover
    ?'<div class="site-card-cover-frame"><img class="site-card-cover" src="'+escapeHtml(cover)+'" alt="'+name+' product image" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="site-card-cover-empty" hidden><span class="site-card-fallback-logo">'+icon+'</span><small>Product preview unavailable</small></div></div>'
    :'<div class="site-card-cover site-card-cover-empty"><span class="site-card-fallback-logo">'+icon+'</span><small>Product preview</small></div>';
  const tags=parseArray(site.tags_json).slice(0,3).map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("");
  const badge=String(site.promotion_badge||"").toLowerCase();
  const badgeLabels={blue:"Blue · Sponsored",gold:"Gold · Sponsored",diamond:"Diamond · Sponsored"};
  const badgeIcon={blue:"✦",gold:"✧",diamond:"◇"};
  const badgeHtml=badgeLabels[badge]?'<span class="promo-badge promo-badge--'+badge+'"><span class="promo-badge-symbol" aria-hidden="true">'+badgeIcon[badge]+'</span>'+badgeLabels[badge]+'</span>':"";
  const cardClass=["blue","gold","diamond"].includes(badge)?" site-card--"+badge:"";
  return '<article class="site-card'+cardClass+'" data-site-id="'+escapeHtml(site.id)+'">'+image+'<div class="site-card-content"><div class="site-card-top"><div class="site-icon">'+icon+'<span>'+escapeHtml(name.slice(0,1).toUpperCase())+'</span></div><span class="category-pill">'+escapeHtml(getCategoryName(site.category_slug))+'</span></div>'+badgeHtml+'<h3><a href="/website/'+encodeURIComponent(site.slug)+'">'+name+'</a></h3>'+(site.tagline?'<p class="site-tagline">'+escapeHtml(site.tagline)+'</p>':"")+'<p class="site-host">'+host+'</p><p class="site-description">'+escapeHtml(site.short_description||site.description)+'</p><div class="site-card-tags">'+tags+'</div><div class="site-card-bottom"><span class="pricing-pill">'+escapeHtml(PRICING[site.pricing_model]||PRICING.unknown)+'</span><a class="text-link" href="/website/'+encodeURIComponent(site.slug)+'">View product ↗</a></div></div></article>';
}
function setActiveNav(){
  const path=location.pathname;
  document.querySelectorAll("[data-nav]").forEach(link=>{
    const active=(path==="/"&&link.dataset.nav==="home")||
      (path.startsWith("/explore")||path==="/search"||path==="/new"||path==="/trending"||path==="/featured"||path==="/gold")&&link.dataset.nav==="explore"||
      (path.startsWith("/categories")||path.startsWith("/category/"))&&link.dataset.nav==="categories"||
      path.startsWith("/news")&&link.dataset.nav==="news"||
      path==="/about"&&link.dataset.nav==="about"||
      path.startsWith("/owners")&&link.dataset.nav==="owners";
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
      website_url:data.get("website_url"),website_name:data.get("website_name"),category:data.get("category"),
      tagline:data.get("tagline"),short_description:data.get("short_description"),long_description:data.get("long_description"),
      tags:splitList(data.get("tags")),pricing_model:data.get("pricing_model"),platforms:splitList(data.get("platforms")),
      github_url:data.get("github_url"),documentation_url:data.get("documentation_url"),social_url:data.get("social_url"),
      contact_email:data.get("contact_email"),language_code:"en",
      confirmation:form.querySelector('[name="confirmation"]').checked,company_website:data.get("company_website")
    };
    submit.disabled=true;submit.textContent="Submitting…";status.className="form-message";
    try{
      const result=await api("/submissions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
      status.className="form-message is-visible is-success";
      status.innerHTML='<div class="submission-confirmation"><strong>Submission received</strong><p>Your project is now in our editorial review queue. The listing information must be in English, but your official website may be in any language. We will review the copy and images before sending your private preview.</p><p>Nothing is published until you receive and approve your private preview link.</p><small>Receipt email status: '+escapeHtml(result.email_status||"not available")+'</small></div>';
      form.reset();
    }catch(error){message(status,error.message,"error");}
    finally{submit.disabled=false;submit.innerHTML='Submit for editorial review <span aria-hidden="true">↗</span>';}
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
      if(heading)heading.textContent='Results for "'+q+'" · '+data.total;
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
function listingPreview(item){
  const name=escapeHtml(item.website_name||"Product");
  const host=(()=>{try{return escapeHtml(new URL(item.website_url).hostname.replace(/^www\./,""));}catch{return escapeHtml(item.website_url||"");}})();
  const tags=parseArray(item.tags_json),features=parseArray(item.features_json);
  const favicon=item.favicon_url?'<img src="'+escapeHtml(item.favicon_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">':'';
  const image=item.image_url?'<img src="'+escapeHtml(item.image_url)+'" alt="'+name+' product screenshot" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false">':'';
  const cover=image?'<div class="admin-preview-cover">'+image+'<div class="admin-preview-cover-fallback" hidden>No valid product image</div></div>':'<div class="admin-preview-cover admin-preview-cover-empty">'+favicon+'<span>No valid product screenshot detected</span></div>';
  const tagHtml=tags.length?'<div class="admin-listing-tags">'+tags.slice(0,5).map(tag=>'<span>'+escapeHtml(tag)+'</span>').join("")+'</div>':'';
  const featureHtml=features.length?'<ul>'+features.slice(0,5).map(feature=>'<li>'+escapeHtml(feature)+'</li>').join("")+'</ul>':'';
  const statusLabel=item.owner_approval_status==="awaiting_owner"?"Awaiting owner approval":({pending:"Needs editorial review",published:"Published",rejected:"Declined"}[item.status]||item.status);
  const imageReady=Boolean(item.image_url&&item.favicon_url&&item.detected_language==="en");
  const actions=item.status==="pending"
    ?'<div class="admin-listing-actions"><button type="button" class="button button-primary" data-action="invite" '+(imageReady?'':'disabled')+'>Send private owner preview</button><button type="button" class="button button-quiet" data-action="reject">Decline</button>'+(imageReady?'':'<p class="admin-blocker">A valid product image, favicon and English listing copy are required before an invitation can be sent.</p>')+'</div>'
    :item.status==="awaiting_owner"
      ?'<div class="admin-listing-actions"><button type="button" class="button button-quiet" data-action="invite" '+(imageReady?'':'disabled')+'>Resend private preview</button><span class="admin-status">Waiting for owner</span></div>'
      :'';
  return '<article class="admin-listing" data-id="'+escapeHtml(item.id)+'"><div class="admin-listing-visual">'+cover+'</div><div class="admin-listing-body"><div class="admin-listing-heading"><div class="admin-listing-logo">'+favicon+'</div><div class="admin-listing-title"><h4>'+name+'</h4><a href="'+escapeHtml(item.website_url)+'" target="_blank" rel="noopener noreferrer">'+host+' ↗</a></div><span class="admin-status">'+statusLabel+'</span></div>'+
    (item.tagline?'<p class="admin-listing-tagline">'+escapeHtml(item.tagline)+'</p>':'')+
    '<p class="admin-listing-description">'+escapeHtml(item.short_description||item.description||"No short description detected.")+'</p>'+
    '<div class="admin-listing-meta"><span>'+escapeHtml(getCategoryName(item.category_slug))+'</span><span>'+escapeHtml(PRICING[item.pricing_model]||PRICING.unknown)+'</span><span>'+escapeHtml(item.contact_email)+'</span><span>Language: '+escapeHtml(item.detected_language||"unknown")+'</span></div>'+
    '<details class="admin-preview-details"><summary>Open full listing preview</summary><div class="admin-preview-content">'+
    (item.long_description?'<h5>Full description</h5><p>'+escapeHtml(item.long_description)+'</p>':'')+
    (tagHtml?'<h5>Tags</h5>'+tagHtml:'')+(featureHtml?'<h5>Key features</h5>'+featureHtml:'')+
    '<p><strong>Website:</strong> <a href="'+escapeHtml(item.website_url)+'" target="_blank" rel="noopener noreferrer">'+host+'</a></p>'+
    '<p><strong>Submitted:</strong> '+escapeHtml(item.submitted_at||"—")+'</p>'+
    (item.owner_approval_status?'<p><strong>Owner approval:</strong> '+escapeHtml(item.owner_approval_status)+'</p>':'')+
    '</div></details>'+actions+'</div></article>';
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
    const statuses=["pending","awaiting_owner","published","rejected"];
    const results=await Promise.all(statuses.map(async value=>[value,await api("/admin/submissions?status="+value,{headers:{authorization:"Bearer "+token}})]));
    const collections=Object.fromEntries(results.map(([key,value])=>[key,value.submissions||[]]));
    const labels={pending:"Listings to review",awaiting_owner:"Awaiting owner approval",published:"Published listings",rejected:"Declined listings"};
    const statLabels={pending:["Needs review","Awaiting editorial review"],awaiting_owner:["Awaiting owner","Private preview sent"],published:["Published","Visible in the directory"],rejected:["Declined","Not approved"]};
    if(stats)stats.innerHTML=statuses.map(value=>'<div class="admin-stat"><span>'+statLabels[value][0]+'</span><strong>'+collections[value].length+'</strong><small>'+statLabels[value][1]+'</small></div>').join("");
    document.querySelectorAll(".admin-tabs [data-status]").forEach(tab=>tab.classList.toggle("is-active",tab.dataset.status===status));
    if(title)title.textContent=labels[status]||labels.pending;
    if(description)description.textContent=status==="pending"?"Preview each prepared listing and send a private approval link when it is ready.":status==="awaiting_owner"?"The project owner has received a private review link.":"Review the history of finished editorial decisions.";
    if(countNode)countNode.textContent=collections[status].length+" listings";
    list.innerHTML=collections[status].length?collections[status].map(listingPreview).join(""):'<div class="admin-empty"><div>✓</div><h3>'+({pending:"Nothing to review",awaiting_owner:"No owner approvals pending",published:"No published listings yet",rejected:"No declined listings"}[status])+'</h3><p>'+({pending:"New projects will appear here after submission or research.",awaiting_owner:"Private approval links will appear here.",published:"Owner-approved products will appear here.",rejected:"Declined products will appear here."}[status])+'</p></div>';
    list.querySelectorAll("[data-action]").forEach(button=>button.addEventListener("click",async()=>{
      const card=button.closest("[data-id]"),id=card?.dataset.id,action=button.dataset.action;
      if(!id)return;
      let note="";
      if(action==="reject"){
        if(!confirm("Decline this listing?"))return;
        note=prompt("Optional note for the owner:", "")||"";
      }else if(!confirm("Send a private, seven-day approval link to this product contact?"))return;
      button.disabled=true;const original=button.textContent;button.textContent=action==="invite"?"Sending…":"Declining…";
      try{
        if(action==="invite"){
          const result=await api("/admin/submissions/"+encodeURIComponent(id)+"/invite",{method:"POST",headers:{authorization:"Bearer "+token}});
          if(messageNode)messageNode.textContent=result.message||"Private approval link sent.";
        }else{
          await api("/admin/submissions/"+encodeURIComponent(id)+"/reject",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({note})});
          if(messageNode)messageNode.textContent="The listing was declined and the owner was notified by email.";
        }
        await loadAdminQueue(token,status);
      }catch(error){if(messageNode)messageNode.textContent=adminAuthError(error);button.disabled=false;button.textContent=original;}
    }));
    await loadAdminListingEdits(token);
    if(messageNode&&messageNode.textContent==="Loading listings…")messageNode.textContent="Dashboard ready.";
  }catch(error){list.innerHTML='<div class="admin-error">'+escapeHtml(adminAuthError(error))+'</div>';throw error;}
  finally{if(refresh)refresh.disabled=false;}
}
async function loadAdminListingEdits(token){
  const list=document.querySelector("#admin-listing-edits");
  const messageNode=document.querySelector("#admin-edits-message");
  const refresh=document.querySelector("#admin-edits-refresh");
  if(!list)return;
  if(refresh)refresh.disabled=true;
  list.innerHTML='<div class="admin-empty">Loading owner changes…</div>';
  try{
    const result=await api("/admin/listing-edits?status=pending",{headers:{authorization:"Bearer "+token}});
    const edits=Array.isArray(result.edits)?result.edits:[];
    if(!edits.length){
      list.innerHTML='<div class="admin-empty"><div>✓</div><h3>No owner changes pending</h3><p>New edit requests from verified owners will appear here.</p></div>';
      return;
    }
    const labels={
      website_name:"Product name",category_slug:"Category",tagline:"Tagline",pricing_model:"Pricing model",
      short_description:"Short description",long_description:"Full description",tags:"Tags",
      platforms:"Platforms",features:"Key features",github_url:"GitHub",documentation_url:"Documentation",
      social_url:"Social profile"
    };
    list.innerHTML=edits.map(item=>{
      let changes={};
      try{changes=JSON.parse(item.changes_json||"{}");}catch{}
      const details=Object.entries(changes).map(([key,value])=>{
        const display=Array.isArray(value)?value.join(", "):value===null?"Remove link":String(value??"");
        return '<div class="admin-edit-change"><strong>'+escapeHtml(labels[key]||key)+'</strong><p>'+escapeHtml(display)+'</p></div>';
      }).join("");
      return '<article class="admin-edit-card" data-edit-id="'+escapeHtml(item.id)+'"><div class="admin-edit-card-head"><div><p class="eyebrow">OWNER LISTING EDIT</p><h3>'+escapeHtml(item.website_name)+'</h3><a href="/website/'+encodeURIComponent(item.slug)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(item.website_url)+' ↗</a></div><span class="admin-edit-owner">'+escapeHtml(item.owner_email)+'</span></div><div class="admin-edit-changes">'+details+'</div><div class="admin-edit-actions"><button class="button button-primary" type="button" data-edit-decision="approved">Approve changes</button><button class="button button-quiet" type="button" data-edit-decision="rejected">Reject</button></div></article>';
    }).join("");
    list.querySelectorAll("[data-edit-decision]").forEach(button=>button.addEventListener("click",async()=>{
      const card=button.closest("[data-edit-id]"),id=card?.dataset.editId,decision=button.dataset.editDecision;
      if(!id)return;
      if(decision==="approved"&&!confirm("Approve these changes and update the public listing?"))return;
      const note=decision==="rejected"?(prompt("Optional note for the owner:","")||""):"";
      button.disabled=true;
      const buttons=[...card.querySelectorAll("button")];buttons.forEach(item=>item.disabled=true);
      try{
        const response=await api("/admin/listing-edits/"+encodeURIComponent(id)+"/review",{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({decision,note})});
        if(messageNode)messageNode.textContent=response.message||"Review saved.";
        await loadAdminListingEdits(token);
      }catch(error){
        if(messageNode)messageNode.textContent=adminAuthError(error);
        buttons.forEach(item=>item.disabled=false);
      }
    }));
  }catch(error){
    list.innerHTML='<div class="admin-error">'+escapeHtml(adminAuthError(error))+'</div>';
  }finally{if(refresh)refresh.disabled=false;}
}
async function loadAdminEditorialSlots(token){
  const select=document.querySelector("#admin-editorial-slot");
  if(!select)return;
  const selected=select.value;
  try{
    const result=await api("/admin/article-slots?status=available",{headers:{authorization:"Bearer "+token}});
    const slots=Array.isArray(result.slots)?result.slots:[];
    select.innerHTML='<option value="">No promotional slot — editorial article</option>'+slots.map(slot=>{
      const amount=(Number(slot.amount_cents||0)/100).toFixed(2);
      return '<option value="'+escapeHtml(slot.id)+'" data-site-id="'+escapeHtml(slot.site_id)+'">Article '+Number(slot.slot_number)+' · '+escapeHtml(slot.website_name)+' · 
  const signInButton=document.querySelector("#admin-google-signin");
  if(!signInButton)return;
  const signOutButton=document.querySelector("#admin-signout");
  const messageNode=document.querySelector("#admin-message"),accountNode=document.querySelector("#admin-account");
  const dashboard=document.querySelector("#admin-dashboard"),refreshButton=document.querySelector("#admin-refresh");
  const editRefreshButton=document.querySelector("#admin-edits-refresh");
  const editorialForm=document.querySelector("#admin-editorial-form");
  const editorialStatus=document.querySelector("#admin-editorial-status");
  const editorialRefresh=document.querySelector("#admin-editorial-refresh");
  const editorialReset=document.querySelector("#admin-editorial-reset");
  const editorialMessage=document.querySelector("#admin-editorial-message");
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
    try{const token=await user.getIdToken(true);activeToken=token;await loadAdminQueue(token,currentStatus);await Promise.all([loadAdminEditorialArticles(token,editorialStatus?.value||"draft"),loadAdminEditorialSlots(token)]);loadedUid=user.uid;}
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
    if(editRefreshButton)editRefreshButton.addEventListener("click",()=>{if(activeToken)void loadAdminListingEdits(activeToken);});
    if(editorialRefresh)editorialRefresh.addEventListener("click",()=>{if(activeToken)void Promise.all([loadAdminEditorialArticles(activeToken,editorialStatus?.value||"draft"),loadAdminEditorialSlots(activeToken)]);});
    if(editorialStatus)editorialStatus.addEventListener("change",()=>{if(activeToken)void loadAdminEditorialArticles(activeToken,editorialStatus.value);});
    if(editorialReset)editorialReset.addEventListener("click",resetAdminEditorialForm);
    if(editorialForm)editorialForm.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!editorialForm.reportValidity()||!activeToken)return;
      const data=new FormData(editorialForm),slotSelect=document.querySelector("#admin-editorial-slot");
      const selectedSlot=slotSelect?.selectedOptions?.[0];
      const articleId=String(data.get("article_id")||"").trim();
      const submitter=event.submitter;
      const desiredStatus=String(submitter?.value||"draft");
      const payload={
        title:data.get("title"),
        excerpt:data.get("excerpt"),
        body_markdown:data.get("body_markdown"),
        seo_title:data.get("seo_title"),
        seo_description:data.get("seo_description"),
        status:desiredStatus
      };
      if(!articleId&&slotSelect?.value){
        payload.promotion_slot_id=slotSelect.value;
        payload.site_id=selectedSlot?.dataset.siteId||"";
      }
      const submitButtons=[...editorialForm.querySelectorAll('button[type="submit"]')];
      submitButtons.forEach(button=>button.disabled=true);
      try{
        const endpoint=articleId?"/admin/articles/"+encodeURIComponent(articleId):"/admin/articles";
        const result=await api(endpoint,{method:articleId?"PATCH":"POST",headers:{authorization:"Bearer "+activeToken,"content-type":"application/json"},body:JSON.stringify(payload)});
        if(editorialMessage)message(editorialMessage,result.message||"Editorial article saved.","success");
        resetAdminEditorialForm();
        await Promise.all([loadAdminEditorialArticles(activeToken,editorialStatus?.value||"draft"),loadAdminEditorialSlots(activeToken)]);
      }catch(error){if(editorialMessage)message(editorialMessage,adminAuthError(error),"error");}
      finally{submitButtons.forEach(button=>button.disabled=false);}
    });
    if(tabs)tabs.addEventListener("click",event=>{const tab=event.target.closest("[data-status]");if(!tab)return;currentStatus=tab.dataset.status;if(activeToken)void loadAdminQueue(activeToken,currentStatus);});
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
    if(action==="decline"&&!confirm("Decline this listing? No public page will be created.")){approve.disabled=false;decline.disabled=false;return;}
    try{
      const result=await api("/owner-review/"+encodeURIComponent(token)+"/"+action,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({})});
      message(status,result.message||"Your decision has been recorded.","success");
      approve.hidden=true;decline.hidden=true;
      if(action==="approve"&&result.public_url){
        status.insertAdjacentHTML("beforeend",'<p><a href="'+escapeHtml(result.public_url)+'">View your published listing ↗</a></p>');
      }
    }catch(error){message(status,error.message,"error");approve.disabled=false;decline.disabled=false;}
  };
  approve?.addEventListener("click",()=>void finish("approve"));
  decline?.addEventListener("click",()=>void finish("decline"));
}

async function initOwnerPortal(){
  const signInButton=document.querySelector("#owner-google-signin");
  if(!signInButton)return;
  const signOutButton=document.querySelector("#owner-signout");
  const messageNode=document.querySelector("#owner-message");
  const accountNode=document.querySelector("#owner-account");
  const dashboard=document.querySelector("#owner-dashboard");
  const claimForm=document.querySelector("#owner-claim-form");
  const claimEmail=document.querySelector("#owner-claim-email");
  const claimResult=document.querySelector("#owner-claim-result");
  const claimTag=document.querySelector("#owner-verification-tag");
  const claimStatus=document.querySelector("#owner-claim-status");
  const verifyButton=document.querySelector("#owner-verify-domain");
  const copyButton=document.querySelector("#owner-copy-tag");
  const sitesNode=document.querySelector("#owner-listings");
  const siteSelect=document.querySelector("#owner-site-select");
  const analyticsNode=document.querySelector("#owner-analytics");
  const chartWrap=document.querySelector("#owner-chart-wrap");
  const chartNode=document.querySelector("#owner-analytics-chart");
  const ga4Form=document.querySelector("#owner-ga4-form");
  const ga4Input=document.querySelector("#owner-ga4-id");
  const ga4Status=document.querySelector("#owner-ga4-status");
  const promotionSelect=document.querySelector("#owner-promotion-site");
  const budgetSlider=document.querySelector("#owner-budget");
  const budgetValue=document.querySelector("#owner-budget-value");
  const promotionDays=document.querySelector("#owner-promotion-days");
  const promotionBadge=document.querySelector("#owner-promotion-badge");
  const promotionPlacement=document.querySelector("#owner-promotion-placement");
  const promotionArticles=document.querySelector("#owner-promotion-articles");
  const payButton=document.querySelector("#owner-paypal-start");
  const payStatus=document.querySelector("#owner-paypal-status");
  const promotionHistory=document.querySelector("#owner-promotion-history");
  const seoForm=document.querySelector("#owner-seo-form");
  const seoSiteSelect=document.querySelector("#owner-seo-site");
  const seoTitle=document.querySelector("#owner-seo-title");
  const seoDescription=document.querySelector("#owner-seo-description");
  const ogTitle=document.querySelector("#owner-og-title");
  const ogDescription=document.querySelector("#owner-og-description");
  const seoStatus=document.querySelector("#owner-seo-status");
  const editForm=document.querySelector("#owner-listing-edit-form");
  const editSiteSelect=document.querySelector("#owner-edit-site");
  const editStatus=document.querySelector("#owner-edit-status");
  const editHistory=document.querySelector("#owner-edit-history");
  const editFields={
    website_name:document.querySelector("#owner-edit-name"),
    category_slug:document.querySelector("#owner-edit-category"),
    tagline:document.querySelector("#owner-edit-tagline"),
    pricing_model:document.querySelector("#owner-edit-pricing"),
    short_description:document.querySelector("#owner-edit-short"),
    long_description:document.querySelector("#owner-edit-long"),
    tags:document.querySelector("#owner-edit-tags"),
    platforms:document.querySelector("#owner-edit-platforms"),
    features:document.querySelector("#owner-edit-features"),
    github_url:document.querySelector("#owner-edit-github"),
    documentation_url:document.querySelector("#owner-edit-docs"),
    social_url:document.querySelector("#owner-edit-social")
  };
  let authSdk=null,auth=null,activeToken=null,ownerSites=[],selectedSiteId="";
  const setStatus=(node,text,kind)=>{if(!node)return;node.textContent=text;node.className="owner-inline-status"+(kind?" is-"+kind:"");};
  async function ownerApi(path,options={}){
    const headers={"accept":"application/json","authorization":"Bearer "+activeToken,...(options.headers||{})};
    const response=await fetch(API+path,{...options,headers});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){const error=new Error(data.message||data.error||"The request could not be completed.");error.status=response.status;throw error;}
    return data;
  }
  function selectedSite(){
    return ownerSites.find(item=>item.id===selectedSiteId)||null;
  }
  function fillSeoFields(){
    const site=selectedSite();
    if(seoTitle)seoTitle.value=site?.seo_title||"";
    if(seoDescription)seoDescription.value=site?.seo_description||"";
    if(ogTitle)ogTitle.value=site?.og_title||"";
    if(ogDescription)ogDescription.value=site?.og_description||"";
    if(seoStatus&&!site)seoStatus.textContent="Claim a listing to manage its SEO metadata.";
    else if(seoStatus&&site)seoStatus.textContent="Editing metadata for "+site.website_name+".";
  }
  function readList(value){
    try{const parsed=JSON.parse(value||"[]");return Array.isArray(parsed)?parsed.join(", "):"";}catch{return "";}
  }
  function fillListingEditor(){
    const site=selectedSite();
    for(const [field,node] of Object.entries(editFields)){
      if(!node)continue;
      if(!site){node.value="";node.disabled=true;continue;}
      node.disabled=false;
      const value=field==="tags"?readList(site.tags_json):field==="features"?readList(site.features_json):field==="platforms"?readList(site.platforms_json):site[field];
      node.value=value??"";
    }
    if(editStatus&&!site)setStatus(editStatus,"Claim a listing to suggest changes.");
    else if(editStatus&&site)setStatus(editStatus,"Editing "+site.website_name+". Changes require editorial approval.");
  }
  async function loadPromotionHistory(){
    const site=selectedSite();
    if(!promotionHistory)return;
    if(!site){promotionHistory.innerHTML='<div class="owner-empty">Choose a listing to view its campaigns.</div>';return;}
    promotionHistory.innerHTML='<div class="owner-empty">Loading promotion history…</div>';
    try{
      const result=await ownerApi("/owner/promotions?site_id="+encodeURIComponent(site.id));
      const promotions=Array.isArray(result.promotions)?result.promotions:[];
      const badgeLabels={blue:"Blue",gold:"Gold",diamond:"Diamond"};
      const slotLabels={available:"Awaiting editorial work",draft:"Draft in progress",pending_review:"Editorial review",published:"Published",rejected:"Needs replacement",cancelled:"Cancelled"};
      promotionHistory.innerHTML=promotions.length?promotions.map(promo=>{
        const end=new Date(promo.ends_at),active=promo.status==="active"&&Number.isFinite(end.getTime())&&end.getTime()>Date.now();
        const badge=badgeLabels[String(promo.badge||"").toLowerCase()]||"No badge";
        const slots=Array.isArray(promo.article_slots)?promo.article_slots:[];
        const statusLabel=active?"Active":promo.status==="cancelled"?"Cancelled":"Ended";
        const slotHtml=slots.length?'<div class="owner-promotion-slots">'+slots.map(slot=>'<div class="owner-promotion-slot"><span>Article '+Number(slot.slot_number)+'</span><strong>'+escapeHtml(slotLabels[slot.status]||slot.status)+'</strong>'+(slot.article_slug?'<a href="/news/'+encodeURIComponent(slot.article_slug)+'">Open article ↗</a>':"")+'</div>').join("")+'</div>':"";
        return '<article class="owner-promotion-card"><div class="owner-promotion-card-head"><div><strong>
    const site=selectedSite();
    if(!editHistory)return;
    if(!site){editHistory.innerHTML='<div class="owner-empty">Select a listing to see previous edit requests.</div>';return;}
    editHistory.innerHTML='<div class="owner-empty">Loading edit history…</div>';
    try{
      const result=await ownerApi("/owner/listing-edits?site_id="+encodeURIComponent(site.id));
      const edits=Array.isArray(result.edits)?result.edits:[];
      const labels={pending:"Pending review",approved:"Approved",rejected:"Rejected"};
      editHistory.innerHTML=edits.length?edits.map(item=>'<article class="owner-edit-history-item"><strong>'+escapeHtml(labels[item.status]||item.status)+'</strong><small>Submitted '+escapeHtml(item.submitted_at||"—")+'</small>'+(item.review_note?'<p>'+escapeHtml(item.review_note)+'</p>':"")+'</article>').join(""):'<div class="owner-empty">No listing edits submitted yet.</div>';
    }catch(error){editHistory.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';}
  }
  function renderSiteOptions(){
    const options='<option value="">Select a claimed listing</option>'+ownerSites.map(site=>'<option value="'+escapeHtml(site.id)+'">'+escapeHtml(site.website_name)+'</option>').join("");
    if(siteSelect)siteSelect.innerHTML=options;
    if(promotionSelect)promotionSelect.innerHTML=options;
    if(seoSiteSelect)seoSiteSelect.innerHTML=options;
    if(editSiteSelect)editSiteSelect.innerHTML=options;
    if(ownerSites.some(site=>site.id===selectedSiteId)){
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
    }else if(ownerSites.length){
      selectedSiteId=ownerSites[0].id;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
    }
  }
  function renderSites(){
    if(!sitesNode)return;
    if(!ownerSites.length){
      sitesNode.innerHTML='<div class="owner-empty"><strong>No claimed listings yet</strong><span>Enter the URL of a published Discover listing above. Unclaimed listings remain visible to everyone.</span></div>';
      return;
    }
    sitesNode.innerHTML=ownerSites.map(site=>{
      const badge=String(site.promotion_badge||"").toLowerCase();
      const labels={blue:"Blue featured",gold:"Gold featured",diamond:"Diamond featured"};
      const badgeHtml=labels[badge]?'<span class="promo-badge promo-badge--'+badge+'">'+labels[badge]+'</span>':"";
      const logo=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy">':'<span>'+escapeHtml(String(site.website_name||"N").slice(0,1))+'</span>';
      return '<article class="owner-listing-card"><div class="owner-listing-logo">'+logo+'</div><div class="owner-listing-copy"><strong>'+escapeHtml(site.website_name)+'</strong><span>'+escapeHtml(site.website_url)+'</span><small>'+escapeHtml(site.category_slug)+'</small></div><div class="owner-listing-meta">'+badgeHtml+'<a href="/website/'+encodeURIComponent(site.slug)+'" target="_blank" rel="noopener noreferrer">Public page ↗</a></div></article>';
    }).join("");
  }
  function updatePromotionPreview(){
    const amount=Number(budgetSlider?.value||5);
    const badge=amount>=20?"Diamond":amount>=10?"Gold":amount>=5?"Blue":"None";
    if(budgetValue)budgetValue.textContent="$"+amount;
    if(promotionDays)promotionDays.textContent=amount+" "+(amount===1?"day":"days");
    if(promotionBadge)promotionBadge.textContent=badge;
    if(promotionPlacement)promotionPlacement.textContent=amount>=5?"Homepage + category":"Category rotation";
    const articles=amount>=40?5:amount>=30?4:amount>=20?3:amount>=10?2:amount>=5?1:0;
    if(promotionArticles)promotionArticles.textContent=articles?"Up to "+articles+" "+(articles===1?"article":"articles"):"Not included";
    if(payButton)payButton.disabled=!selectedSiteId;
  }
  async function loadAnalytics(){
    const site=selectedSite();
    if(!site||!analyticsNode){if(analyticsNode)analyticsNode.innerHTML='<div class="owner-empty">Claim a listing to view its statistics.</div>';if(chartWrap)chartWrap.hidden=true;return;}
    analyticsNode.innerHTML='<div class="owner-empty">Loading verified statistics…</div>';
    try{
      const data=await ownerApi("/owner/analytics?site_id="+encodeURIComponent(site.id));
      const items=[
        ["Listing views",data.totals?.listing_views||0,data.unique_visitors?.listing_views||0],
        ["Card impressions",data.totals?.card_impressions||0,data.unique_visitors?.card_impressions||0],
        ["Website clicks",data.totals?.website_clicks||0,data.unique_visitors?.website_clicks||0]
      ];
      analyticsNode.innerHTML=items.map(item=>'<article class="owner-stat-card"><span>'+item[0]+'</span><strong>'+Number(item[1]).toLocaleString()+'</strong><small>'+Number(item[2]).toLocaleString()+' unique visitors · 30 days</small></article>').join("");
      const byDay=new Map();
      for(const row of data.series||[]){
        const entry=byDay.get(row.metric_date)||{views:0,impressions:0,clicks:0};
        if(row.event_type==="listing_view")entry.views+=Number(row.event_count||0);
        if(row.event_type==="listing_impression")entry.impressions+=Number(row.event_count||0);
        if(row.event_type==="website_click")entry.clicks+=Number(row.event_count||0);
        byDay.set(row.metric_date,entry);
      }
      const dates=Array.from(byDay.keys()).sort();
      if(chartWrap)chartWrap.hidden=!dates.length;
      if(chartNode){
        const max=Math.max(1,...dates.map(day=>byDay.get(day).views+byDay.get(day).impressions+byDay.get(day).clicks));
        chartNode.innerHTML=dates.map(day=>{
          const row=byDay.get(day),total=row.views+row.impressions+row.clicks;
          const height=Math.max(4,Math.round(total/max*100));
          return '<div class="owner-chart-column" title="'+escapeHtml(day)+': '+total+' events"><span class="owner-chart-value">'+total+'</span><div class="owner-chart-bar" style="height:'+height+'%"></div><small>'+escapeHtml(day.slice(5))+'</small></div>';
        }).join("");
      }
    }catch(error){analyticsNode.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';if(chartWrap)chartWrap.hidden=true;}
  }
  async function loadSites(){
    const data=await ownerApi("/owner/sites");
    ownerSites=Array.isArray(data.sites)?data.sites:[];
    renderSiteOptions();renderSites();
    if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
    fillSeoFields();
    fillListingEditor();
    await Promise.all([loadAnalytics(),loadListingEditHistory(),loadPromotionHistory()]);
    updatePromotionPreview();
    return ownerSites;
  }
  async function handlePaypalReturn(){
    const params=new URLSearchParams(location.search);
    if(params.get("paypal")==="cancel"){
      setStatus(payStatus,"PayPal checkout was cancelled. No promotion was activated.","warning");
      history.replaceState(null,"",location.pathname);
      return;
    }
    if(params.get("paypal")!=="return")return;
    const orderId=params.get("token")||params.get("order_id");
    if(!orderId){setStatus(payStatus,"PayPal returned without an order reference. Contact support before trying again.","error");return;}
    setStatus(payStatus,"Confirming your payment directly with PayPal…");
    try{
      const result=await ownerApi("/owner/promotions/capture",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({order_id:orderId})});
      setStatus(payStatus,"Payment confirmed. Your promotion is active for "+result.promotion.duration_days+" days.","success");
      history.replaceState(null,"",location.pathname);
      await loadSites();
    }catch(error){setStatus(payStatus,error.message,"error");}
  }
  const renderUser=async user=>{
    if(!user){
      activeToken=null;ownerSites=[];selectedSiteId="";
      dashboard.hidden=true;signInButton.hidden=false;signInButton.disabled=false;signOutButton.hidden=true;
      accountNode.textContent="";messageNode.textContent="Sign in with the verified Google account you want to use for your listing.";
      return;
    }
    signInButton.hidden=true;signOutButton.hidden=false;accountNode.textContent="Signed in as "+(user.email||"verified Google account");
    claimEmail.value=user.email||"";
    messageNode.textContent="Verifying your account with Nexauren Discover…";
    try{
      activeToken=await user.getIdToken(true);
      dashboard.hidden=false;
      await loadSites();
      messageNode.textContent="Your owner workspace is ready. Claiming a listing is optional.";
      await handlePaypalReturn();
    }catch(error){messageNode.textContent=error.message||"The owner workspace could not be loaded.";}
  };
  try{
    const config=await api("/client-config");
    if(!config.apiKey||!config.authDomain||!config.projectId||!config.appId)throw new Error("Firebase client configuration is incomplete.");
    const [appSdk,loadedAuthSdk]=await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js")
    ]);
    authSdk=loadedAuthSdk;
    const appName="nexauren-discover-owner";
    const firebaseApp=appSdk.getApps().find(item=>item.name===appName)||appSdk.initializeApp({apiKey:config.apiKey,authDomain:config.authDomain,projectId:config.projectId,appId:config.appId},appName);
    auth=authSdk.getAuth(firebaseApp);
    await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
    const provider=new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account"});
    authSdk.onAuthStateChanged(auth,user=>{void renderUser(user);});
    signInButton.disabled=false;
    signInButton.addEventListener("click",async()=>{
      signInButton.disabled=true;messageNode.textContent="Opening secure Google sign-in…";
      try{
        const credential=await authSdk.signInWithPopup(auth,provider);
        if(!credential?.user)throw new Error("Google did not return an authenticated account.");
        await renderUser(credential.user);
      }catch(error){messageNode.textContent=adminAuthError(error);signInButton.disabled=false;}
    });
    signOutButton.addEventListener("click",async()=>{
      signOutButton.disabled=true;
      try{await authSdk.signOut(auth);}catch(error){messageNode.textContent=error.message;}
      finally{signOutButton.disabled=false;}
    });
    claimForm?.addEventListener("submit",async event=>{
      event.preventDefault();if(!claimForm.reportValidity()||!activeToken)return;
      const submit=claimForm.querySelector('button[type="submit"]');
      const data=new FormData(claimForm);
      submit.disabled=true;submit.textContent="Creating verification tag…";
      setStatus(claimStatus,"");
      try{
        const result=await ownerApi("/owner/claims",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({website_url:data.get("website_url"),email:data.get("email")})});
        if(result.already_claimed){setStatus(claimStatus,result.message,"success");await loadSites();return;}
        claimResult.hidden=false;claimTag.textContent=result.verification_tag;
        claimResult.dataset.claimId=result.claim_id;
        setStatus(claimStatus,result.instructions,"success");
      }catch(error){setStatus(claimStatus,error.message,"error");}
      finally{submit.disabled=false;submit.textContent="Generate verification tag";}
    });
    verifyButton?.addEventListener("click",async()=>{
      const claimId=claimResult?.dataset.claimId;
      if(!claimId||!activeToken)return;
      verifyButton.disabled=true;verifyButton.textContent="Checking domain…";
      try{
        const result=await ownerApi("/owner/claims/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({claim_id:claimId})});
        setStatus(claimStatus,result.message,"success");
        claimForm.reset();claimResult.hidden=true;
        await loadSites();
      }catch(error){setStatus(claimStatus,error.message,"error");}
      finally{verifyButton.disabled=false;verifyButton.textContent="Verify domain";}
    });
    copyButton?.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText(claimTag.textContent);setStatus(claimStatus,"Verification tag copied.","success");}
      catch{setStatus(claimStatus,"Copy is unavailable in this browser. Select and copy the tag manually.","error");}
    });
    siteSelect?.addEventListener("change",async()=>{
      selectedSiteId=siteSelect.value;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory(),loadPromotionHistory()]);updatePromotionPreview();
    });
    promotionSelect?.addEventListener("change",()=>{
      selectedSiteId=promotionSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      void loadAnalytics();void loadListingEditHistory();void loadPromotionHistory();updatePromotionPreview();
    });
    seoSiteSelect?.addEventListener("change",async()=>{
      selectedSiteId=seoSiteSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    editSiteSelect?.addEventListener("change",async()=>{
      selectedSiteId=editSiteSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    ga4Form?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(ga4Status,"Select a claimed listing first.","error");return;}
      const submit=ga4Form.querySelector('button[type="submit"]');
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,ga4_measurement_id:ga4Input.value})});
        setStatus(ga4Status,result.message,"success");
        await loadSites();
      }catch(error){setStatus(ga4Status,error.message,"error");}
      finally{submit.disabled=false;}
    });
    editForm?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(editStatus,"Choose a claimed listing first.","error");return;}
      if(!editForm.reportValidity())return;
      const submit=editForm.querySelector('button[type="submit"]');
      const data=new FormData(editForm);
      const split=(value,mode="comma")=>String(value||"").split(mode==="lines"?/\r?\n/:/[\n,]/).map(item=>item.trim()).filter(Boolean);
      const changes={
        website_name:data.get("website_name"),
        category_slug:data.get("category_slug"),
        tagline:data.get("tagline"),
        pricing_model:data.get("pricing_model"),
        short_description:data.get("short_description"),
        long_description:data.get("long_description"),
        tags:split(data.get("tags")),
        platforms:split(data.get("platforms")),
        features:split(data.get("features"),"lines"),
        github_url:data.get("github_url"),
        documentation_url:data.get("documentation_url"),
        social_url:data.get("social_url")
      };
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/listing-edits",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,changes})});
        setStatus(editStatus,result.message||"Changes submitted for editorial review.","success");
        await loadListingEditHistory();
      }catch(error){setStatus(editStatus,error.message,"error");}
      finally{submit.disabled=false;}
    });
    seoForm?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(seoStatus,"Choose a claimed listing first.","error");return;}
      if(!seoForm.reportValidity())return;
      const submit=seoForm.querySelector('button[type="submit"]');
      const data=new FormData(seoForm);
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({
          site_id:selectedSiteId,
          seo_title:data.get("seo_title"),
          seo_description:data.get("seo_description"),
          og_title:data.get("og_title"),
          og_description:data.get("og_description")
        })});
        setStatus(seoStatus,result.message||"SEO settings saved.","success");
        await loadSites();
      }catch(error){setStatus(seoStatus,error.message,"error");}
      finally{submit.disabled=false;}
    });
    budgetSlider?.addEventListener("input",updatePromotionPreview);
    payButton?.addEventListener("click",async()=>{
      if(!selectedSiteId){setStatus(payStatus,"Choose a claimed listing to promote.","error");return;}
      payButton.disabled=true;payButton.textContent="Creating secure PayPal order…";
      try{
        const result=await ownerApi("/owner/promotions/create-order",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,amount_usd:Number(budgetSlider.value)})});
        if(!result.approve_url)throw new Error("PayPal did not provide an approval link.");
        window.location.assign(result.approve_url);
      }catch(error){setStatus(payStatus,error.message,"error");}
      finally{payButton.disabled=false;payButton.textContent="Continue to PayPal";}
    });
  }catch(error){messageNode.textContent=error.message||"Google sign-in is currently unavailable.";signInButton.disabled=true;}
}
function initDirectoryAnalytics(){
  const send=(siteId,eventType)=>{
    if(!siteId)return;
    fetch(API+"/analytics/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:siteId,event_type:eventType}),keepalive:true}).catch(()=>{});
  };
  const cards=[...document.querySelectorAll(".site-card[data-site-id]")];
  if(cards.length&&"IntersectionObserver" in window){
    const seen=new Set();
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting||entry.intersectionRatio<0.5)continue;
        const id=entry.target.dataset.siteId;
        if(id&&!seen.has(id)){seen.add(id);send(id,"listing_impression");}
        observer.unobserve(entry.target);
      }
    },{threshold:[0.5]});
    cards.forEach(card=>observer.observe(card));
  }
  document.querySelectorAll("[data-analytics-outbound][data-site-id]").forEach(link=>{
    link.addEventListener("click",()=>send(link.dataset.siteId,"website_click"),{capture:true});
  });
}
function initGA4Consent(){
  const panel=document.querySelector("#ga4-consent");
  if(!panel)return;
  const id=panel.dataset.ga4Id||"";
  if(!/^G-[A-Z0-9]{6,20}$/.test(id))return;
  const key="nexauren.ga4-consent."+id;
  const load=()=>{
    if(window.__nexaurenGa4Loaded===id)return;
    window.__nexaurenGa4Loaded=id;
    window.dataLayer=window.dataLayer||[];
    window.gtag=function(){window.dataLayer.push(arguments);};
    window.gtag("js",new Date());
    window.gtag("config",id,{anonymize_ip:true,send_page_view:true});
    const script=document.createElement("script");
    script.async=true;script.src="https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(id);
    document.head.appendChild(script);
  };
  let choice="";
  try{choice=localStorage.getItem(key)||"";}catch{}
  if(choice==="accepted"){load();return;}
  if(choice==="declined")return;
  panel.hidden=false;
  document.querySelector("#ga4-accept")?.addEventListener("click",()=>{
    try{localStorage.setItem(key,"accepted");}catch{}
    panel.hidden=true;load();
  });
  document.querySelector("#ga4-decline")?.addEventListener("click",()=>{
    try{localStorage.setItem(key,"declined");}catch{}
    panel.hidden=true;
  });
}

function init(){
  const year=document.querySelector("#year");if(year)year.textContent=String(new Date().getFullYear());
  setActiveNav();initSubmission();initSearch();initAdmin();initOwnerReview();initOwnerPortal();initDirectoryAnalytics();initGA4Consent();
}
init();
+(Number(promo.amount_cents||0)/100).toFixed(2)+' · '+escapeHtml(badge)+'</strong><small>'+Number(promo.duration_days||0)+' days · '+escapeHtml(statusLabel)+'</small></div><small>Ends '+escapeHtml(end.toLocaleDateString())+'</small></div><p>'+Number(promo.articles_used||0)+' of '+Number(promo.included_articles||0)+' editorial articles published</p>'+slotHtml+'</article>';
      }).join(""):'<div class="owner-empty">No promotion campaigns for this listing yet.</div>';
    }catch(error){promotionHistory.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';}
  }
  async function loadListingEditHistory(){
    const site=selectedSite();
    if(!editHistory)return;
    if(!site){editHistory.innerHTML='<div class="owner-empty">Select a listing to see previous edit requests.</div>';return;}
    editHistory.innerHTML='<div class="owner-empty">Loading edit history…</div>';
    try{
      const result=await ownerApi("/owner/listing-edits?site_id="+encodeURIComponent(site.id));
      const edits=Array.isArray(result.edits)?result.edits:[];
      const labels={pending:"Pending review",approved:"Approved",rejected:"Rejected"};
      editHistory.innerHTML=edits.length?edits.map(item=>'<article class="owner-edit-history-item"><strong>'+escapeHtml(labels[item.status]||item.status)+'</strong><small>Submitted '+escapeHtml(item.submitted_at||"—")+'</small>'+(item.review_note?'<p>'+escapeHtml(item.review_note)+'</p>':"")+'</article>').join(""):'<div class="owner-empty">No listing edits submitted yet.</div>';
    }catch(error){editHistory.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';}
  }
  function renderSiteOptions(){
    const options='<option value="">Select a claimed listing</option>'+ownerSites.map(site=>'<option value="'+escapeHtml(site.id)+'">'+escapeHtml(site.website_name)+'</option>').join("");
    if(siteSelect)siteSelect.innerHTML=options;
    if(promotionSelect)promotionSelect.innerHTML=options;
    if(seoSiteSelect)seoSiteSelect.innerHTML=options;
    if(editSiteSelect)editSiteSelect.innerHTML=options;
    if(ownerSites.some(site=>site.id===selectedSiteId)){
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
    }else if(ownerSites.length){
      selectedSiteId=ownerSites[0].id;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
    }
  }
  function renderSites(){
    if(!sitesNode)return;
    if(!ownerSites.length){
      sitesNode.innerHTML='<div class="owner-empty"><strong>No claimed listings yet</strong><span>Enter the URL of a published Discover listing above. Unclaimed listings remain visible to everyone.</span></div>';
      return;
    }
    sitesNode.innerHTML=ownerSites.map(site=>{
      const badge=String(site.promotion_badge||"").toLowerCase();
      const labels={blue:"Blue featured",gold:"Gold featured",diamond:"Diamond featured"};
      const badgeHtml=labels[badge]?'<span class="promo-badge promo-badge--'+badge+'">'+labels[badge]+'</span>':"";
      const logo=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy">':'<span>'+escapeHtml(String(site.website_name||"N").slice(0,1))+'</span>';
      return '<article class="owner-listing-card"><div class="owner-listing-logo">'+logo+'</div><div class="owner-listing-copy"><strong>'+escapeHtml(site.website_name)+'</strong><span>'+escapeHtml(site.website_url)+'</span><small>'+escapeHtml(site.category_slug)+'</small></div><div class="owner-listing-meta">'+badgeHtml+'<a href="/website/'+encodeURIComponent(site.slug)+'" target="_blank" rel="noopener noreferrer">Public page ↗</a></div></article>';
    }).join("");
  }
  function updatePromotionPreview(){
    const amount=Number(budgetSlider?.value||5);
    const badge=amount>=20?"Diamond":amount>=10?"Gold":amount>=5?"Blue":"None";
    if(budgetValue)budgetValue.textContent="$"+amount;
    if(promotionDays)promotionDays.textContent=amount+" "+(amount===1?"day":"days");
    if(promotionBadge)promotionBadge.textContent=badge;
    if(promotionPlacement)promotionPlacement.textContent=amount>=5?"Homepage + category":"Category rotation";
    const articles=amount>=40?5:amount>=30?4:amount>=20?3:amount>=10?2:amount>=5?1:0;
    if(promotionArticles)promotionArticles.textContent=articles?"Up to "+articles+" "+(articles===1?"article":"articles"):"Not included";
    if(payButton)payButton.disabled=!selectedSiteId;
  }
  async function loadAnalytics(){
    const site=selectedSite();
    if(!site||!analyticsNode){if(analyticsNode)analyticsNode.innerHTML='<div class="owner-empty">Claim a listing to view its statistics.</div>';if(chartWrap)chartWrap.hidden=true;return;}
    analyticsNode.innerHTML='<div class="owner-empty">Loading verified statistics…</div>';
    try{
      const data=await ownerApi("/owner/analytics?site_id="+encodeURIComponent(site.id));
      const items=[
        ["Listing views",data.totals?.listing_views||0,data.unique_visitors?.listing_views||0],
        ["Card impressions",data.totals?.card_impressions||0,data.unique_visitors?.card_impressions||0],
        ["Website clicks",data.totals?.website_clicks||0,data.unique_visitors?.website_clicks||0]
      ];
      analyticsNode.innerHTML=items.map(item=>'<article class="owner-stat-card"><span>'+item[0]+'</span><strong>'+Number(item[1]).toLocaleString()+'</strong><small>'+Number(item[2]).toLocaleString()+' unique visitors · 30 days</small></article>').join("");
      const byDay=new Map();
      for(const row of data.series||[]){
        const entry=byDay.get(row.metric_date)||{views:0,impressions:0,clicks:0};
        if(row.event_type==="listing_view")entry.views+=Number(row.event_count||0);
        if(row.event_type==="listing_impression")entry.impressions+=Number(row.event_count||0);
        if(row.event_type==="website_click")entry.clicks+=Number(row.event_count||0);
        byDay.set(row.metric_date,entry);
      }
      const dates=Array.from(byDay.keys()).sort();
      if(chartWrap)chartWrap.hidden=!dates.length;
      if(chartNode){
        const max=Math.max(1,...dates.map(day=>byDay.get(day).views+byDay.get(day).impressions+byDay.get(day).clicks));
        chartNode.innerHTML=dates.map(day=>{
          const row=byDay.get(day),total=row.views+row.impressions+row.clicks;
          const height=Math.max(4,Math.round(total/max*100));
          return '<div class="owner-chart-column" title="'+escapeHtml(day)+': '+total+' events"><span class="owner-chart-value">'+total+'</span><div class="owner-chart-bar" style="height:'+height+'%"></div><small>'+escapeHtml(day.slice(5))+'</small></div>';
        }).join("");
      }
    }catch(error){analyticsNode.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';if(chartWrap)chartWrap.hidden=true;}
  }
  async function loadSites(){
    const data=await ownerApi("/owner/sites");
    ownerSites=Array.isArray(data.sites)?data.sites:[];
    renderSiteOptions();renderSites();
    if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
    fillSeoFields();
    fillListingEditor();
    await Promise.all([loadAnalytics(),loadListingEditHistory()]);
    updatePromotionPreview();
    return ownerSites;
  }
  async function handlePaypalReturn(){
    const params=new URLSearchParams(location.search);
    if(params.get("paypal")==="cancel"){
      setStatus(payStatus,"PayPal checkout was cancelled. No promotion was activated.","warning");
      history.replaceState(null,"",location.pathname);
      return;
    }
    if(params.get("paypal")!=="return")return;
    const orderId=params.get("token")||params.get("order_id");
    if(!orderId){setStatus(payStatus,"PayPal returned without an order reference. Contact support before trying again.","error");return;}
    setStatus(payStatus,"Confirming your payment directly with PayPal…");
    try{
      const result=await ownerApi("/owner/promotions/capture",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({order_id:orderId})});
      setStatus(payStatus,"Payment confirmed. Your promotion is active for "+result.promotion.duration_days+" days.","success");
      history.replaceState(null,"",location.pathname);
      await loadSites();
    }catch(error){setStatus(payStatus,error.message,"error");}
  }
  const renderUser=async user=>{
    if(!user){
      activeToken=null;ownerSites=[];selectedSiteId="";
      dashboard.hidden=true;signInButton.hidden=false;signInButton.disabled=false;signOutButton.hidden=true;
      accountNode.textContent="";messageNode.textContent="Sign in with the verified Google account you want to use for your listing.";
      return;
    }
    signInButton.hidden=true;signOutButton.hidden=false;accountNode.textContent="Signed in as "+(user.email||"verified Google account");
    claimEmail.value=user.email||"";
    messageNode.textContent="Verifying your account with Nexauren Discover…";
    try{
      activeToken=await user.getIdToken(true);
      dashboard.hidden=false;
      await loadSites();
      messageNode.textContent="Your owner workspace is ready. Claiming a listing is optional.";
      await handlePaypalReturn();
    }catch(error){messageNode.textContent=error.message||"The owner workspace could not be loaded.";}
  };
  try{
    const config=await api("/client-config");
    if(!config.apiKey||!config.authDomain||!config.projectId||!config.appId)throw new Error("Firebase client configuration is incomplete.");
    const [appSdk,loadedAuthSdk]=await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js")
    ]);
    authSdk=loadedAuthSdk;
    const appName="nexauren-discover-owner";
    const firebaseApp=appSdk.getApps().find(item=>item.name===appName)||appSdk.initializeApp({apiKey:config.apiKey,authDomain:config.authDomain,projectId:config.projectId,appId:config.appId},appName);
    auth=authSdk.getAuth(firebaseApp);
    await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
    const provider=new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account"});
    authSdk.onAuthStateChanged(auth,user=>{void renderUser(user);});
    signInButton.disabled=false;
    signInButton.addEventListener("click",async()=>{
      signInButton.disabled=true;messageNode.textContent="Opening secure Google sign-in…";
      try{
        const credential=await authSdk.signInWithPopup(auth,provider);
        if(!credential?.user)throw new Error("Google did not return an authenticated account.");
        await renderUser(credential.user);
      }catch(error){messageNode.textContent=adminAuthError(error);signInButton.disabled=false;}
    });
    signOutButton.addEventListener("click",async()=>{
      signOutButton.disabled=true;
      try{await authSdk.signOut(auth);}catch(error){messageNode.textContent=error.message;}
      finally{signOutButton.disabled=false;}
    });
    claimForm?.addEventListener("submit",async event=>{
      event.preventDefault();if(!claimForm.reportValidity()||!activeToken)return;
      const submit=claimForm.querySelector('button[type="submit"]');
      const data=new FormData(claimForm);
      submit.disabled=true;submit.textContent="Creating verification tag…";
      setStatus(claimStatus,"");
      try{
        const result=await ownerApi("/owner/claims",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({website_url:data.get("website_url"),email:data.get("email")})});
        if(result.already_claimed){setStatus(claimStatus,result.message,"success");await loadSites();return;}
        claimResult.hidden=false;claimTag.textContent=result.verification_tag;
        claimResult.dataset.claimId=result.claim_id;
        setStatus(claimStatus,result.instructions,"success");
      }catch(error){setStatus(claimStatus,error.message,"error");}
      finally{submit.disabled=false;submit.textContent="Generate verification tag";}
    });
    verifyButton?.addEventListener("click",async()=>{
      const claimId=claimResult?.dataset.claimId;
      if(!claimId||!activeToken)return;
      verifyButton.disabled=true;verifyButton.textContent="Checking domain…";
      try{
        const result=await ownerApi("/owner/claims/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({claim_id:claimId})});
        setStatus(claimStatus,result.message,"success");
        claimForm.reset();claimResult.hidden=true;
        await loadSites();
      }catch(error){setStatus(claimStatus,error.message,"error");}
      finally{verifyButton.disabled=false;verifyButton.textContent="Verify domain";}
    });
    copyButton?.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText(claimTag.textContent);setStatus(claimStatus,"Verification tag copied.","success");}
      catch{setStatus(claimStatus,"Copy is unavailable in this browser. Select and copy the tag manually.","error");}
    });
    siteSelect?.addEventListener("change",async()=>{
      selectedSiteId=siteSelect.value;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    promotionSelect?.addEventListener("change",()=>{
      selectedSiteId=promotionSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      void loadAnalytics();void loadListingEditHistory();updatePromotionPreview();
    });
    seoSiteSelect?.addEventListener("change",async()=>{
      selectedSiteId=seoSiteSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    editSiteSelect?.addEventListener("change",async()=>{
      selectedSiteId=editSiteSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    ga4Form?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(ga4Status,"Select a claimed listing first.","error");return;}
      const submit=ga4Form.querySelector('button[type="submit"]');
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,ga4_measurement_id:ga4Input.value})});
        setStatus(ga4Status,result.message,"success");
        await loadSites();
      }catch(error){setStatus(ga4Status,error.message,"error");}
      finally{submit.disabled=false;}
    });
    editForm?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(editStatus,"Choose a claimed listing first.","error");return;}
      if(!editForm.reportValidity())return;
      const submit=editForm.querySelector('button[type="submit"]');
      const data=new FormData(editForm);
      const split=(value,mode="comma")=>String(value||"").split(mode==="lines"?/\r?\n/:/[\n,]/).map(item=>item.trim()).filter(Boolean);
      const changes={
        website_name:data.get("website_name"),
        category_slug:data.get("category_slug"),
        tagline:data.get("tagline"),
        pricing_model:data.get("pricing_model"),
        short_description:data.get("short_description"),
        long_description:data.get("long_description"),
        tags:split(data.get("tags")),
        platforms:split(data.get("platforms")),
        features:split(data.get("features"),"lines"),
        github_url:data.get("github_url"),
        documentation_url:data.get("documentation_url"),
        social_url:data.get("social_url")
      };
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/listing-edits",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,changes})});
        setStatus(editStatus,result.message||"Changes submitted for editorial review.","success");
        await loadListingEditHistory();
      }catch(error){setStatus(editStatus,error.message,"error");}
      finally{submit.disabled=false;}
    });
    seoForm?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(seoStatus,"Choose a claimed listing first.","error");return;}
      if(!seoForm.reportValidity())return;
      const submit=seoForm.querySelector('button[type="submit"]');
      const data=new FormData(seoForm);
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({
          site_id:selectedSiteId,
          seo_title:data.get("seo_title"),
          seo_description:data.get("seo_description"),
          og_title:data.get("og_title"),
          og_description:data.get("og_description")
        })});
        setStatus(seoStatus,result.message||"SEO settings saved.","success");
        await loadSites();
      }catch(error){setStatus(seoStatus,error.message,"error");}
      finally{submit.disabled=false;}
    });
    budgetSlider?.addEventListener("input",updatePromotionPreview);
    payButton?.addEventListener("click",async()=>{
      if(!selectedSiteId){setStatus(payStatus,"Choose a claimed listing to promote.","error");return;}
      payButton.disabled=true;payButton.textContent="Creating secure PayPal order…";
      try{
        const result=await ownerApi("/owner/promotions/create-order",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,amount_usd:Number(budgetSlider.value)})});
        if(!result.approve_url)throw new Error("PayPal did not provide an approval link.");
        window.location.assign(result.approve_url);
      }catch(error){setStatus(payStatus,error.message,"error");}
      finally{payButton.disabled=false;payButton.textContent="Continue to PayPal";}
    });
  }catch(error){messageNode.textContent=error.message||"Google sign-in is currently unavailable.";signInButton.disabled=true;}
}
function initDirectoryAnalytics(){
  const send=(siteId,eventType)=>{
    if(!siteId)return;
    fetch(API+"/analytics/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:siteId,event_type:eventType}),keepalive:true}).catch(()=>{});
  };
  const cards=[...document.querySelectorAll(".site-card[data-site-id]")];
  if(cards.length&&"IntersectionObserver" in window){
    const seen=new Set();
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting||entry.intersectionRatio<0.5)continue;
        const id=entry.target.dataset.siteId;
        if(id&&!seen.has(id)){seen.add(id);send(id,"listing_impression");}
        observer.unobserve(entry.target);
      }
    },{threshold:[0.5]});
    cards.forEach(card=>observer.observe(card));
  }
  document.querySelectorAll("[data-analytics-outbound][data-site-id]").forEach(link=>{
    link.addEventListener("click",()=>send(link.dataset.siteId,"website_click"),{capture:true});
  });
}
function initGA4Consent(){
  const panel=document.querySelector("#ga4-consent");
  if(!panel)return;
  const id=panel.dataset.ga4Id||"";
  if(!/^G-[A-Z0-9]{6,20}$/.test(id))return;
  const key="nexauren.ga4-consent."+id;
  const load=()=>{
    if(window.__nexaurenGa4Loaded===id)return;
    window.__nexaurenGa4Loaded=id;
    window.dataLayer=window.dataLayer||[];
    window.gtag=function(){window.dataLayer.push(arguments);};
    window.gtag("js",new Date());
    window.gtag("config",id,{anonymize_ip:true,send_page_view:true});
    const script=document.createElement("script");
    script.async=true;script.src="https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(id);
    document.head.appendChild(script);
  };
  let choice="";
  try{choice=localStorage.getItem(key)||"";}catch{}
  if(choice==="accepted"){load();return;}
  if(choice==="declined")return;
  panel.hidden=false;
  document.querySelector("#ga4-accept")?.addEventListener("click",()=>{
    try{localStorage.setItem(key,"accepted");}catch{}
    panel.hidden=true;load();
  });
  document.querySelector("#ga4-decline")?.addEventListener("click",()=>{
    try{localStorage.setItem(key,"declined");}catch{}
    panel.hidden=true;
  });
}

function init(){
  const year=document.querySelector("#year");if(year)year.textContent=String(new Date().getFullYear());
  setActiveNav();initSubmission();initSearch();initAdmin();initOwnerReview();initOwnerPortal();initDirectoryAnalytics();initGA4Consent();
}
init();
+amount+' '+escapeHtml(String(slot.badge||"").toUpperCase())+'</option>';
    }).join("");
    if(slots.some(slot=>slot.id===selected))select.value=selected;
  }catch(error){
    select.innerHTML='<option value="">Could not load promotional slots</option>';
  }
}
async function loadAdminEditorialArticles(token,status="draft"){
  const list=document.querySelector("#admin-editorial-list");
  const refresh=document.querySelector("#admin-editorial-refresh");
  const messageNode=document.querySelector("#admin-editorial-message");
  if(!list)return;
  if(refresh)refresh.disabled=true;
  list.innerHTML='<div class="admin-empty">Loading editorial articles…</div>';
  try{
    const result=await api("/admin/articles?status="+encodeURIComponent(status),{headers:{authorization:"Bearer "+token}});
    const articles=Array.isArray(result.articles)?result.articles:[];
    const statusLabels={draft:"Draft",pending_review:"Pending review",published:"Published",rejected:"Rejected",archived:"Archived"};
    if(!articles.length){
      list.innerHTML='<div class="admin-empty">No '+escapeHtml(statusLabels[status]||status.toLowerCase())+' articles.</div>';
      return;
    }
    list.innerHTML=articles.map(article=>{
      const wordCount=String(article.body_markdown||"").trim().split(/\s+/).filter(Boolean).length;
      const sponsored=Number(article.is_sponsored)===1;
      return '<article class="admin-article-card" data-article-id="'+escapeHtml(article.id)+'"><div class="admin-article-card-head"><div><p class="eyebrow">'+escapeHtml(statusLabels[article.status]||article.status)+(sponsored?' · <span class="news-sponsored-label">Sponsored</span>':"")+'</p><h3>'+escapeHtml(article.title)+'</h3><p>'+escapeHtml(article.excerpt)+'</p><small>'+wordCount+' words'+(article.website_name?' · '+escapeHtml(article.website_name):"")+(article.slot_number?' · Promotional article '+Number(article.slot_number):"")+'</small></div>'+(article.status==="published"?'<a href="/news/'+encodeURIComponent(article.slug)+'" target="_blank" rel="noopener noreferrer">Open ↗</a>':"")+'</div><div class="admin-article-card-actions"><button class="button button-quiet" type="button" data-article-edit>Edit</button>'+(article.status!=="published"?'<button class="button button-primary" type="button" data-article-status="published">Publish</button>':"")+(article.status!=="archived"?'<button class="button button-quiet" type="button" data-article-status="archived">Archive</button>':"")+'</div></article>';
    }).join("");
    list.querySelectorAll("[data-article-edit]").forEach(button=>button.addEventListener("click",()=>{
      const article=articles.find(item=>item.id===button.closest("[data-article-id]")?.dataset.articleId);
      if(!article)return;
      const fields={
        "admin-editorial-id":article.id,
        "admin-editorial-title":article.title,
        "admin-editorial-excerpt":article.excerpt,
        "admin-editorial-body":article.body_markdown,
        "admin-editorial-seo-title":article.seo_title||"",
        "admin-editorial-seo-description":article.seo_description||""
      };
      for(const [id,value] of Object.entries(fields)){const node=document.getElementById(id);if(node)node.value=value;}
      const slot=document.querySelector("#admin-editorial-slot");if(slot)slot.value="";
      document.querySelector("#admin-editorial-form")?.scrollIntoView({behavior:"smooth",block:"start"});
      if(messageNode)messageNode.textContent="Editing "+article.title+". Saving will update this draft.";
    }));
    list.querySelectorAll("[data-article-status]").forEach(button=>button.addEventListener("click",async()=>{
      const card=button.closest("[data-article-id]"),id=card?.dataset.articleId,statusValue=button.dataset.articleStatus;
      if(!id)return;
      if(statusValue==="published"&&!confirm("Publish this article on Nexauren News? It must contain at least 150 original words."))return;
      button.disabled=true;
      try{
        const response=await api("/admin/articles/"+encodeURIComponent(id),{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({status:statusValue})});
        if(messageNode)messageNode.textContent=response.message||"Article status updated.";
        await Promise.all([loadAdminEditorialArticles(token,status),loadAdminEditorialSlots(token)]);
      }catch(error){
        if(messageNode)messageNode.textContent=adminAuthError(error);
        button.disabled=false;
      }
    }));
  }catch(error){
    list.innerHTML='<div class="admin-error">'+escapeHtml(adminAuthError(error))+'</div>';
  }finally{if(refresh)refresh.disabled=false;}
}
function resetAdminEditorialForm(){
  const form=document.querySelector("#admin-editorial-form");
  if(!form)return;
  form.reset();
  const id=document.querySelector("#admin-editorial-id");if(id)id.value="";
  const slot=document.querySelector("#admin-editorial-slot");if(slot)slot.value="";
  const messageNode=document.querySelector("#admin-editorial-message");
  if(messageNode)messageNode.textContent="New editorial article.";
}
async function initAdmin(){
  const signInButton=document.querySelector("#admin-google-signin");
  if(!signInButton)return;
  const signOutButton=document.querySelector("#admin-signout");
  const messageNode=document.querySelector("#admin-message"),accountNode=document.querySelector("#admin-account");
  const dashboard=document.querySelector("#admin-dashboard"),refreshButton=document.querySelector("#admin-refresh");
  const editRefreshButton=document.querySelector("#admin-edits-refresh");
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
    try{const token=await user.getIdToken(true);activeToken=token;await loadAdminQueue(token,currentStatus);loadedUid=user.uid;}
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
    if(editRefreshButton)editRefreshButton.addEventListener("click",()=>{if(activeToken)void loadAdminListingEdits(activeToken);});
    if(tabs)tabs.addEventListener("click",event=>{const tab=event.target.closest("[data-status]");if(!tab)return;currentStatus=tab.dataset.status;if(activeToken)void loadAdminQueue(activeToken,currentStatus);});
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
    if(action==="decline"&&!confirm("Decline this listing? No public page will be created.")){approve.disabled=false;decline.disabled=false;return;}
    try{
      const result=await api("/owner-review/"+encodeURIComponent(token)+"/"+action,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({})});
      message(status,result.message||"Your decision has been recorded.","success");
      approve.hidden=true;decline.hidden=true;
      if(action==="approve"&&result.public_url){
        status.insertAdjacentHTML("beforeend",'<p><a href="'+escapeHtml(result.public_url)+'">View your published listing ↗</a></p>');
      }
    }catch(error){message(status,error.message,"error");approve.disabled=false;decline.disabled=false;}
  };
  approve?.addEventListener("click",()=>void finish("approve"));
  decline?.addEventListener("click",()=>void finish("decline"));
}

async function initOwnerPortal(){
  const signInButton=document.querySelector("#owner-google-signin");
  if(!signInButton)return;
  const signOutButton=document.querySelector("#owner-signout");
  const messageNode=document.querySelector("#owner-message");
  const accountNode=document.querySelector("#owner-account");
  const dashboard=document.querySelector("#owner-dashboard");
  const claimForm=document.querySelector("#owner-claim-form");
  const claimEmail=document.querySelector("#owner-claim-email");
  const claimResult=document.querySelector("#owner-claim-result");
  const claimTag=document.querySelector("#owner-verification-tag");
  const claimStatus=document.querySelector("#owner-claim-status");
  const verifyButton=document.querySelector("#owner-verify-domain");
  const copyButton=document.querySelector("#owner-copy-tag");
  const sitesNode=document.querySelector("#owner-listings");
  const siteSelect=document.querySelector("#owner-site-select");
  const analyticsNode=document.querySelector("#owner-analytics");
  const chartWrap=document.querySelector("#owner-chart-wrap");
  const chartNode=document.querySelector("#owner-analytics-chart");
  const ga4Form=document.querySelector("#owner-ga4-form");
  const ga4Input=document.querySelector("#owner-ga4-id");
  const ga4Status=document.querySelector("#owner-ga4-status");
  const promotionSelect=document.querySelector("#owner-promotion-site");
  const budgetSlider=document.querySelector("#owner-budget");
  const budgetValue=document.querySelector("#owner-budget-value");
  const promotionDays=document.querySelector("#owner-promotion-days");
  const promotionBadge=document.querySelector("#owner-promotion-badge");
  const promotionPlacement=document.querySelector("#owner-promotion-placement");
  const promotionArticles=document.querySelector("#owner-promotion-articles");
  const payButton=document.querySelector("#owner-paypal-start");
  const payStatus=document.querySelector("#owner-paypal-status");
  const promotionHistory=document.querySelector("#owner-promotion-history");
  const seoForm=document.querySelector("#owner-seo-form");
  const seoSiteSelect=document.querySelector("#owner-seo-site");
  const seoTitle=document.querySelector("#owner-seo-title");
  const seoDescription=document.querySelector("#owner-seo-description");
  const ogTitle=document.querySelector("#owner-og-title");
  const ogDescription=document.querySelector("#owner-og-description");
  const seoStatus=document.querySelector("#owner-seo-status");
  const editForm=document.querySelector("#owner-listing-edit-form");
  const editSiteSelect=document.querySelector("#owner-edit-site");
  const editStatus=document.querySelector("#owner-edit-status");
  const editHistory=document.querySelector("#owner-edit-history");
  const editFields={
    website_name:document.querySelector("#owner-edit-name"),
    category_slug:document.querySelector("#owner-edit-category"),
    tagline:document.querySelector("#owner-edit-tagline"),
    pricing_model:document.querySelector("#owner-edit-pricing"),
    short_description:document.querySelector("#owner-edit-short"),
    long_description:document.querySelector("#owner-edit-long"),
    tags:document.querySelector("#owner-edit-tags"),
    platforms:document.querySelector("#owner-edit-platforms"),
    features:document.querySelector("#owner-edit-features"),
    github_url:document.querySelector("#owner-edit-github"),
    documentation_url:document.querySelector("#owner-edit-docs"),
    social_url:document.querySelector("#owner-edit-social")
  };
  let authSdk=null,auth=null,activeToken=null,ownerSites=[],selectedSiteId="";
  const setStatus=(node,text,kind)=>{if(!node)return;node.textContent=text;node.className="owner-inline-status"+(kind?" is-"+kind:"");};
  async function ownerApi(path,options={}){
    const headers={"accept":"application/json","authorization":"Bearer "+activeToken,...(options.headers||{})};
    const response=await fetch(API+path,{...options,headers});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){const error=new Error(data.message||data.error||"The request could not be completed.");error.status=response.status;throw error;}
    return data;
  }
  function selectedSite(){
    return ownerSites.find(item=>item.id===selectedSiteId)||null;
  }
  function fillSeoFields(){
    const site=selectedSite();
    if(seoTitle)seoTitle.value=site?.seo_title||"";
    if(seoDescription)seoDescription.value=site?.seo_description||"";
    if(ogTitle)ogTitle.value=site?.og_title||"";
    if(ogDescription)ogDescription.value=site?.og_description||"";
    if(seoStatus&&!site)seoStatus.textContent="Claim a listing to manage its SEO metadata.";
    else if(seoStatus&&site)seoStatus.textContent="Editing metadata for "+site.website_name+".";
  }
  function readList(value){
    try{const parsed=JSON.parse(value||"[]");return Array.isArray(parsed)?parsed.join(", "):"";}catch{return "";}
  }
  function fillListingEditor(){
    const site=selectedSite();
    for(const [field,node] of Object.entries(editFields)){
      if(!node)continue;
      if(!site){node.value="";node.disabled=true;continue;}
      node.disabled=false;
      const value=field==="tags"?readList(site.tags_json):field==="features"?readList(site.features_json):field==="platforms"?readList(site.platforms_json):site[field];
      node.value=value??"";
    }
    if(editStatus&&!site)setStatus(editStatus,"Claim a listing to suggest changes.");
    else if(editStatus&&site)setStatus(editStatus,"Editing "+site.website_name+". Changes require editorial approval.");
  }
  async function loadPromotionHistory(){
    const site=selectedSite();
    if(!promotionHistory)return;
    if(!site){promotionHistory.innerHTML='<div class="owner-empty">Choose a listing to view its campaigns.</div>';return;}
    promotionHistory.innerHTML='<div class="owner-empty">Loading promotion history…</div>';
    try{
      const result=await ownerApi("/owner/promotions?site_id="+encodeURIComponent(site.id));
      const promotions=Array.isArray(result.promotions)?result.promotions:[];
      const badgeLabels={blue:"Blue",gold:"Gold",diamond:"Diamond"};
      const slotLabels={available:"Awaiting editorial work",draft:"Draft in progress",pending_review:"Editorial review",published:"Published",rejected:"Needs replacement",cancelled:"Cancelled"};
      promotionHistory.innerHTML=promotions.length?promotions.map(promo=>{
        const end=new Date(promo.ends_at),active=promo.status==="active"&&Number.isFinite(end.getTime())&&end.getTime()>Date.now();
        const badge=badgeLabels[String(promo.badge||"").toLowerCase()]||"No badge";
        const slots=Array.isArray(promo.article_slots)?promo.article_slots:[];
        const statusLabel=active?"Active":promo.status==="cancelled"?"Cancelled":"Ended";
        const slotHtml=slots.length?'<div class="owner-promotion-slots">'+slots.map(slot=>'<div class="owner-promotion-slot"><span>Article '+Number(slot.slot_number)+'</span><strong>'+escapeHtml(slotLabels[slot.status]||slot.status)+'</strong>'+(slot.article_slug?'<a href="/news/'+encodeURIComponent(slot.article_slug)+'">Open article ↗</a>':"")+'</div>').join("")+'</div>':"";
        return '<article class="owner-promotion-card"><div class="owner-promotion-card-head"><div><strong>
    const site=selectedSite();
    if(!editHistory)return;
    if(!site){editHistory.innerHTML='<div class="owner-empty">Select a listing to see previous edit requests.</div>';return;}
    editHistory.innerHTML='<div class="owner-empty">Loading edit history…</div>';
    try{
      const result=await ownerApi("/owner/listing-edits?site_id="+encodeURIComponent(site.id));
      const edits=Array.isArray(result.edits)?result.edits:[];
      const labels={pending:"Pending review",approved:"Approved",rejected:"Rejected"};
      editHistory.innerHTML=edits.length?edits.map(item=>'<article class="owner-edit-history-item"><strong>'+escapeHtml(labels[item.status]||item.status)+'</strong><small>Submitted '+escapeHtml(item.submitted_at||"—")+'</small>'+(item.review_note?'<p>'+escapeHtml(item.review_note)+'</p>':"")+'</article>').join(""):'<div class="owner-empty">No listing edits submitted yet.</div>';
    }catch(error){editHistory.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';}
  }
  function renderSiteOptions(){
    const options='<option value="">Select a claimed listing</option>'+ownerSites.map(site=>'<option value="'+escapeHtml(site.id)+'">'+escapeHtml(site.website_name)+'</option>').join("");
    if(siteSelect)siteSelect.innerHTML=options;
    if(promotionSelect)promotionSelect.innerHTML=options;
    if(seoSiteSelect)seoSiteSelect.innerHTML=options;
    if(editSiteSelect)editSiteSelect.innerHTML=options;
    if(ownerSites.some(site=>site.id===selectedSiteId)){
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
    }else if(ownerSites.length){
      selectedSiteId=ownerSites[0].id;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
    }
  }
  function renderSites(){
    if(!sitesNode)return;
    if(!ownerSites.length){
      sitesNode.innerHTML='<div class="owner-empty"><strong>No claimed listings yet</strong><span>Enter the URL of a published Discover listing above. Unclaimed listings remain visible to everyone.</span></div>';
      return;
    }
    sitesNode.innerHTML=ownerSites.map(site=>{
      const badge=String(site.promotion_badge||"").toLowerCase();
      const labels={blue:"Blue featured",gold:"Gold featured",diamond:"Diamond featured"};
      const badgeHtml=labels[badge]?'<span class="promo-badge promo-badge--'+badge+'">'+labels[badge]+'</span>':"";
      const logo=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy">':'<span>'+escapeHtml(String(site.website_name||"N").slice(0,1))+'</span>';
      return '<article class="owner-listing-card"><div class="owner-listing-logo">'+logo+'</div><div class="owner-listing-copy"><strong>'+escapeHtml(site.website_name)+'</strong><span>'+escapeHtml(site.website_url)+'</span><small>'+escapeHtml(site.category_slug)+'</small></div><div class="owner-listing-meta">'+badgeHtml+'<a href="/website/'+encodeURIComponent(site.slug)+'" target="_blank" rel="noopener noreferrer">Public page ↗</a></div></article>';
    }).join("");
  }
  function updatePromotionPreview(){
    const amount=Number(budgetSlider?.value||5);
    const badge=amount>=20?"Diamond":amount>=10?"Gold":amount>=5?"Blue":"None";
    if(budgetValue)budgetValue.textContent="$"+amount;
    if(promotionDays)promotionDays.textContent=amount+" "+(amount===1?"day":"days");
    if(promotionBadge)promotionBadge.textContent=badge;
    if(promotionPlacement)promotionPlacement.textContent=amount>=5?"Homepage + category":"Category rotation";
    const articles=amount>=40?5:amount>=30?4:amount>=20?3:amount>=10?2:amount>=5?1:0;
    if(promotionArticles)promotionArticles.textContent=articles?"Up to "+articles+" "+(articles===1?"article":"articles"):"Not included";
    if(payButton)payButton.disabled=!selectedSiteId;
  }
  async function loadAnalytics(){
    const site=selectedSite();
    if(!site||!analyticsNode){if(analyticsNode)analyticsNode.innerHTML='<div class="owner-empty">Claim a listing to view its statistics.</div>';if(chartWrap)chartWrap.hidden=true;return;}
    analyticsNode.innerHTML='<div class="owner-empty">Loading verified statistics…</div>';
    try{
      const data=await ownerApi("/owner/analytics?site_id="+encodeURIComponent(site.id));
      const items=[
        ["Listing views",data.totals?.listing_views||0,data.unique_visitors?.listing_views||0],
        ["Card impressions",data.totals?.card_impressions||0,data.unique_visitors?.card_impressions||0],
        ["Website clicks",data.totals?.website_clicks||0,data.unique_visitors?.website_clicks||0]
      ];
      analyticsNode.innerHTML=items.map(item=>'<article class="owner-stat-card"><span>'+item[0]+'</span><strong>'+Number(item[1]).toLocaleString()+'</strong><small>'+Number(item[2]).toLocaleString()+' unique visitors · 30 days</small></article>').join("");
      const byDay=new Map();
      for(const row of data.series||[]){
        const entry=byDay.get(row.metric_date)||{views:0,impressions:0,clicks:0};
        if(row.event_type==="listing_view")entry.views+=Number(row.event_count||0);
        if(row.event_type==="listing_impression")entry.impressions+=Number(row.event_count||0);
        if(row.event_type==="website_click")entry.clicks+=Number(row.event_count||0);
        byDay.set(row.metric_date,entry);
      }
      const dates=Array.from(byDay.keys()).sort();
      if(chartWrap)chartWrap.hidden=!dates.length;
      if(chartNode){
        const max=Math.max(1,...dates.map(day=>byDay.get(day).views+byDay.get(day).impressions+byDay.get(day).clicks));
        chartNode.innerHTML=dates.map(day=>{
          const row=byDay.get(day),total=row.views+row.impressions+row.clicks;
          const height=Math.max(4,Math.round(total/max*100));
          return '<div class="owner-chart-column" title="'+escapeHtml(day)+': '+total+' events"><span class="owner-chart-value">'+total+'</span><div class="owner-chart-bar" style="height:'+height+'%"></div><small>'+escapeHtml(day.slice(5))+'</small></div>';
        }).join("");
      }
    }catch(error){analyticsNode.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';if(chartWrap)chartWrap.hidden=true;}
  }
  async function loadSites(){
    const data=await ownerApi("/owner/sites");
    ownerSites=Array.isArray(data.sites)?data.sites:[];
    renderSiteOptions();renderSites();
    if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
    fillSeoFields();
    fillListingEditor();
    await Promise.all([loadAnalytics(),loadListingEditHistory(),loadPromotionHistory()]);
    updatePromotionPreview();
    return ownerSites;
  }
  async function handlePaypalReturn(){
    const params=new URLSearchParams(location.search);
    if(params.get("paypal")==="cancel"){
      setStatus(payStatus,"PayPal checkout was cancelled. No promotion was activated.","warning");
      history.replaceState(null,"",location.pathname);
      return;
    }
    if(params.get("paypal")!=="return")return;
    const orderId=params.get("token")||params.get("order_id");
    if(!orderId){setStatus(payStatus,"PayPal returned without an order reference. Contact support before trying again.","error");return;}
    setStatus(payStatus,"Confirming your payment directly with PayPal…");
    try{
      const result=await ownerApi("/owner/promotions/capture",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({order_id:orderId})});
      setStatus(payStatus,"Payment confirmed. Your promotion is active for "+result.promotion.duration_days+" days.","success");
      history.replaceState(null,"",location.pathname);
      await loadSites();
    }catch(error){setStatus(payStatus,error.message,"error");}
  }
  const renderUser=async user=>{
    if(!user){
      activeToken=null;ownerSites=[];selectedSiteId="";
      dashboard.hidden=true;signInButton.hidden=false;signInButton.disabled=false;signOutButton.hidden=true;
      accountNode.textContent="";messageNode.textContent="Sign in with the verified Google account you want to use for your listing.";
      return;
    }
    signInButton.hidden=true;signOutButton.hidden=false;accountNode.textContent="Signed in as "+(user.email||"verified Google account");
    claimEmail.value=user.email||"";
    messageNode.textContent="Verifying your account with Nexauren Discover…";
    try{
      activeToken=await user.getIdToken(true);
      dashboard.hidden=false;
      await loadSites();
      messageNode.textContent="Your owner workspace is ready. Claiming a listing is optional.";
      await handlePaypalReturn();
    }catch(error){messageNode.textContent=error.message||"The owner workspace could not be loaded.";}
  };
  try{
    const config=await api("/client-config");
    if(!config.apiKey||!config.authDomain||!config.projectId||!config.appId)throw new Error("Firebase client configuration is incomplete.");
    const [appSdk,loadedAuthSdk]=await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js")
    ]);
    authSdk=loadedAuthSdk;
    const appName="nexauren-discover-owner";
    const firebaseApp=appSdk.getApps().find(item=>item.name===appName)||appSdk.initializeApp({apiKey:config.apiKey,authDomain:config.authDomain,projectId:config.projectId,appId:config.appId},appName);
    auth=authSdk.getAuth(firebaseApp);
    await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
    const provider=new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account"});
    authSdk.onAuthStateChanged(auth,user=>{void renderUser(user);});
    signInButton.disabled=false;
    signInButton.addEventListener("click",async()=>{
      signInButton.disabled=true;messageNode.textContent="Opening secure Google sign-in…";
      try{
        const credential=await authSdk.signInWithPopup(auth,provider);
        if(!credential?.user)throw new Error("Google did not return an authenticated account.");
        await renderUser(credential.user);
      }catch(error){messageNode.textContent=adminAuthError(error);signInButton.disabled=false;}
    });
    signOutButton.addEventListener("click",async()=>{
      signOutButton.disabled=true;
      try{await authSdk.signOut(auth);}catch(error){messageNode.textContent=error.message;}
      finally{signOutButton.disabled=false;}
    });
    claimForm?.addEventListener("submit",async event=>{
      event.preventDefault();if(!claimForm.reportValidity()||!activeToken)return;
      const submit=claimForm.querySelector('button[type="submit"]');
      const data=new FormData(claimForm);
      submit.disabled=true;submit.textContent="Creating verification tag…";
      setStatus(claimStatus,"");
      try{
        const result=await ownerApi("/owner/claims",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({website_url:data.get("website_url"),email:data.get("email")})});
        if(result.already_claimed){setStatus(claimStatus,result.message,"success");await loadSites();return;}
        claimResult.hidden=false;claimTag.textContent=result.verification_tag;
        claimResult.dataset.claimId=result.claim_id;
        setStatus(claimStatus,result.instructions,"success");
      }catch(error){setStatus(claimStatus,error.message,"error");}
      finally{submit.disabled=false;submit.textContent="Generate verification tag";}
    });
    verifyButton?.addEventListener("click",async()=>{
      const claimId=claimResult?.dataset.claimId;
      if(!claimId||!activeToken)return;
      verifyButton.disabled=true;verifyButton.textContent="Checking domain…";
      try{
        const result=await ownerApi("/owner/claims/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({claim_id:claimId})});
        setStatus(claimStatus,result.message,"success");
        claimForm.reset();claimResult.hidden=true;
        await loadSites();
      }catch(error){setStatus(claimStatus,error.message,"error");}
      finally{verifyButton.disabled=false;verifyButton.textContent="Verify domain";}
    });
    copyButton?.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText(claimTag.textContent);setStatus(claimStatus,"Verification tag copied.","success");}
      catch{setStatus(claimStatus,"Copy is unavailable in this browser. Select and copy the tag manually.","error");}
    });
    siteSelect?.addEventListener("change",async()=>{
      selectedSiteId=siteSelect.value;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory(),loadPromotionHistory()]);updatePromotionPreview();
    });
    promotionSelect?.addEventListener("change",()=>{
      selectedSiteId=promotionSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      void loadAnalytics();void loadListingEditHistory();void loadPromotionHistory();updatePromotionPreview();
    });
    seoSiteSelect?.addEventListener("change",async()=>{
      selectedSiteId=seoSiteSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    editSiteSelect?.addEventListener("change",async()=>{
      selectedSiteId=editSiteSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    ga4Form?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(ga4Status,"Select a claimed listing first.","error");return;}
      const submit=ga4Form.querySelector('button[type="submit"]');
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,ga4_measurement_id:ga4Input.value})});
        setStatus(ga4Status,result.message,"success");
        await loadSites();
      }catch(error){setStatus(ga4Status,error.message,"error");}
      finally{submit.disabled=false;}
    });
    editForm?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(editStatus,"Choose a claimed listing first.","error");return;}
      if(!editForm.reportValidity())return;
      const submit=editForm.querySelector('button[type="submit"]');
      const data=new FormData(editForm);
      const split=(value,mode="comma")=>String(value||"").split(mode==="lines"?/\r?\n/:/[\n,]/).map(item=>item.trim()).filter(Boolean);
      const changes={
        website_name:data.get("website_name"),
        category_slug:data.get("category_slug"),
        tagline:data.get("tagline"),
        pricing_model:data.get("pricing_model"),
        short_description:data.get("short_description"),
        long_description:data.get("long_description"),
        tags:split(data.get("tags")),
        platforms:split(data.get("platforms")),
        features:split(data.get("features"),"lines"),
        github_url:data.get("github_url"),
        documentation_url:data.get("documentation_url"),
        social_url:data.get("social_url")
      };
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/listing-edits",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,changes})});
        setStatus(editStatus,result.message||"Changes submitted for editorial review.","success");
        await loadListingEditHistory();
      }catch(error){setStatus(editStatus,error.message,"error");}
      finally{submit.disabled=false;}
    });
    seoForm?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(seoStatus,"Choose a claimed listing first.","error");return;}
      if(!seoForm.reportValidity())return;
      const submit=seoForm.querySelector('button[type="submit"]');
      const data=new FormData(seoForm);
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({
          site_id:selectedSiteId,
          seo_title:data.get("seo_title"),
          seo_description:data.get("seo_description"),
          og_title:data.get("og_title"),
          og_description:data.get("og_description")
        })});
        setStatus(seoStatus,result.message||"SEO settings saved.","success");
        await loadSites();
      }catch(error){setStatus(seoStatus,error.message,"error");}
      finally{submit.disabled=false;}
    });
    budgetSlider?.addEventListener("input",updatePromotionPreview);
    payButton?.addEventListener("click",async()=>{
      if(!selectedSiteId){setStatus(payStatus,"Choose a claimed listing to promote.","error");return;}
      payButton.disabled=true;payButton.textContent="Creating secure PayPal order…";
      try{
        const result=await ownerApi("/owner/promotions/create-order",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,amount_usd:Number(budgetSlider.value)})});
        if(!result.approve_url)throw new Error("PayPal did not provide an approval link.");
        window.location.assign(result.approve_url);
      }catch(error){setStatus(payStatus,error.message,"error");}
      finally{payButton.disabled=false;payButton.textContent="Continue to PayPal";}
    });
  }catch(error){messageNode.textContent=error.message||"Google sign-in is currently unavailable.";signInButton.disabled=true;}
}
function initDirectoryAnalytics(){
  const send=(siteId,eventType)=>{
    if(!siteId)return;
    fetch(API+"/analytics/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:siteId,event_type:eventType}),keepalive:true}).catch(()=>{});
  };
  const cards=[...document.querySelectorAll(".site-card[data-site-id]")];
  if(cards.length&&"IntersectionObserver" in window){
    const seen=new Set();
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting||entry.intersectionRatio<0.5)continue;
        const id=entry.target.dataset.siteId;
        if(id&&!seen.has(id)){seen.add(id);send(id,"listing_impression");}
        observer.unobserve(entry.target);
      }
    },{threshold:[0.5]});
    cards.forEach(card=>observer.observe(card));
  }
  document.querySelectorAll("[data-analytics-outbound][data-site-id]").forEach(link=>{
    link.addEventListener("click",()=>send(link.dataset.siteId,"website_click"),{capture:true});
  });
}
function initGA4Consent(){
  const panel=document.querySelector("#ga4-consent");
  if(!panel)return;
  const id=panel.dataset.ga4Id||"";
  if(!/^G-[A-Z0-9]{6,20}$/.test(id))return;
  const key="nexauren.ga4-consent."+id;
  const load=()=>{
    if(window.__nexaurenGa4Loaded===id)return;
    window.__nexaurenGa4Loaded=id;
    window.dataLayer=window.dataLayer||[];
    window.gtag=function(){window.dataLayer.push(arguments);};
    window.gtag("js",new Date());
    window.gtag("config",id,{anonymize_ip:true,send_page_view:true});
    const script=document.createElement("script");
    script.async=true;script.src="https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(id);
    document.head.appendChild(script);
  };
  let choice="";
  try{choice=localStorage.getItem(key)||"";}catch{}
  if(choice==="accepted"){load();return;}
  if(choice==="declined")return;
  panel.hidden=false;
  document.querySelector("#ga4-accept")?.addEventListener("click",()=>{
    try{localStorage.setItem(key,"accepted");}catch{}
    panel.hidden=true;load();
  });
  document.querySelector("#ga4-decline")?.addEventListener("click",()=>{
    try{localStorage.setItem(key,"declined");}catch{}
    panel.hidden=true;
  });
}

function init(){
  const year=document.querySelector("#year");if(year)year.textContent=String(new Date().getFullYear());
  setActiveNav();initSubmission();initSearch();initAdmin();initOwnerReview();initOwnerPortal();initDirectoryAnalytics();initGA4Consent();
}
init();
+(Number(promo.amount_cents||0)/100).toFixed(2)+' · '+escapeHtml(badge)+'</strong><small>'+Number(promo.duration_days||0)+' days · '+escapeHtml(statusLabel)+'</small></div><small>Ends '+escapeHtml(end.toLocaleDateString())+'</small></div><p>'+Number(promo.articles_used||0)+' of '+Number(promo.included_articles||0)+' editorial articles published</p>'+slotHtml+'</article>';
      }).join(""):'<div class="owner-empty">No promotion campaigns for this listing yet.</div>';
    }catch(error){promotionHistory.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';}
  }
  async function loadListingEditHistory(){
    const site=selectedSite();
    if(!editHistory)return;
    if(!site){editHistory.innerHTML='<div class="owner-empty">Select a listing to see previous edit requests.</div>';return;}
    editHistory.innerHTML='<div class="owner-empty">Loading edit history…</div>';
    try{
      const result=await ownerApi("/owner/listing-edits?site_id="+encodeURIComponent(site.id));
      const edits=Array.isArray(result.edits)?result.edits:[];
      const labels={pending:"Pending review",approved:"Approved",rejected:"Rejected"};
      editHistory.innerHTML=edits.length?edits.map(item=>'<article class="owner-edit-history-item"><strong>'+escapeHtml(labels[item.status]||item.status)+'</strong><small>Submitted '+escapeHtml(item.submitted_at||"—")+'</small>'+(item.review_note?'<p>'+escapeHtml(item.review_note)+'</p>':"")+'</article>').join(""):'<div class="owner-empty">No listing edits submitted yet.</div>';
    }catch(error){editHistory.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';}
  }
  function renderSiteOptions(){
    const options='<option value="">Select a claimed listing</option>'+ownerSites.map(site=>'<option value="'+escapeHtml(site.id)+'">'+escapeHtml(site.website_name)+'</option>').join("");
    if(siteSelect)siteSelect.innerHTML=options;
    if(promotionSelect)promotionSelect.innerHTML=options;
    if(seoSiteSelect)seoSiteSelect.innerHTML=options;
    if(editSiteSelect)editSiteSelect.innerHTML=options;
    if(ownerSites.some(site=>site.id===selectedSiteId)){
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
    }else if(ownerSites.length){
      selectedSiteId=ownerSites[0].id;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
    }
  }
  function renderSites(){
    if(!sitesNode)return;
    if(!ownerSites.length){
      sitesNode.innerHTML='<div class="owner-empty"><strong>No claimed listings yet</strong><span>Enter the URL of a published Discover listing above. Unclaimed listings remain visible to everyone.</span></div>';
      return;
    }
    sitesNode.innerHTML=ownerSites.map(site=>{
      const badge=String(site.promotion_badge||"").toLowerCase();
      const labels={blue:"Blue featured",gold:"Gold featured",diamond:"Diamond featured"};
      const badgeHtml=labels[badge]?'<span class="promo-badge promo-badge--'+badge+'">'+labels[badge]+'</span>':"";
      const logo=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy">':'<span>'+escapeHtml(String(site.website_name||"N").slice(0,1))+'</span>';
      return '<article class="owner-listing-card"><div class="owner-listing-logo">'+logo+'</div><div class="owner-listing-copy"><strong>'+escapeHtml(site.website_name)+'</strong><span>'+escapeHtml(site.website_url)+'</span><small>'+escapeHtml(site.category_slug)+'</small></div><div class="owner-listing-meta">'+badgeHtml+'<a href="/website/'+encodeURIComponent(site.slug)+'" target="_blank" rel="noopener noreferrer">Public page ↗</a></div></article>';
    }).join("");
  }
  function updatePromotionPreview(){
    const amount=Number(budgetSlider?.value||5);
    const badge=amount>=20?"Diamond":amount>=10?"Gold":amount>=5?"Blue":"None";
    if(budgetValue)budgetValue.textContent="$"+amount;
    if(promotionDays)promotionDays.textContent=amount+" "+(amount===1?"day":"days");
    if(promotionBadge)promotionBadge.textContent=badge;
    if(promotionPlacement)promotionPlacement.textContent=amount>=5?"Homepage + category":"Category rotation";
    const articles=amount>=40?5:amount>=30?4:amount>=20?3:amount>=10?2:amount>=5?1:0;
    if(promotionArticles)promotionArticles.textContent=articles?"Up to "+articles+" "+(articles===1?"article":"articles"):"Not included";
    if(payButton)payButton.disabled=!selectedSiteId;
  }
  async function loadAnalytics(){
    const site=selectedSite();
    if(!site||!analyticsNode){if(analyticsNode)analyticsNode.innerHTML='<div class="owner-empty">Claim a listing to view its statistics.</div>';if(chartWrap)chartWrap.hidden=true;return;}
    analyticsNode.innerHTML='<div class="owner-empty">Loading verified statistics…</div>';
    try{
      const data=await ownerApi("/owner/analytics?site_id="+encodeURIComponent(site.id));
      const items=[
        ["Listing views",data.totals?.listing_views||0,data.unique_visitors?.listing_views||0],
        ["Card impressions",data.totals?.card_impressions||0,data.unique_visitors?.card_impressions||0],
        ["Website clicks",data.totals?.website_clicks||0,data.unique_visitors?.website_clicks||0]
      ];
      analyticsNode.innerHTML=items.map(item=>'<article class="owner-stat-card"><span>'+item[0]+'</span><strong>'+Number(item[1]).toLocaleString()+'</strong><small>'+Number(item[2]).toLocaleString()+' unique visitors · 30 days</small></article>').join("");
      const byDay=new Map();
      for(const row of data.series||[]){
        const entry=byDay.get(row.metric_date)||{views:0,impressions:0,clicks:0};
        if(row.event_type==="listing_view")entry.views+=Number(row.event_count||0);
        if(row.event_type==="listing_impression")entry.impressions+=Number(row.event_count||0);
        if(row.event_type==="website_click")entry.clicks+=Number(row.event_count||0);
        byDay.set(row.metric_date,entry);
      }
      const dates=Array.from(byDay.keys()).sort();
      if(chartWrap)chartWrap.hidden=!dates.length;
      if(chartNode){
        const max=Math.max(1,...dates.map(day=>byDay.get(day).views+byDay.get(day).impressions+byDay.get(day).clicks));
        chartNode.innerHTML=dates.map(day=>{
          const row=byDay.get(day),total=row.views+row.impressions+row.clicks;
          const height=Math.max(4,Math.round(total/max*100));
          return '<div class="owner-chart-column" title="'+escapeHtml(day)+': '+total+' events"><span class="owner-chart-value">'+total+'</span><div class="owner-chart-bar" style="height:'+height+'%"></div><small>'+escapeHtml(day.slice(5))+'</small></div>';
        }).join("");
      }
    }catch(error){analyticsNode.innerHTML='<div class="owner-empty owner-error">'+escapeHtml(error.message)+'</div>';if(chartWrap)chartWrap.hidden=true;}
  }
  async function loadSites(){
    const data=await ownerApi("/owner/sites");
    ownerSites=Array.isArray(data.sites)?data.sites:[];
    renderSiteOptions();renderSites();
    if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
    fillSeoFields();
    fillListingEditor();
    await Promise.all([loadAnalytics(),loadListingEditHistory()]);
    updatePromotionPreview();
    return ownerSites;
  }
  async function handlePaypalReturn(){
    const params=new URLSearchParams(location.search);
    if(params.get("paypal")==="cancel"){
      setStatus(payStatus,"PayPal checkout was cancelled. No promotion was activated.","warning");
      history.replaceState(null,"",location.pathname);
      return;
    }
    if(params.get("paypal")!=="return")return;
    const orderId=params.get("token")||params.get("order_id");
    if(!orderId){setStatus(payStatus,"PayPal returned without an order reference. Contact support before trying again.","error");return;}
    setStatus(payStatus,"Confirming your payment directly with PayPal…");
    try{
      const result=await ownerApi("/owner/promotions/capture",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({order_id:orderId})});
      setStatus(payStatus,"Payment confirmed. Your promotion is active for "+result.promotion.duration_days+" days.","success");
      history.replaceState(null,"",location.pathname);
      await loadSites();
    }catch(error){setStatus(payStatus,error.message,"error");}
  }
  const renderUser=async user=>{
    if(!user){
      activeToken=null;ownerSites=[];selectedSiteId="";
      dashboard.hidden=true;signInButton.hidden=false;signInButton.disabled=false;signOutButton.hidden=true;
      accountNode.textContent="";messageNode.textContent="Sign in with the verified Google account you want to use for your listing.";
      return;
    }
    signInButton.hidden=true;signOutButton.hidden=false;accountNode.textContent="Signed in as "+(user.email||"verified Google account");
    claimEmail.value=user.email||"";
    messageNode.textContent="Verifying your account with Nexauren Discover…";
    try{
      activeToken=await user.getIdToken(true);
      dashboard.hidden=false;
      await loadSites();
      messageNode.textContent="Your owner workspace is ready. Claiming a listing is optional.";
      await handlePaypalReturn();
    }catch(error){messageNode.textContent=error.message||"The owner workspace could not be loaded.";}
  };
  try{
    const config=await api("/client-config");
    if(!config.apiKey||!config.authDomain||!config.projectId||!config.appId)throw new Error("Firebase client configuration is incomplete.");
    const [appSdk,loadedAuthSdk]=await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js")
    ]);
    authSdk=loadedAuthSdk;
    const appName="nexauren-discover-owner";
    const firebaseApp=appSdk.getApps().find(item=>item.name===appName)||appSdk.initializeApp({apiKey:config.apiKey,authDomain:config.authDomain,projectId:config.projectId,appId:config.appId},appName);
    auth=authSdk.getAuth(firebaseApp);
    await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
    const provider=new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account"});
    authSdk.onAuthStateChanged(auth,user=>{void renderUser(user);});
    signInButton.disabled=false;
    signInButton.addEventListener("click",async()=>{
      signInButton.disabled=true;messageNode.textContent="Opening secure Google sign-in…";
      try{
        const credential=await authSdk.signInWithPopup(auth,provider);
        if(!credential?.user)throw new Error("Google did not return an authenticated account.");
        await renderUser(credential.user);
      }catch(error){messageNode.textContent=adminAuthError(error);signInButton.disabled=false;}
    });
    signOutButton.addEventListener("click",async()=>{
      signOutButton.disabled=true;
      try{await authSdk.signOut(auth);}catch(error){messageNode.textContent=error.message;}
      finally{signOutButton.disabled=false;}
    });
    claimForm?.addEventListener("submit",async event=>{
      event.preventDefault();if(!claimForm.reportValidity()||!activeToken)return;
      const submit=claimForm.querySelector('button[type="submit"]');
      const data=new FormData(claimForm);
      submit.disabled=true;submit.textContent="Creating verification tag…";
      setStatus(claimStatus,"");
      try{
        const result=await ownerApi("/owner/claims",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({website_url:data.get("website_url"),email:data.get("email")})});
        if(result.already_claimed){setStatus(claimStatus,result.message,"success");await loadSites();return;}
        claimResult.hidden=false;claimTag.textContent=result.verification_tag;
        claimResult.dataset.claimId=result.claim_id;
        setStatus(claimStatus,result.instructions,"success");
      }catch(error){setStatus(claimStatus,error.message,"error");}
      finally{submit.disabled=false;submit.textContent="Generate verification tag";}
    });
    verifyButton?.addEventListener("click",async()=>{
      const claimId=claimResult?.dataset.claimId;
      if(!claimId||!activeToken)return;
      verifyButton.disabled=true;verifyButton.textContent="Checking domain…";
      try{
        const result=await ownerApi("/owner/claims/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({claim_id:claimId})});
        setStatus(claimStatus,result.message,"success");
        claimForm.reset();claimResult.hidden=true;
        await loadSites();
      }catch(error){setStatus(claimStatus,error.message,"error");}
      finally{verifyButton.disabled=false;verifyButton.textContent="Verify domain";}
    });
    copyButton?.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText(claimTag.textContent);setStatus(claimStatus,"Verification tag copied.","success");}
      catch{setStatus(claimStatus,"Copy is unavailable in this browser. Select and copy the tag manually.","error");}
    });
    siteSelect?.addEventListener("change",async()=>{
      selectedSiteId=siteSelect.value;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    promotionSelect?.addEventListener("change",()=>{
      selectedSiteId=promotionSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      void loadAnalytics();void loadListingEditHistory();updatePromotionPreview();
    });
    seoSiteSelect?.addEventListener("change",async()=>{
      selectedSiteId=seoSiteSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(editSiteSelect)editSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    editSiteSelect?.addEventListener("change",async()=>{
      selectedSiteId=editSiteSelect.value;
      if(siteSelect)siteSelect.value=selectedSiteId;
      if(promotionSelect)promotionSelect.value=selectedSiteId;
      if(seoSiteSelect)seoSiteSelect.value=selectedSiteId;
      if(ga4Input)ga4Input.value=selectedSite()?.ga4_measurement_id||"";
      fillSeoFields();fillListingEditor();
      await Promise.all([loadAnalytics(),loadListingEditHistory()]);updatePromotionPreview();
    });
    ga4Form?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(ga4Status,"Select a claimed listing first.","error");return;}
      const submit=ga4Form.querySelector('button[type="submit"]');
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,ga4_measurement_id:ga4Input.value})});
        setStatus(ga4Status,result.message,"success");
        await loadSites();
      }catch(error){setStatus(ga4Status,error.message,"error");}
      finally{submit.disabled=false;}
    });
    editForm?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(editStatus,"Choose a claimed listing first.","error");return;}
      if(!editForm.reportValidity())return;
      const submit=editForm.querySelector('button[type="submit"]');
      const data=new FormData(editForm);
      const split=(value,mode="comma")=>String(value||"").split(mode==="lines"?/\r?\n/:/[\n,]/).map(item=>item.trim()).filter(Boolean);
      const changes={
        website_name:data.get("website_name"),
        category_slug:data.get("category_slug"),
        tagline:data.get("tagline"),
        pricing_model:data.get("pricing_model"),
        short_description:data.get("short_description"),
        long_description:data.get("long_description"),
        tags:split(data.get("tags")),
        platforms:split(data.get("platforms")),
        features:split(data.get("features"),"lines"),
        github_url:data.get("github_url"),
        documentation_url:data.get("documentation_url"),
        social_url:data.get("social_url")
      };
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/listing-edits",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,changes})});
        setStatus(editStatus,result.message||"Changes submitted for editorial review.","success");
        await loadListingEditHistory();
      }catch(error){setStatus(editStatus,error.message,"error");}
      finally{submit.disabled=false;}
    });
    seoForm?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!selectedSiteId){setStatus(seoStatus,"Choose a claimed listing first.","error");return;}
      if(!seoForm.reportValidity())return;
      const submit=seoForm.querySelector('button[type="submit"]');
      const data=new FormData(seoForm);
      submit.disabled=true;
      try{
        const result=await ownerApi("/owner/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({
          site_id:selectedSiteId,
          seo_title:data.get("seo_title"),
          seo_description:data.get("seo_description"),
          og_title:data.get("og_title"),
          og_description:data.get("og_description")
        })});
        setStatus(seoStatus,result.message||"SEO settings saved.","success");
        await loadSites();
      }catch(error){setStatus(seoStatus,error.message,"error");}
      finally{submit.disabled=false;}
    });
    budgetSlider?.addEventListener("input",updatePromotionPreview);
    payButton?.addEventListener("click",async()=>{
      if(!selectedSiteId){setStatus(payStatus,"Choose a claimed listing to promote.","error");return;}
      payButton.disabled=true;payButton.textContent="Creating secure PayPal order…";
      try{
        const result=await ownerApi("/owner/promotions/create-order",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,amount_usd:Number(budgetSlider.value)})});
        if(!result.approve_url)throw new Error("PayPal did not provide an approval link.");
        window.location.assign(result.approve_url);
      }catch(error){setStatus(payStatus,error.message,"error");}
      finally{payButton.disabled=false;payButton.textContent="Continue to PayPal";}
    });
  }catch(error){messageNode.textContent=error.message||"Google sign-in is currently unavailable.";signInButton.disabled=true;}
}
function initDirectoryAnalytics(){
  const send=(siteId,eventType)=>{
    if(!siteId)return;
    fetch(API+"/analytics/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:siteId,event_type:eventType}),keepalive:true}).catch(()=>{});
  };
  const cards=[...document.querySelectorAll(".site-card[data-site-id]")];
  if(cards.length&&"IntersectionObserver" in window){
    const seen=new Set();
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting||entry.intersectionRatio<0.5)continue;
        const id=entry.target.dataset.siteId;
        if(id&&!seen.has(id)){seen.add(id);send(id,"listing_impression");}
        observer.unobserve(entry.target);
      }
    },{threshold:[0.5]});
    cards.forEach(card=>observer.observe(card));
  }
  document.querySelectorAll("[data-analytics-outbound][data-site-id]").forEach(link=>{
    link.addEventListener("click",()=>send(link.dataset.siteId,"website_click"),{capture:true});
  });
}
function initGA4Consent(){
  const panel=document.querySelector("#ga4-consent");
  if(!panel)return;
  const id=panel.dataset.ga4Id||"";
  if(!/^G-[A-Z0-9]{6,20}$/.test(id))return;
  const key="nexauren.ga4-consent."+id;
  const load=()=>{
    if(window.__nexaurenGa4Loaded===id)return;
    window.__nexaurenGa4Loaded=id;
    window.dataLayer=window.dataLayer||[];
    window.gtag=function(){window.dataLayer.push(arguments);};
    window.gtag("js",new Date());
    window.gtag("config",id,{anonymize_ip:true,send_page_view:true});
    const script=document.createElement("script");
    script.async=true;script.src="https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(id);
    document.head.appendChild(script);
  };
  let choice="";
  try{choice=localStorage.getItem(key)||"";}catch{}
  if(choice==="accepted"){load();return;}
  if(choice==="declined")return;
  panel.hidden=false;
  document.querySelector("#ga4-accept")?.addEventListener("click",()=>{
    try{localStorage.setItem(key,"accepted");}catch{}
    panel.hidden=true;load();
  });
  document.querySelector("#ga4-decline")?.addEventListener("click",()=>{
    try{localStorage.setItem(key,"declined");}catch{}
    panel.hidden=true;
  });
}

function init(){
  const year=document.querySelector("#year");if(year)year.textContent=String(new Date().getFullYear());
  setActiveNav();initSubmission();initSearch();initAdmin();initOwnerReview();initOwnerPortal();initDirectoryAnalytics();initGA4Consent();
}
init();
