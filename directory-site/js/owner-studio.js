const API="/api/v2/directory";
const escapeValue=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
async function api(path,options={}){
  const response=await fetch(API+path,{...options,headers:{"accept":"application/json",...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(data.message||data.error||"The request could not be completed.");error.status=response.status;throw error;}
  return data;
}
const node=id=>document.getElementById(id);
function initOwnerStudio(){
  const signIn=node("owner-google-signin");
  if(!signIn)return;
  const signOut=node("owner-signout"),messageNode=node("owner-message"),accountNode=node("owner-account");
  const dashboard=node("owner-dashboard"),claimForm=node("owner-claim-form"),claimEmail=node("owner-claim-email");
  const claimResult=node("owner-claim-result"),claimTag=node("owner-verification-tag"),claimStatus=node("owner-claim-status");
  const verifyButton=node("owner-verify-domain"),copyButton=node("owner-copy-tag");
  const sitesNode=node("owner-listings"),analyticsNode=node("owner-analytics"),chartWrap=node("owner-chart-wrap"),chartNode=node("owner-analytics-chart");
  const ga4Form=node("owner-ga4-form"),ga4Input=node("owner-ga4-id"),ga4Status=node("owner-ga4-status");
  const seoForm=node("owner-seo-form"),seoStatus=node("owner-seo-status");
  const editForm=node("owner-listing-edit-form"),editStatus=node("owner-edit-status"),editHistory=node("owner-edit-history");
  const promotionHistory=node("owner-promotion-history"),payStatus=node("owner-paypal-status"),payButton=node("owner-paypal-start");
  const budget=node("owner-budget");
  const selectors=["owner-site-select","owner-promotion-site","owner-seo-site","owner-edit-site"].map(node);
  const fields={
    website_name:node("owner-edit-name"),category_slug:node("owner-edit-category"),
    tagline:node("owner-edit-tagline"),pricing_model:node("owner-edit-pricing"),
    short_description:node("owner-edit-short"),long_description:node("owner-edit-long"),
    tags:node("owner-edit-tags"),platforms:node("owner-edit-platforms"),features:node("owner-edit-features"),
    github_url:node("owner-edit-github"),documentation_url:node("owner-edit-docs"),social_url:node("owner-edit-social")
  };
  let auth=null,authSdk=null,token="",ownerSites=[],selectedSiteId="";
  const status=(target,value,kind="")=>{
    if(!target)return;
    target.textContent=value;
    target.className="owner-inline-status"+(kind?" is-"+kind:"");
  };
  async function ownerApi(path,options={}){
    return api("/owner"+path,{...options,headers:{"authorization":"Bearer "+token,...(options.headers||{})}});
  }
  function selectedSite(){return ownerSites.find(site=>site.id===selectedSiteId)||null;}
  function selectAll(id){
    selectedSiteId=id||"";
    for(const select of selectors)if(select)select.value=selectedSiteId;
    renderEditors();
    updateBudget();
  }
  function fillJsonList(value){
    try{const list=JSON.parse(value||"[]");return Array.isArray(list)?list.join(", "):"";}catch{return "";}
  }
  function renderEditors(){
    const site=selectedSite();
    if(ga4Input)ga4Input.value=site?.ga4_measurement_id||"";
    const seoValues={
      "owner-seo-title":site?.seo_title||"",
      "owner-seo-description":site?.seo_description||"",
      "owner-og-title":site?.og_title||"",
      "owner-og-description":site?.og_description||""
    };
    for(const [id,value] of Object.entries(seoValues)){const target=node(id);if(target)target.value=value;}
    if(seoStatus)status(seoStatus,site?"Editing metadata for "+site.website_name+".":"Choose a claimed listing to manage its metadata.");
    for(const [field,target] of Object.entries(fields)){
      if(!target)continue;
      target.disabled=!site;
      const value=!site?"":field==="tags"?fillJsonList(site.tags_json):field==="platforms"?fillJsonList(site.platforms_json):field==="features"?fillJsonList(site.features_json):site[field];
      target.value=value??"";
    }
    if(editStatus)status(editStatus,site?"Changes to "+site.website_name+" require editorial approval.":"Choose a claimed listing to suggest changes.");
  }
  function renderSiteOptions(){
    const options='<option value="">Select a claimed listing</option>'+ownerSites.map(site=>'<option value="'+escapeValue(site.id)+'">'+escapeValue(site.website_name)+'</option>').join("");
    for(const select of selectors)if(select)select.innerHTML=options;
    if(!ownerSites.some(site=>site.id===selectedSiteId))selectedSiteId=ownerSites[0]?.id||"";
    for(const select of selectors)if(select)select.value=selectedSiteId;
    renderEditors();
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
      const logo=site.favicon_url?'<img src="'+escapeValue(site.favicon_url)+'" alt="" loading="lazy">':'<span>'+escapeValue(String(site.website_name||"N").slice(0,1))+'</span>';
      return '<article class="owner-listing-card"><div class="owner-listing-logo">'+logo+'</div><div class="owner-listing-copy"><strong>'+escapeValue(site.website_name)+'</strong><span>'+escapeValue(site.website_url)+'</span><small>'+escapeValue(site.category_slug)+'</small></div><div class="owner-listing-meta">'+badgeHtml+'<a href="/website/'+encodeURIComponent(site.slug)+'" target="_blank" rel="noopener noreferrer">Public page ↗</a></div></article>';
    }).join("");
  }
  function updateBudget(){
    const amount=Math.min(60,Math.max(1,Math.round(Number(budget?.value||5))));
    if(budget){
      const progress=(amount-1)/59*100;
      budget.style.setProperty("--budget-progress",progress.toFixed(2)+"%");
      budget.setAttribute("aria-valuetext",amount+" US dollars, "+amount+" days");
    }
    const set=(id,value)=>{const target=node(id);if(target)target.textContent=value;};
    set("owner-budget-value","$"+amount);
    set("owner-promotion-days",amount+" "+(amount===1?"day":"days"));
    set("owner-promotion-badge",amount>=20?"Diamond":amount>=10?"Gold":amount>=5?"Blue":"No badge");
    set("owner-promotion-placement",amount>=5?"Homepage + category":"Category rotation");
    const count=amount>=40?5:amount>=30?4:amount>=20?3:amount>=10?2:amount>=5?1:0;
    set("owner-promotion-articles",count?"Up to "+count+" "+(count===1?"article":"articles"):"Not included");
    if(payButton)payButton.disabled=!selectedSiteId;
  }
  async function loadAnalytics(){
    const site=selectedSite();
    if(!analyticsNode)return;
    if(!site){analyticsNode.innerHTML='<div class="owner-empty">Claim a listing to view its statistics.</div>';if(chartWrap)chartWrap.hidden=true;return;}
    analyticsNode.innerHTML='<div class="owner-empty">Loading verified statistics…</div>';
    try{
      const data=await ownerApi("/analytics?site_id="+encodeURIComponent(site.id));
      const metrics=[
        ["Listing views",data.totals?.listing_views||0,data.unique_visitors?.listing_views||0],
        ["Card impressions",data.totals?.card_impressions||0,data.unique_visitors?.card_impressions||0],
        ["Website clicks",data.totals?.website_clicks||0,data.unique_visitors?.website_clicks||0]
      ];
      analyticsNode.innerHTML=metrics.map(item=>'<article class="owner-stat-card"><span>'+item[0]+'</span><strong>'+Number(item[1]).toLocaleString()+'</strong><small>'+Number(item[2]).toLocaleString()+' unique visitors · 30 days</small></article>').join("");
      const days=new Map();
      for(const row of data.series||[]){
        const entry=days.get(row.metric_date)||{views:0,impressions:0,clicks:0};
        if(row.event_type==="listing_view")entry.views+=Number(row.event_count||0);
        if(row.event_type==="listing_impression")entry.impressions+=Number(row.event_count||0);
        if(row.event_type==="website_click")entry.clicks+=Number(row.event_count||0);
        days.set(row.metric_date,entry);
      }
      const dates=[...days.keys()].sort();
      if(chartWrap)chartWrap.hidden=!dates.length;
      if(chartNode){
        const max=Math.max(1,...dates.map(day=>Object.values(days.get(day)).reduce((a,b)=>a+b,0)));
        chartNode.innerHTML=dates.map(day=>{
          const count=Object.values(days.get(day)).reduce((a,b)=>a+b,0),height=Math.max(4,Math.round(count/max*100));
          return '<div class="owner-chart-column" title="'+escapeValue(day)+': '+count+' events"><span class="owner-chart-value">'+count+'</span><div class="owner-chart-bar" style="height:'+height+'%"></div><small>'+escapeValue(day.slice(5))+'</small></div>';
        }).join("");
      }
    }catch(error){analyticsNode.innerHTML='<div class="owner-empty owner-error">'+escapeValue(error.message)+'</div>';if(chartWrap)chartWrap.hidden=true;}
  }
  async function loadEditHistory(){
    const site=selectedSite();
    if(!editHistory)return;
    if(!site){editHistory.innerHTML='<div class="owner-empty">Select a listing to see previous edit requests.</div>';return;}
    editHistory.innerHTML='<div class="owner-empty">Loading edit history…</div>';
    try{
      const result=await ownerApi("/listing-edits?site_id="+encodeURIComponent(site.id));
      const labels={pending:"Pending review",approved:"Approved",rejected:"Rejected"};
      editHistory.innerHTML=(result.edits||[]).length?result.edits.map(item=>'<article class="owner-edit-history-item"><strong>'+escapeValue(labels[item.status]||item.status)+'</strong><small>Submitted '+escapeValue(item.submitted_at||"—")+'</small>'+(item.review_note?'<p>'+escapeValue(item.review_note)+'</p>':"")+'</article>').join(""):'<div class="owner-empty">No listing edits submitted yet.</div>';
    }catch(error){editHistory.innerHTML='<div class="owner-empty owner-error">'+escapeValue(error.message)+'</div>';}
  }
  async function loadPromotionHistory(){
    const site=selectedSite();
    if(!promotionHistory)return;
    if(!site){promotionHistory.innerHTML='<div class="owner-empty">Choose a listing to view its campaigns.</div>';return;}
    promotionHistory.innerHTML='<div class="owner-empty">Loading promotion history…</div>';
    try{
      const result=await ownerApi("/promotions?site_id="+encodeURIComponent(site.id));
      const badges={blue:"Blue",gold:"Gold",diamond:"Diamond"};
      const slotLabels={available:"Awaiting editorial work",draft:"Draft in progress",pending_review:"Editorial review",published:"Published",rejected:"Needs replacement",cancelled:"Cancelled"};
      const promos=result.promotions||[];
      promotionHistory.innerHTML=promos.length?promos.map(promo=>{
        const end=new Date(promo.ends_at),active=promo.status==="active"&&Number.isFinite(end.getTime())&&end.getTime()>Date.now();
        const slots=promo.article_slots||[];
        const html=slots.length?'<div class="owner-promotion-slots">'+slots.map(slot=>'<div class="owner-promotion-slot"><span>Article '+Number(slot.slot_number)+'</span><strong>'+escapeValue(slotLabels[slot.status]||slot.status)+'</strong>'+(slot.article_slug?'<a href="/news/'+encodeURIComponent(slot.article_slug)+'">Open article ↗</a>':"")+'</div>').join("")+'</div>':"";
        return '<article class="owner-promotion-card"><div class="owner-promotion-card-head"><div><strong>$'+(Number(promo.amount_cents||0)/100).toFixed(2)+' · '+escapeValue(badges[promo.badge]||"No badge")+'</strong><small>'+Number(promo.duration_days||0)+' days · '+(active?"Active":promo.status==="cancelled"?"Cancelled":"Ended")+'</small></div><small>Ends '+escapeValue(Number.isNaN(end.getTime())?"—":end.toLocaleDateString())+'</small></div><p>'+Number(promo.articles_used||0)+' of '+Number(promo.included_articles||0)+' editorial articles published</p>'+html+'</article>';
      }).join(""):'<div class="owner-empty">No promotion campaigns for this listing yet.</div>';
    }catch(error){promotionHistory.innerHTML='<div class="owner-empty owner-error">'+escapeValue(error.message)+'</div>';}
  }
  async function loadSites(){
    const result=await ownerApi("/sites");
    ownerSites=Array.isArray(result.sites)?result.sites:[];
    renderSiteOptions();renderSites();
    await Promise.all([loadAnalytics(),loadEditHistory(),loadPromotionHistory()]);
    updateBudget();
  }
  async function handlePaypalReturn(){
    const query=new URLSearchParams(location.search);
    if(query.get("paypal")==="cancel"){status(payStatus,"PayPal checkout was cancelled. No promotion was activated.","warning");history.replaceState(null,"",location.pathname);return;}
    if(query.get("paypal")!=="return")return;
    const orderId=query.get("token")||query.get("order_id");
    if(!orderId){status(payStatus,"PayPal returned without an order reference. Contact support before trying again.","error");return;}
    status(payStatus,"Confirming payment directly with PayPal…");
    try{
      const result=await ownerApi("/promotions/capture",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({order_id:orderId})});
      status(payStatus,"Payment confirmed. Your promotion is active for "+result.promotion.duration_days+" days.","success");
      history.replaceState(null,"",location.pathname);await loadSites();
    }catch(error){status(payStatus,error.message,"error");}
  }
  async function renderUser(user){
    if(!user){
      token="";ownerSites=[];selectedSiteId="";
      if(dashboard)dashboard.hidden=true;
      signIn.hidden=false;signIn.disabled=false;if(signOut)signOut.hidden=true;
      if(accountNode)accountNode.textContent="";
      if(messageNode)messageNode.textContent="Sign in with the verified Google account you want to use for your listing.";
      return;
    }
    signIn.hidden=true;if(signOut)signOut.hidden=false;
    if(accountNode)accountNode.textContent="Signed in as "+(user.email||"verified Google account");
    if(claimEmail)claimEmail.value=user.email||"";
    if(messageNode)messageNode.textContent="Verifying your account with Nexauren Discover…";
    try{
      token=await user.getIdToken(true);
      if(dashboard)dashboard.hidden=false;
      await loadSites();
      if(messageNode)messageNode.textContent="Your owner workspace is ready. Claiming a listing is optional.";
      await handlePaypalReturn();
    }catch(error){if(messageNode)messageNode.textContent=error.message||"The owner workspace could not be loaded.";}
  }
  (async()=>{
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
      const provider=new authSdk.GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});
      authSdk.onAuthStateChanged(auth,user=>{void renderUser(user);});
      signIn.disabled=false;
      signIn.addEventListener("click",async()=>{
        signIn.disabled=true;
        if(messageNode)messageNode.textContent="Opening secure Google sign-in…";
        try{
          const result=await authSdk.signInWithPopup(auth,provider);
          if(!result?.user)throw new Error("Google did not return an authenticated account.");
          await renderUser(result.user);
        }catch(error){if(messageNode)messageNode.textContent=error.message;signIn.disabled=false;}
      });
      signOut?.addEventListener("click",async()=>{
        signOut.disabled=true;
        try{await authSdk.signOut(auth);}catch(error){if(messageNode)messageNode.textContent=error.message;}
        finally{signOut.disabled=false;}
      });
    }catch(error){if(messageNode)messageNode.textContent=error.message||"Google sign-in is currently unavailable.";signIn.disabled=true;}
  })();
  claimForm?.addEventListener("submit",async event=>{
    event.preventDefault();if(!claimForm.reportValidity()||!token)return;
    const submit=claimForm.querySelector('button[type="submit"]'),form=new FormData(claimForm);
    submit.disabled=true;submit.textContent="Creating verification tag…";status(claimStatus,"");
    try{
      const result=await ownerApi("/claims",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({website_url:form.get("website_url"),email:form.get("email")})});
      if(result.already_claimed){status(claimStatus,result.message,"success");await loadSites();return;}
      claimResult.hidden=false;claimTag.textContent=result.verification_tag;claimResult.dataset.claimId=result.claim_id;
      status(claimStatus,result.instructions,"success");
    }catch(error){status(claimStatus,error.message,"error");}
    finally{submit.disabled=false;submit.textContent="Generate verification tag";}
  });
  verifyButton?.addEventListener("click",async()=>{
    const claimId=claimResult?.dataset.claimId;if(!claimId||!token)return;
    verifyButton.disabled=true;verifyButton.textContent="Checking domain…";
    try{
      const result=await ownerApi("/claims/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({claim_id:claimId})});
      status(claimStatus,result.message,"success");claimForm.reset();claimResult.hidden=true;await loadSites();
    }catch(error){status(claimStatus,error.message,"error");}
    finally{verifyButton.disabled=false;verifyButton.textContent="Verify domain";}
  });
  copyButton?.addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText(claimTag.textContent);status(claimStatus,"Verification tag copied.","success");}
    catch{status(claimStatus,"Copy is unavailable. Select and copy the tag manually.","error");}
  });
  for(const select of selectors)select?.addEventListener("change",async()=>{
    selectedSiteId=select.value;
    for(const other of selectors)if(other)other.value=selectedSiteId;
    renderEditors();updateBudget();
    await Promise.all([loadAnalytics(),loadEditHistory(),loadPromotionHistory()]);
  });
  ga4Form?.addEventListener("submit",async event=>{
    event.preventDefault();if(!selectedSiteId){status(ga4Status,"Select a claimed listing first.","error");return;}
    const submit=ga4Form.querySelector('button[type="submit"]');submit.disabled=true;
    try{
      const result=await ownerApi("/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,ga4_measurement_id:ga4Input.value})});
      status(ga4Status,result.message,"success");await loadSites();
    }catch(error){status(ga4Status,error.message,"error");}
    finally{submit.disabled=false;}
  });
  seoForm?.addEventListener("submit",async event=>{
    event.preventDefault();if(!selectedSiteId){status(seoStatus,"Choose a claimed listing first.","error");return;}
    if(!seoForm.reportValidity())return;
    const form=new FormData(seoForm),submit=seoForm.querySelector('button[type="submit"]');submit.disabled=true;
    try{
      const result=await ownerApi("/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({
        site_id:selectedSiteId,seo_title:form.get("seo_title"),seo_description:form.get("seo_description"),
        og_title:form.get("og_title"),og_description:form.get("og_description")
      })});
      status(seoStatus,result.message||"SEO settings saved.","success");await loadSites();
    }catch(error){status(seoStatus,error.message,"error");}
    finally{submit.disabled=false;}
  });
  editForm?.addEventListener("submit",async event=>{
    event.preventDefault();if(!selectedSiteId){status(editStatus,"Choose a claimed listing first.","error");return;}
    if(!editForm.reportValidity())return;
    const data=new FormData(editForm),submit=editForm.querySelector('button[type="submit"]');
    const split=value=>String(value||"").split(/[,\n]/).map(item=>item.trim()).filter(Boolean);
    const changes={
      website_name:data.get("website_name"),category_slug:data.get("category_slug"),tagline:data.get("tagline"),
      pricing_model:data.get("pricing_model"),short_description:data.get("short_description"),long_description:data.get("long_description"),
      tags:split(data.get("tags")),platforms:split(data.get("platforms")),
      features:String(data.get("features")||"").split(/\r?\n/).map(item=>item.trim()).filter(Boolean),
      github_url:data.get("github_url"),documentation_url:data.get("documentation_url"),social_url:data.get("social_url")
    };
    submit.disabled=true;
    try{
      const result=await ownerApi("/listing-edits",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,changes})});
      status(editStatus,result.message||"Changes submitted for editorial review.","success");await loadEditHistory();
    }catch(error){status(editStatus,error.message,"error");}
    finally{submit.disabled=false;}
  });
  budget?.addEventListener("input",updateBudget);
  payButton?.addEventListener("click",async()=>{
    if(!selectedSiteId){status(payStatus,"Choose a claimed listing to promote.","error");return;}
    payButton.disabled=true;payButton.textContent="Creating secure PayPal order…";
    try{
      const result=await ownerApi("/promotions/create-order",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({site_id:selectedSiteId,amount_usd:Number(budget.value)})});
      if(!result.approve_url)throw new Error("PayPal did not provide an approval link.");
      window.location.assign(result.approve_url);
    }catch(error){status(payStatus,error.message,"error");}
    finally{payButton.disabled=false;payButton.textContent="Continue to secure PayPal checkout ↗";}
  });
}
document.addEventListener("DOMContentLoaded",initOwnerStudio);
