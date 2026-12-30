const API="/api/v2/directory";
const esc=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const el=id=>document.getElementById(id);
async function request(path,options={}){
  const response=await fetch(API+path,{...options,headers:{"accept":"application/json",...(options.headers||{})}});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.message||result.error||"The request could not be completed.");
  return result;
}
function initDiscoverAdminExtensions(){
  if(!el("admin-google-signin"))return;
  const status=id=>el(id);
  let token="";
  const show=(id,value,kind="")=>{
    const target=status(id);if(!target)return;
    target.textContent=value;
    target.className="form-message is-visible"+(kind?" is-"+kind:"");
  };
  async function loadEdits(){
    const list=el("admin-listing-edits");
    if(!list)return;
    list.innerHTML='<div class="admin-empty">Loading owner changes…</div>';
    try{
      const result=await request("/admin/listing-edits?status=pending",{headers:{authorization:"Bearer "+token}});
      const edits=result.edits||[];
      if(!edits.length){list.innerHTML='<div class="admin-empty"><h3>No owner changes pending</h3><p>New change requests will appear here.</p></div>';return;}
      const labels={website_name:"Product name",category_slug:"Category",tagline:"Tagline",pricing_model:"Pricing model",short_description:"Short description",long_description:"Full description",tags:"Tags",platforms:"Platforms",features:"Key features",github_url:"GitHub",documentation_url:"Documentation",social_url:"Social profile"};
      list.innerHTML=edits.map(edit=>{
        let data={};try{data=JSON.parse(edit.changes_json||"{}");}catch{}
        const details=Object.entries(data).map(([key,value])=>'<div class="admin-edit-change"><strong>'+esc(labels[key]||key)+'</strong><p>'+esc(Array.isArray(value)?value.join(", "):value===null?"Remove link":String(value??""))+'</p></div>').join("");
        return '<article class="admin-edit-card" data-edit-id="'+esc(edit.id)+'"><div class="admin-edit-card-head"><div><p class="eyebrow">OWNER CHANGE REQUEST</p><h3>'+esc(edit.website_name)+'</h3><a href="/website/'+encodeURIComponent(edit.slug)+'" target="_blank" rel="noopener noreferrer">'+esc(edit.website_url)+' ↗</a></div><span class="admin-edit-owner">'+esc(edit.owner_email)+'</span></div><div class="admin-edit-changes">'+details+'</div><div class="admin-edit-actions"><button class="button button-primary" type="button" data-edit-decision="approved">Approve</button><button class="button button-quiet" type="button" data-edit-decision="rejected">Reject</button></div></article>';
      }).join("");
      list.querySelectorAll("[data-edit-decision]").forEach(button=>button.addEventListener("click",async()=>{
        const card=button.closest("[data-edit-id]"),id=card?.dataset.editId,decision=button.dataset.editDecision;
        if(!id)return;
        if(decision==="approved"&&!confirm("Publish these changes on the public listing?"))return;
        const note=decision==="rejected"?(prompt("Optional note for the owner:","")||""):"";
        const buttons=[...card.querySelectorAll("button")];buttons.forEach(item=>item.disabled=true);
        try{
          const result=await request("/admin/listing-edits/"+encodeURIComponent(id)+"/review",{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({decision,note})});
          show("admin-edits-message",result.message||"Review saved.","success");await loadEdits();
        }catch(error){show("admin-edits-message",error.message,"error");buttons.forEach(item=>item.disabled=false);}
      }));
    }catch(error){list.innerHTML='<div class="admin-error">'+esc(error.message)+'</div>';}
  }
  async function loadSlots(){
    const select=el("admin-editorial-slot");
    const siteSelect=el("admin-editorial-site");
    const previousSlot=select?.value||"";
    const previousSite=siteSelect?.value||"";
    if(!select&&!siteSelect)return;
    try{
      const result=await request("/admin/article-slots?status=available",{headers:{authorization:"Bearer "+token}});
      const slots=Array.isArray(result.slots)?result.slots:[];
      const listings=Array.isArray(result.listings)?result.listings:[];
      if(select){
        select.innerHTML='<option value="">No promotional slot — editorial article</option>'+slots.map(slot=>'<option value="'+esc(slot.id)+'" data-site-id="'+esc(slot.site_id)+'">Article '+Number(slot.slot_number)+' · '+esc(slot.website_name)+' · $'+(Number(slot.amount_cents||0)/100).toFixed(2)+' · '+esc(String(slot.badge||"").toUpperCase())+'</option>').join("");
        if(slots.some(slot=>slot.id===previousSlot))select.value=previousSlot;
      }
      if(siteSelect){
        siteSelect.innerHTML='<option value="">No related product listing</option>'+listings.map(site=>'<option value="'+esc(site.id)+'">'+esc(site.website_name)+' · '+esc(site.category_slug)+'</option>').join("");
        if(listings.some(site=>site.id===previousSite))siteSelect.value=previousSite;
      }
    }catch(error){
      if(select)select.innerHTML='<option value="">Could not load article slots</option>';
      if(siteSelect)siteSelect.innerHTML='<option value="">Could not load listings</option>';
    }
  }
  async function loadArticles(currentStatus="draft"){
    const list=el("admin-editorial-list");if(!list)return;
    list.innerHTML='<div class="admin-empty">Loading articles…</div>';
    try{
      const result=await request("/admin/articles?status="+encodeURIComponent(currentStatus),{headers:{authorization:"Bearer "+token}});
      const articles=result.articles||[];
      if(!articles.length){list.innerHTML='<div class="admin-empty">No '+esc(currentStatus.replace("_"," "))+' articles.</div>';return;}
      const labels={draft:"Draft",pending_review:"Pending review",published:"Published",rejected:"Rejected",archived:"Archived"};
      list.innerHTML=articles.map(article=>{
        const words=String(article.body_markdown||"").trim().split(/\s+/).filter(Boolean).length;
        const sponsored=Number(article.is_sponsored)===1;
        return '<article class="admin-article-card" data-article-id="'+esc(article.id)+'"><div class="admin-article-card-head"><div><p class="eyebrow">'+esc(labels[article.status]||article.status)+(sponsored?' · <span class="news-sponsored-label">Sponsored</span>':"")+'</p><h3>'+esc(article.title)+'</h3><p>'+esc(article.excerpt)+'</p><small>'+words+' words'+(article.website_name?' · '+esc(article.website_name):"")+'</small></div>'+(article.status==="published"?'<a href="/news/'+encodeURIComponent(article.slug)+'" target="_blank" rel="noopener noreferrer">View ↗</a>':"")+'</div><div class="admin-article-card-actions"><button class="button button-quiet" type="button" data-article-edit>Edit</button>'+(article.status!=="published"?'<button class="button button-primary" type="button" data-article-status="published">Publish</button>':"")+(article.status!=="archived"?'<button class="button button-quiet" type="button" data-article-status="archived">Archive</button>':"")+'</div></article>';
      }).join("");
      list.querySelectorAll("[data-article-edit]").forEach(button=>button.addEventListener("click",()=>{
        const article=articles.find(row=>row.id===button.closest("[data-article-id]")?.dataset.articleId);if(!article)return;
        const fields={"admin-editorial-id":article.id,"admin-editorial-title":article.title,"admin-editorial-excerpt":article.excerpt,"admin-editorial-body":article.body_markdown,"admin-editorial-seo-title":article.seo_title||"","admin-editorial-seo-description":article.seo_description||""};
        for(const [id,value] of Object.entries(fields)){if(el(id))el(id).value=value;}
        if(el("admin-editorial-site"))el("admin-editorial-site").value=article.site_id||"";
        if(el("admin-editorial-slot"))el("admin-editorial-slot").value=article.promotion_slot_id||"";
        el("admin-editorial-form")?.scrollIntoView({behavior:"smooth",block:"start"});
        show("admin-editorial-message","Editing "+article.title+".");
      }));
      list.querySelectorAll("[data-article-status]").forEach(button=>button.addEventListener("click",async()=>{
        const id=button.closest("[data-article-id]")?.dataset.articleId,next=button.dataset.articleStatus;if(!id)return;
        if(next==="published"&&!confirm("Publish this article? At least 150 original words are required."))return;
        button.disabled=true;
        try{
          const result=await request("/admin/articles/"+encodeURIComponent(id),{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({status:next})});
          show("admin-editorial-message",result.message||"Article status updated.","success");
          await Promise.all([loadArticles(currentStatus),loadSlots()]);
        }catch(error){show("admin-editorial-message",error.message,"error");button.disabled=false;}
      }));
    }catch(error){list.innerHTML='<div class="admin-error">'+esc(error.message)+'</div>';}
  }
  function resetArticle(){
    const form=el("admin-editorial-form");if(!form)return;
    form.reset();if(el("admin-editorial-id"))el("admin-editorial-id").value="";
    if(el("admin-editorial-slot"))el("admin-editorial-slot").value="";
    show("admin-editorial-message","New editorial article.");
  }
  const statusSelect=el("admin-editorial-status");
  const refresh=el("admin-editorial-refresh");
  const editRefresh=el("admin-edits-refresh");
  el("admin-editorial-reset")?.addEventListener("click",resetArticle);
  statusSelect?.addEventListener("change",()=>{if(token)void loadArticles(statusSelect.value);});
  refresh?.addEventListener("click",()=>{if(token)void Promise.all([loadArticles(statusSelect?.value||"draft"),loadSlots()]);});
  editRefresh?.addEventListener("click",()=>{if(token)void loadEdits();});
  el("admin-editorial-form")?.addEventListener("submit",async event=>{
    event.preventDefault();
    const form=el("admin-editorial-form");if(!form.reportValidity()||!token)return;
    const data=new FormData(form),id=String(data.get("article_id")||"").trim();
    const payload={title:data.get("title"),excerpt:data.get("excerpt"),body_markdown:data.get("body_markdown"),seo_title:data.get("seo_title"),seo_description:data.get("seo_description"),status:String(event.submitter?.value||"draft")};
    const slot=el("admin-editorial-slot");
    const siteSelect=el("admin-editorial-site");
    if(!id&&slot?.value)payload.promotion_slot_id=slot.value;
    if(!slot?.value&&siteSelect?.value)payload.site_id=siteSelect.value;
    const buttons=[...form.querySelectorAll('button[type="submit"]')];buttons.forEach(button=>button.disabled=true);
    try{
      const endpoint=id?"/admin/articles/"+encodeURIComponent(id):"/admin/articles";
      const result=await request(endpoint,{method:id?"PATCH":"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(payload)});
      show("admin-editorial-message",result.message||"Article saved.","success");resetArticle();
      await Promise.all([loadArticles(statusSelect?.value||"draft"),loadSlots()]);
    }catch(error){show("admin-editorial-message",error.message,"error");}
    finally{buttons.forEach(button=>button.disabled=false);}
  });
  (async()=>{
    try{
      const config=await request("/client-config");
      const [appSdk,authSdk]=await Promise.all([
        import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js")
      ]);
      const appName="nexauren-discover-admin";
      const app=appSdk.getApps().find(item=>item.name===appName)||appSdk.initializeApp({apiKey:config.apiKey,authDomain:config.authDomain,projectId:config.projectId,appId:config.appId},appName);
      const auth=authSdk.getAuth(app);await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
      authSdk.onAuthStateChanged(auth,async user=>{
        if(!user){token="";return;}
        token=await user.getIdToken(true);
        await Promise.all([loadEdits(),loadArticles(statusSelect?.value||"draft"),loadSlots()]);
      });
    }catch(error){
      show("admin-edits-message","Owner review tools could not initialize: "+error.message,"error");
    }
  })();
}
document.addEventListener("DOMContentLoaded",initDiscoverAdminExtensions);
