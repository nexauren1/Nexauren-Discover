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
  return '<article class="site-card">'+image+'<div class="site-card-content"><div class="site-card-top"><div class="site-icon">'+icon+'<span>'+escapeHtml(name.slice(0,1).toUpperCase())+'</span></div><span class="category-pill">'+escapeHtml(getCategoryName(site.category_slug))+'</span></div><h3><a href="/website/'+encodeURIComponent(site.slug)+'">'+name+'</a></h3>'+(site.tagline?'<p class="site-tagline">'+escapeHtml(site.tagline)+'</p>':"")+'<p class="site-host">'+host+'</p><p class="site-description">'+escapeHtml(site.short_description||site.description)+'</p><div class="site-card-tags">'+tags+'</div><div class="site-card-bottom"><span class="pricing-pill">'+escapeHtml(PRICING[site.pricing_model]||PRICING.unknown)+'</span><a class="text-link" href="/website/'+encodeURIComponent(site.slug)+'">View product ↗</a></div></div></article>';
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
      company_website:data.get("company_website")
    };
    submit.disabled=true;submit.textContent="Submitting…";status.className="form-message";
    try{
      const result=await api("/submissions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
      status.className="form-message is-visible is-success";
      status.innerHTML='<div class="submission-confirmation"><strong>Submission received</strong><p>Your website is now in our private editorial queue. We will prepare an English draft and email it to the owner contact for approval.</p><p>Nothing is published until the owner approves the draft. No account is required. After approval, the owner receives a public share link and a separate private edit link.</p></div>';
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
  const cover=image?'<div class="admin-preview-cover">'+image+'<div class="admin-preview-cover-fallback" hidden>No valid product image</div></div>':'<div class="admin-preview-cover admin-preview-cover-empty">'+favicon+'<span>No valid product screenshot detected</span></div>';
  const tagHtml=tags.length?'<div class="admin-listing-tags">'+tags.slice(0,5).map(tag=>'<span>'+escapeHtml(tag)+'</span>').join("")+'</div>':'';
  const featureHtml=features.length?'<ul>'+features.slice(0,5).map(feature=>'<li>'+escapeHtml(feature)+'</li>').join("")+'</ul>':'';
  const statusLabel=item.owner_approval_status==="awaiting_owner"?"Awaiting owner approval":({pending:"Needs editorial review",published:"Published",rejected:"Declined"}[item.status]||item.status);
  const imageReady=Boolean(item.image_url&&item.favicon_url&&item.detected_language==="en");
  const actions=item.status==="pending"&&item.owner_approval_status==="awaiting_owner"
    ?'<div class="admin-listing-actions"><button type="button" class="button button-quiet" data-action="invite" '+(imageReady?'':'disabled')+'>Resend private preview</button><span class="admin-status">Waiting for owner</span></div>'
    :item.status==="pending"
      ?'<div class="admin-listing-actions"><button type="button" class="button button-primary" data-action="invite" '+(imageReady?'':'disabled')+'>Send private owner preview</button><button type="button" class="button button-quiet" data-action="reject">Decline</button>'+(imageReady?'':'<p class="admin-blocker">A valid product image, favicon and English listing copy are required before an invitation can be sent.</p>')+'</div>'
      :'';
  return '<article class="admin-listing" data-id="'+escapeHtml(item.id)+'"><div class="admin-listing-visual">'+cover+'</div><div class="admin-listing-body"><div class="admin-listing-heading"><div class="admin-listing-logo">'+favicon+'</div><div class="admin-listing-title"><h4>'+name+'</h4><a href="'+escapeHtml(item.website_url)+'" target="_blank" rel="noopener noreferrer">'+host+' ↗</a></div><span class="admin-status">'+statusLabel+'</span></div>'+
    (item.tagline?'<p class="admin-listing-tagline">'+escapeHtml(item.tagline)+'</p>':'')+
    '<p class="admin-listing-description">'+escapeHtml(item.short_description||item.description||"No short description detected.")+'</p>'+
    '<div class="admin-listing-meta"><span>'+escapeHtml(getCategoryName(item.category_slug))+'</span><span>'+escapeHtml(PRICING[item.pricing_model]||PRICING.unknown)+'</span><span>'+escapeHtml(item.contact_email)+'</span><span>Language: '+escapeHtml(item.detected_language||"unknown")+'</span></div>'+
    '<details class="admin-preview-details"><summary>Open full listing preview</summary><div class="admin-preview-content">'+
    (item.long_description?'<h5>Full description</h5><div class="admin-preview-description">'+adminDescriptionMarkup(item.long_description)+'</div>':'')+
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
    if(messageNode&&messageNode.textContent==="Loading listings…")messageNode.textContent="Dashboard ready.";
  }catch(error){list.innerHTML='<div class="admin-error">'+escapeHtml(adminAuthError(error))+'</div>';throw error;}
  finally{if(refresh)refresh.disabled=false;}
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
