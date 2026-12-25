const API="/api/v2/directory";
const appRoot=document.querySelector("#app");
const CATEGORIES=[
  ["tools-software","Ferramentas e software"],["ai-technology","IA e tecnologia"],
  ["websites-platforms","Sites e plataformas"],["apps-games","Aplicações e jogos"],
  ["business-services","Negócios e serviços"],["education-resources","Educação e aprendizagem"],
  ["design-creativity","Design e criatividade"],["other","Outros projetos"]
];
const PRICING={
  unknown:"Preço não informado",free:"Gratuito",freemium:"Freemium",paid:"Pago","open-source":"Código aberto"
};
const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const splitList=value=>String(value||"").split(",").map(item=>item.trim()).filter(Boolean);
const parseArray=value=>{try{const data=JSON.parse(value||"[]");return Array.isArray(data)?data:[];}catch{return [];}};
const getCategoryName=slug=>CATEGORIES.find(item=>item[0]===slug)?.[1]||"Projeto independente";
async function api(path,options={}){
  const response=await fetch(API+path,{...options,headers:{"accept":"application/json",...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(data.message||data.error||"Não foi possível concluir o pedido.");error.status=response.status;error.code=data.error||"";throw error;}
  return data;
}
function siteCard(site){
  const name=escapeHtml(site.website_name||"Projeto");
  const host=(()=>{try{return escapeHtml(new URL(site.website_url).hostname.replace(/^www\./,""));}catch{return "";}})();
  const cover=site.image_url||parseArray(site.gallery_json)[0]||"";
  const image=cover?'<div class="site-card-cover-frame"><img class="site-card-cover" src="'+escapeHtml(cover)+'" alt="Imagem de '+name+'" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="site-card-cover-empty" hidden><span>'+escapeHtml(name.slice(0,1))+'</span><small>Pré-visualização indisponível</small></div></div>':'<div class="site-card-cover site-card-cover-empty"><span>'+escapeHtml(name.slice(0,1))+'</span></div>';
  const icon=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':"";
  const tags=parseArray(site.tags_json).slice(0,3).map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("");
  return '<article class="site-card">'+image+'<div class="site-card-content"><div class="site-card-top"><div class="site-icon">'+icon+'<span>'+escapeHtml(name.slice(0,1).toUpperCase())+'</span></div><span class="category-pill">'+escapeHtml(getCategoryName(site.category_slug))+'</span></div><h3><a href="/website/'+encodeURIComponent(site.slug)+'">'+name+'</a></h3>'+(site.tagline?'<p class="site-tagline">'+escapeHtml(site.tagline)+'</p>':"")+'<p class="site-host">'+host+'</p><p class="site-description">'+escapeHtml(site.short_description||site.description)+'</p><div class="site-card-tags">'+tags+'</div><div class="site-card-bottom"><span class="pricing-pill">'+escapeHtml(PRICING[site.pricing_model]||PRICING.unknown)+'</span><a class="text-link" href="/website/'+encodeURIComponent(site.slug)+'">Ver projeto ↗</a></div></div></article>';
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
      website_url:data.get("website_url"),website_name:data.get("website_name"),category:data.get("category"),
      tagline:data.get("tagline"),short_description:data.get("short_description"),
      long_description:data.get("long_description"),tags:splitList(data.get("tags")),
      pricing_model:data.get("pricing_model"),platforms:splitList(data.get("platforms")),
      github_url:data.get("github_url"),documentation_url:data.get("documentation_url"),social_url:data.get("social_url"),
      contact_email:data.get("contact_email"),confirmation:form.querySelector('[name="confirmation"]').checked,
      company_website:data.get("company_website")
    };
    submit.disabled=true;submit.textContent="A enviar…";status.className="form-message";
    try{
      const result=await api("/submissions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
      const metadata=result.metadata||{};
      status.className="form-message is-visible is-success";
      status.innerHTML='<div class="submission-confirmation"><strong>Recebemos o teu projeto!</strong><p>O site foi enviado para revisão editorial. Vamos avisar-te por email quando a análise terminar.</p><div class="submission-detected">'+(metadata.favicon_url?'<img src="'+escapeHtml(metadata.favicon_url)+'" alt="Logótipo detetado">':"")+(metadata.image_url?'<img src="'+escapeHtml(metadata.image_url)+'" alt="Imagem detetada">':"")+'</div><small>'+(metadata.image_url||metadata.favicon_url?"Também conseguimos obter alguns dados visuais automaticamente.":"Alguns sites não disponibilizam imagens públicas; a equipa poderá completar a ficha na revisão.")+'</small></div>';
      form.reset();
    }catch(error){message(status,error.message,"error");}
    finally{submit.disabled=false;submit.innerHTML='Enviar para análise <span aria-hidden="true">↗</span>';}
  });
}
function initSearch(){
  const form=document.querySelector("#directory-search"),input=document.querySelector("#directory-search-input");
  const results=document.querySelector("#site-results"),section=document.querySelector("#search-results"),heading=document.querySelector("#search-results-heading");
  if(!form||!input||!results)return;
  form.addEventListener("submit",async event=>{
    event.preventDefault();const q=input.value.trim();if(!q){input.focus();return;}
    const button=form.querySelector("button");if(section)section.hidden=false;button.disabled=true;button.textContent="A pesquisar…";
    try{
      const data=await api("/sites?q="+encodeURIComponent(q)+"&limit=18");
      if(heading)heading.textContent='Resultados para “'+q+'” · '+data.total;
      results.innerHTML=data.items.length?'<div class="site-grid">'+data.items.map(siteCard).join("")+'</div>':'<div class="empty-state"><div class="empty-icon">⌕</div><h2>Não encontrámos resultados</h2><p>Experimenta outros termos ou explora as categorias.</p><a class="button button-quiet" href="/categories">Explorar categorias</a></div>';
      results.scrollIntoView({behavior:"smooth",block:"start"});
    }catch(error){if(heading)heading.textContent=error.message;}
    finally{button.disabled=false;button.innerHTML='Pesquisar <span aria-hidden="true">⌕</span>';}
  });
}
function adminAuthError(error){
  const code=String(error?.code||""),reason=String(error?.message||"");
  if(reason==="admin_access_required")return "Esta conta Google está autenticada, mas não tem permissão para gerir o Nexauren Discover. Sai da conta e escolhe nexaurenstore@gmail.com.";
  if(reason==="verified_email_required")return "O Google não confirmou o email desta conta. Verifica a conta Google e volta a entrar.";
  if(reason==="account_not_active")return "Esta conta do Discover não está ativa. Contacta o responsável pela plataforma.";
  if(reason==="account_sync_conflict")return "Não foi possível associar esta conta Google ao registo do Discover. Nenhuma permissão foi alterada.";
  if(["authentication_required","invalid_token","invalid_token_claims","unknown_signing_key"].includes(reason))return "A sessão Google não pôde ser validada. Sai e entra novamente com a conta autorizada.";
  if(code==="auth/popup-blocked")return "O navegador bloqueou a janela Google. Permite janelas pop-up para test.nexaurenstory.com e tenta novamente.";
  if(code==="auth/popup-closed-by-user")return "A janela de autenticação Google foi fechada antes de terminar. Tenta novamente.";
  if(code==="auth/cancelled-popup-request")return "Já existe um pedido de autenticação em curso. Aguarda um momento e tenta novamente.";
  if(code==="auth/network-request-failed")return "A ligação à internet interrompeu a autenticação. Verifica a ligação e tenta novamente.";
  if(code==="auth/unauthorized-domain")return "Este domínio ainda não está autorizado no Firebase Authentication. Confirma os domínios autorizados nas definições do Firebase.";
  if(code==="auth/operation-not-allowed")return "O método de autenticação Google não está ativo neste projeto Firebase.";
  return reason||"Não foi possível concluir a autenticação Google. Tenta novamente.";
}
function listingEditor(item){
  const metadata=(()=>{try{return JSON.parse(item.metadata_json||"{}");}catch{return {};}})();
  const favicon=item.favicon_url||metadata.favicon_url||"";
  const image=item.image_url||metadata.image_url||"";
  const tags=parseArray(item.tags_json).join(", ");
  const platforms=parseArray(item.platforms_json).join(", ");
  const gallery=parseArray(item.gallery_json).join(", ");
  const selectOptions=CATEGORIES.map(([slug,label])=>'<option value="'+slug+'" '+(slug===item.category_slug?"selected":"")+'>'+label+'</option>').join("");
  const pricingOptions=Object.entries(PRICING).map(([value,label])=>'<option value="'+value+'" '+(value===(item.pricing_model||"unknown")?"selected":"")+'>'+label+'</option>').join("");
  const logo=favicon?'<img src="'+escapeHtml(favicon)+'" alt="Logótipo" onerror="this.hidden=true">':'<span>'+escapeHtml((item.website_name||"N").slice(0,1).toUpperCase())+'</span>';
  const cover=image?'<img src="'+escapeHtml(image)+'" alt="Pré-visualização da imagem" onerror="this.hidden=true">':'<div class="admin-cover-placeholder">Sem imagem de capa detetada</div>';
  const host=(()=>{try{return new URL(item.website_url).hostname.replace(/^www\./,"");}catch{return item.website_url;}})();
  return '<article class="admin-listing" data-id="'+escapeHtml(item.id)+'"><div class="admin-listing-visual">'+cover+'</div><div class="admin-listing-body"><div class="admin-listing-heading"><div class="admin-listing-logo">'+logo+'</div><div class="admin-listing-title"><h4>'+escapeHtml(item.website_name)+'</h4><a href="'+escapeHtml(item.website_url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(host)+' ↗</a></div><span class="admin-status admin-status-'+escapeHtml(item.status)+'">'+({pending:"Por rever",published:"Publicado",rejected:"Recusado"}[item.status]||item.status)+'</span></div>'+(item.tagline?'<p class="admin-listing-tagline">'+escapeHtml(item.tagline)+'</p>':"")+'<p class="admin-listing-description">'+escapeHtml(item.short_description||item.description||"Sem descrição curta.")+'</p>'+(tags?'<div class="admin-listing-tags">'+parseArray(item.tags_json).slice(0,5).map(tag=>'<span>'+escapeHtml(tag)+'</span>').join("")+'</div>':"")+'<div class="admin-listing-meta"><span>'+escapeHtml(getCategoryName(item.category_slug))+'</span><span>'+escapeHtml(PRICING[item.pricing_model]||PRICING.unknown)+'</span><span>'+escapeHtml(item.contact_email)+'</span></div>'+
    (item.status==="pending"?'<details class="admin-editor" open><summary>Editar ficha do projeto <span>Completa e melhora os dados antes de publicar</span></summary><form class="admin-editor-form">'+
    '<div class="editor-grid"><label>Nome do projeto<input name="website_name" required maxlength="80" value="'+escapeHtml(item.website_name)+'"></label><label>Categoria<select name="category_slug">'+selectOptions+'</select></label><label class="editor-full">Frase de apresentação<input name="tagline" maxlength="100" value="'+escapeHtml(item.tagline||"")+'" placeholder="O que este projeto faz, numa frase?"></label><label class="editor-full">Descrição curta<textarea name="short_description" required minlength="20" maxlength="600" rows="3">'+escapeHtml(item.short_description||item.description||"")+'</textarea></label><label class="editor-full">Descrição completa<textarea name="long_description" maxlength="4000" rows="5">'+escapeHtml(item.long_description||"")+'</textarea></label><label>Etiquetas (separadas por vírgulas)<input name="tags" value="'+escapeHtml(tags)+'" placeholder="produtividade, design, IA"></label><label>Modelo de preço<select name="pricing_model">'+pricingOptions+'</select></label><label>Plataformas<input name="platforms" value="'+escapeHtml(platforms)+'" placeholder="Web, Android, iOS"></label><label>URL do favicon/logótipo<input name="favicon_url" type="url" value="'+escapeHtml(favicon)+'" placeholder="https://..."></label><label class="editor-full">URL da imagem de capa<input name="image_url" type="url" value="'+escapeHtml(image)+'" placeholder="https://..."></label><label class="editor-full">Galeria (URLs separadas por vírgulas)<textarea name="gallery_urls" rows="2" placeholder="https://...">'+escapeHtml(gallery)+'</textarea></label><label>GitHub<input name="github_url" type="url" value="'+escapeHtml(item.github_url||"")+'" placeholder="https://github.com/..."></label><label>Documentação<input name="documentation_url" type="url" value="'+escapeHtml(item.documentation_url||"")+'" placeholder="https://..."></label><label class="editor-full">Rede social<input name="social_url" type="url" value="'+escapeHtml(item.social_url||"")+'" placeholder="https://..."></label></div><div class="admin-editor-actions"><button class="button button-quiet" type="submit" data-action="save">Guardar alterações</button><button class="button button-primary" type="button" data-action="publish">Aprovar e publicar</button><button class="button button-danger" type="button" data-action="reject">Recusar</button></div></form></details>':
    '<div class="admin-listing-footer"><span>Recebido em '+escapeHtml(item.submitted_at||"—")+'</span>'+((item.email_status)?'<span>Estado do email: '+escapeHtml(item.email_status)+'</span>':"")+'</div>')+
    '</div></article>';
}
async function loadAdminQueue(token,status="pending"){
  const dashboard=document.querySelector("#admin-dashboard");
  const list=document.querySelector("#admin-listings");
  const stats=document.querySelector("#admin-stats");
  const countNode=document.querySelector("#admin-list-count");
  const title=document.querySelector("#admin-list-title");
  const description=document.querySelector("#admin-list-description");
  const messageNode=document.querySelector("#admin-message");
  const refresh=document.querySelector("#admin-refresh");
  if(!dashboard||!list)return;
  dashboard.hidden=false;
  if(refresh)refresh.disabled=true;
  list.innerHTML='<div class="admin-loading"><span class="admin-spinner"></span><p>A carregar as submissões…</p></div>';
  try{
    const statuses=["pending","published","rejected"];
    const results=await Promise.all(statuses.map(async value=>[value,await api("/admin/submissions?status="+value,{headers:{authorization:"Bearer "+token}})]));
    const collections=Object.fromEntries(results.map(([key,value])=>[key,value.submissions||[]]));
    const labels={pending:"Projetos por rever",published:"Projetos publicados",rejected:"Projetos recusados"};
    if(stats)stats.innerHTML=statuses.map(value=>'<div class="admin-stat"><span>'+({pending:"Por rever",published:"Publicados",rejected:"Recusados"}[value])+'</span><strong>'+collections[value].length+'</strong><small>'+({pending:"Aguardam decisão editorial",published:"Visíveis no diretório",rejected:"Não foram aprovados"}[value])+'</small></div>').join("");
    document.querySelectorAll(".admin-tabs [data-status]").forEach(tab=>tab.classList.toggle("is-active",tab.dataset.status===status));
    if(title)title.textContent=labels[status]||labels.pending;
    if(description)description.textContent=status==="pending"?"Completa os dados, verifica as imagens e decide o que será publicado.":status==="published"?"Consulta as fichas já visíveis no diretório.":"Consulta os projetos que não foram aprovados.";
    if(countNode)countNode.textContent=collections[status].length+" registos";
    list.innerHTML=collections[status].length?collections[status].map(listingEditor).join(""):'<div class="admin-empty"><div>✓</div><h3>'+({pending:"Tudo em dia",published:"Ainda não há projetos publicados",rejected:"Ainda não há projetos recusados"}[status])+'</h3><p>'+({pending:"Não existem submissões à espera de revisão.",published:"Os projetos aprovados aparecerão aqui.",rejected:"As decisões de recusa aparecerão aqui."}[status])+'</p></div>';
    list.querySelectorAll(".admin-editor-form").forEach(form=>{
      form.addEventListener("submit",async event=>{
        event.preventDefault();
        const card=form.closest("[data-id]"),id=card?.dataset.id;
        if(!id||!form.reportValidity())return;
        const button=form.querySelector('[data-action="save"]');button.disabled=true;button.textContent="A guardar…";
        const data=new FormData(form);
        const payload={
          website_name:data.get("website_name"),category_slug:data.get("category_slug"),tagline:data.get("tagline"),
          short_description:data.get("short_description"),long_description:data.get("long_description"),
          tags:splitList(data.get("tags")),pricing_model:data.get("pricing_model"),platforms:splitList(data.get("platforms")),
          favicon_url:data.get("favicon_url"),image_url:data.get("image_url"),gallery_urls:splitList(data.get("gallery_urls")),
          github_url:data.get("github_url"),documentation_url:data.get("documentation_url"),social_url:data.get("social_url")
        };
        try{
          await api("/admin/submissions/"+encodeURIComponent(id),{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(payload)});
          if(messageNode)messageNode.textContent="Ficha guardada. Já podes rever a pré-visualização e publicar.";
          await loadAdminQueue(token,status);
        }catch(error){if(messageNode)messageNode.textContent=adminAuthError(error);button.disabled=false;button.textContent="Guardar alterações";}
      });
      form.querySelectorAll('[data-action="publish"],[data-action="reject"]').forEach(button=>button.addEventListener("click",async()=>{
        const card=form.closest("[data-id]"),id=card?.dataset.id,action=button.dataset.action;
        if(!id)return;
        let note="";
        if(action==="reject"){
          if(!confirm("Queres recusar esta submissão?"))return;
          note=prompt("Nota para o responsável (opcional):","")||"";
        }else if(!confirm("A ficha está pronta? Queres aprovar e publicar este projeto?"))return;
        button.disabled=true;button.textContent=action==="publish"?"A publicar…":"A recusar…";
        try{
          if(action==="publish"){
            const data=new FormData(form);
            const payload={website_name:data.get("website_name"),category_slug:data.get("category_slug"),tagline:data.get("tagline"),short_description:data.get("short_description"),long_description:data.get("long_description"),tags:splitList(data.get("tags")),pricing_model:data.get("pricing_model"),platforms:splitList(data.get("platforms")),favicon_url:data.get("favicon_url"),image_url:data.get("image_url"),gallery_urls:splitList(data.get("gallery_urls")),github_url:data.get("github_url"),documentation_url:data.get("documentation_url"),social_url:data.get("social_url")};
            await api("/admin/submissions/"+encodeURIComponent(id),{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(payload)});
          }
          const result=await api("/admin/submissions/"+encodeURIComponent(id)+"/"+action,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({note})});
          if(messageNode)messageNode.textContent=action==="publish"?"Projeto publicado. Estado de envio do email: "+(result.email_status||"não disponível")+".":"Submissão recusada. Estado de envio do email: "+(result.email_status||"não disponível")+".";
          await loadAdminQueue(token,status);
        }catch(error){if(messageNode)messageNode.textContent=adminAuthError(error);button.disabled=false;button.textContent=action==="publish"?"Aprovar e publicar":"Recusar";}
      }));
    });
    if(messageNode&&messageNode.textContent==="A carregar as submissões…")messageNode.textContent="Painel atualizado. Escolhe um projeto para rever.";
  }catch(error){list.innerHTML='<div class="admin-error">'+escapeHtml(adminAuthError(error))+'</div>';throw error;}
  finally{if(refresh)refresh.disabled=false;}
}
async function initAdmin(){
  const signInButton=document.querySelector("#admin-google-signin");
  if(!signInButton)return;
  const signOutButton=document.querySelector("#admin-signout");
  const messageNode=document.querySelector("#admin-message");
  const accountNode=document.querySelector("#admin-account");
  const dashboard=document.querySelector("#admin-dashboard");
  const refreshButton=document.querySelector("#admin-refresh");
  const tabs=document.querySelector(".admin-tabs");
  const authPanel=document.querySelector("#admin-auth");
  signInButton.disabled=true;
  let authSdk,auth,provider,loadedUid=null,loadingUid=null,currentStatus="pending",activeToken=null;
  const renderUser=async user=>{
    if(!user){
      loadedUid=null;loadingUid=null;activeToken=null;
      authPanel?.classList.remove("is-authenticated");
      signInButton.hidden=false;signInButton.disabled=false;signOutButton.hidden=true;
      accountNode.textContent="";dashboard.hidden=true;
      messageNode.textContent="Entra com a conta Google autorizada para administrar o Nexauren Discover.";
      return;
    }
    authPanel?.classList.add("is-authenticated");
    signInButton.hidden=true;signOutButton.hidden=false;
    accountNode.textContent="Conta Google: "+(user.email||"utilizador autenticado");
    if(loadedUid===user.uid||loadingUid===user.uid)return;
    loadingUid=user.uid;messageNode.textContent="A verificar as permissões de administrador…";
    try{
      const token=await user.getIdToken(true);activeToken=token;
      await loadAdminQueue(token,currentStatus);loadedUid=user.uid;
    }catch(error){messageNode.textContent=adminAuthError(error);}
    finally{if(loadingUid===user.uid)loadingUid=null;}
  };
  try{
    const config=await api("/client-config");
    if(!config.apiKey||!config.authDomain||!config.projectId||!config.appId)throw new Error("A configuração pública do Firebase está incompleta.");
    const [appSdk,loadedAuthSdk]=await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js")
    ]);
    authSdk=loadedAuthSdk;
    const appName="nexauren-discover-admin";
    const firebaseApp=appSdk.getApps().find(item=>item.name===appName)||appSdk.initializeApp({apiKey:config.apiKey,authDomain:config.authDomain,projectId:config.projectId,appId:config.appId},appName);
    auth=authSdk.getAuth(firebaseApp);
    await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
    provider=new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account",login_hint:"nexaurenstore@gmail.com"});
    authSdk.onAuthStateChanged(auth,user=>{void renderUser(user);});
    signInButton.disabled=false;
    signInButton.addEventListener("click",async()=>{
      signInButton.disabled=true;messageNode.textContent="A abrir o acesso Google…";
      try{const credential=await authSdk.signInWithPopup(auth,provider);if(!credential?.user)throw new Error("O Google não devolveu uma conta autenticada.");await renderUser(credential.user);}
      catch(error){messageNode.textContent=adminAuthError(error);signInButton.disabled=false;}
    });
    signOutButton.addEventListener("click",async()=>{signOutButton.disabled=true;try{await authSdk.signOut(auth);}catch(error){messageNode.textContent=adminAuthError(error);}finally{signOutButton.disabled=false;}});
    if(refreshButton)refreshButton.addEventListener("click",()=>{if(activeToken)void loadAdminQueue(activeToken,currentStatus);});
    if(tabs)tabs.addEventListener("click",event=>{
      const tab=event.target.closest("[data-status]");if(!tab)return;
      currentStatus=tab.dataset.status;if(activeToken)void loadAdminQueue(activeToken,currentStatus);
    });
  }catch(error){messageNode.textContent=adminAuthError(error);signInButton.disabled=true;}
}
function init(){
  const year=document.querySelector("#year");if(year)year.textContent=String(new Date().getFullYear());
  setActiveNav();initSubmission();initSearch();initAdmin();
}
init();
