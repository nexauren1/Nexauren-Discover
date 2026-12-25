const API="/api/v2/directory";
const app=document.querySelector("#app");
const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const getCategoryName=slug=>({
  "tools-software":"Tools & Software","ai-technology":"AI & Technology",
  "websites-platforms":"Websites & Platforms","apps-games":"Apps & Games",
  "business-services":"Business & Services","education-resources":"Education & Resources",
  "design-creativity":"Design & Creativity","other":"Other"
}[slug]||"Independent project");
async function api(path,options={}){
  const response=await fetch(API+path,{...options,headers:{"accept":"application/json",...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.message||data.error||"Something went wrong. Please try again.");
  return data;
}
function siteCard(site){
  const icon=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':"";
  const name=escapeHtml(site.website_name||"Website");
  const host=(()=>{try{return escapeHtml(new URL(site.website_url).hostname.replace(/^www\./,""))}catch{return ""}})();
  return '<article class="site-card"><div class="site-card-top"><div class="site-icon">'+icon+'<span>'+escapeHtml(name.slice(0,1).toUpperCase())+'</span></div><span class="category-pill">'+escapeHtml(getCategoryName(site.category_slug))+'</span></div><h3><a href="/website/'+encodeURIComponent(site.slug)+'">'+name+'</a></h3><p class="site-host">'+host+'</p><p class="site-description">'+escapeHtml(site.description)+'</p><div class="site-card-bottom"><a class="text-link" href="/website/'+encodeURIComponent(site.slug)+'">Explore project <span aria-hidden="true">↗</span></a></div></article>';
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
  const submit=form.querySelector('button[type="submit"]');
  const status=document.querySelector("#form-message");
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const data=new FormData(form);
    const payload={
      website_url:data.get("website_url"),
      website_name:data.get("website_name"),
      category:data.get("category"),
      description:data.get("description"),
      contact_email:data.get("contact_email"),
      confirmation:form.querySelector('[name="confirmation"]').checked,
      company_website:data.get("company_website")
    };
    submit.disabled=true;
    submit.textContent="Submitting…";
    status.className="form-message";
    try{
      const result=await api("/submissions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
      status.className="form-message is-visible is-success";
      status.innerHTML="";
      const confirmation=document.createElement("div");
      confirmation.className="submission-confirmation";
      confirmation.innerHTML="<strong>Submission received</strong><p>Your website is now under review. We will send you an email after the review is complete.</p><p>Your page will only become public if it is approved.</p>";
      status.appendChild(confirmation);
      form.reset();
    }catch(error){
      status.className="form-message is-visible is-error";
      status.textContent=error.message;
    }finally{
      submit.disabled=false;
      submit.innerHTML='Submit website for free <span aria-hidden="true">↗</span>';
    }
  });
}
function initSearch(){
  const form=document.querySelector("#directory-search");
  const input=document.querySelector("#directory-search-input");
  const results=document.querySelector("#site-results");
  const resultsSection=document.querySelector("#search-results");
  const heading=document.querySelector("#search-results-heading");
  if(!form||!input||!results)return;
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    const q=input.value.trim();
    if(!q){input.focus();return;}
    const button=form.querySelector("button");
    if(resultsSection)resultsSection.hidden=false;
    button.disabled=true;
    button.textContent="Searching…";
    try{
      const data=await api("/sites?q="+encodeURIComponent(q)+"&limit=18");
      if(heading)heading.textContent="Results for “"+q+"” · "+data.total;
      results.innerHTML=data.items.length?'<div class="site-grid">'+data.items.map(siteCard).join("")+'</div>':'<div class="empty-state"><div class="empty-icon">⌕</div><h2>No matches yet</h2><p>Try another search or browse by category.</p><a class="button button-quiet" href="/categories">Browse categories</a></div>';
      results.scrollIntoView({behavior:"smooth",block:"start"});
    }catch(error){
      if(heading)heading.textContent=error.message;
    }finally{
      button.disabled=false;
      button.innerHTML='Search <span aria-hidden="true">⌕</span>';
    }
  });
}
async function loadAdminQueue(token){
  const queue=document.querySelector("#admin-queue");
  const messageNode=document.querySelector("#admin-message");
  if(!queue)return;
  try{
    const response=await fetch(API+"/admin/submissions?status=pending",{headers:{accept:"application/json",authorization:"Bearer "+token}});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||"You are not allowed to review submissions.");
    queue.hidden=false;
    queue.innerHTML='<h2>Pending submissions <span class="result-count">('+data.submissions.length+')</span></h2>'+(data.submissions.length?data.submissions.map(item=>{
      let metadata={};try{metadata=JSON.parse(item.metadata_json||"{}")}catch{}
      const preview=metadata.image_url?'<img class="submission-og-preview" src="'+escapeHtml(metadata.image_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':"";
      const favicon=metadata.favicon_url?'<img class="submission-favicon" src="'+escapeHtml(metadata.favicon_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">':"";
      return '<article class="admin-submission" data-id="'+escapeHtml(item.id)+'"><div class="submission-preview">'+favicon+'<div><h3>'+escapeHtml(item.website_name)+'</h3><p>'+escapeHtml(item.website_url)+'</p></div></div>'+preview+'<p>'+escapeHtml(item.category_slug)+' · '+escapeHtml(item.contact_email)+'</p><p>'+escapeHtml(item.description)+'</p>'+(metadata.title?'<p class="metadata-note">Detected title: '+escapeHtml(metadata.title)+'</p>':"")+(metadata.description?'<p class="metadata-note">Detected description: '+escapeHtml(metadata.description)+'</p>':"")+'<div class="admin-actions"><button type="button" data-action="publish">Approve & publish</button><button type="button" data-action="reject">Reject</button></div></article>';
    }).join(""):'<p>No pending submissions.</p>');
    queue.querySelectorAll("[data-action]").forEach(button=>button.addEventListener("click",async()=>{
      const item=button.closest("[data-id]");
      const id=item?.dataset.id;
      if(!id)return;
      const action=button.dataset.action;
      if(action==="reject"&&!confirm("Reject this submission?"))return;
      button.disabled=true;
      try{
        const result=await fetch(API+"/admin/submissions/"+encodeURIComponent(id)+"/"+action,{
          method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},
          body:JSON.stringify({})
        });
        const responseData=await result.json().catch(()=>({}));
        if(!result.ok)throw new Error(responseData.error||"The action could not be completed.");
        item.remove();
        if(action==="publish"){
          const emailNote=responseData.email_status==="sent"?"Approval email sent.":responseData.email_status==="failed"?"Listing published, but the approval email failed to send. Check the email provider configuration.":"Listing published, but email delivery is not configured yet.";
          queue.insertAdjacentHTML("afterbegin",'<div class="admin-decision-success"><strong>Website published successfully</strong><p><a href="'+escapeHtml(responseData.public_url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(responseData.public_url)+'</a></p><p>'+emailNote+'</p><p>Suggested sharing message: “Our project is now featured on Nexauren Discover. Explore it here: '+escapeHtml(responseData.public_url)+'”</p></div>');
        }else{
          queue.insertAdjacentHTML("afterbegin",'<p class="admin-decision-success">Submission rejected. '+(responseData.email_status==="sent"?"The applicant has been notified by email.":responseData.email_status==="failed"?"The rejection email failed to send. Check the email provider configuration.":"Email delivery is not configured yet.")+'</p>');
        }
        if(!queue.querySelector("[data-id]"))queue.insertAdjacentHTML("beforeend","<p>No pending submissions.</p>");
      }catch(error){
        message(messageNode,error.message,"error");
        button.disabled=false;
      }
    }));
  }catch(error){
    queue.hidden=false;
    queue.textContent=error.message;
  }
}
function initAdmin(){
  const form=document.querySelector("#admin-login");
  if(!form)return;
  const messageNode=document.querySelector("#admin-message");
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const button=form.querySelector("button");
    button.disabled=true;
    messageNode.textContent="Signing in…";
    try{
      const config=await api("/client-config");
      if(!config.apiKey)throw new Error("Firebase sign-in is not configured.");
      const authResponse=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+encodeURIComponent(config.apiKey),{
        method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({email:form.querySelector("#admin-email").value,password:form.querySelector("#admin-password").value,returnSecureToken:true})
      });
      const authData=await authResponse.json().catch(()=>({}));
      if(!authResponse.ok)throw new Error(authData.error?.message||"Sign-in failed.");
      form.querySelector("#admin-password").value="";
      form.hidden=true;
      messageNode.textContent="Signed in. Loading pending submissions…";
      await loadAdminQueue(authData.idToken);
    }catch(error){
      messageNode.textContent=error.message;
    }finally{
      button.disabled=false;
    }
  });
}
function init(){
  const year=document.querySelector("#year");
  if(year)year.textContent=String(new Date().getFullYear());
  setActiveNav();
  initSubmission();
  initSearch();
  initAdmin();
}
init();
