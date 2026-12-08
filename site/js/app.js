// Firebase is intentionally loaded after the public interface starts.
// A slow or blocked Google SDK must never prevent the Discover shell from opening.
let auth = null;
let configured = false;
let onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword;
let GoogleAuthProvider, signInWithPopup, signOut, sendEmailVerification;
let sendPasswordResetEmail, updateProfile, reload;
let messagingFactory, messagingRegister, messagingOnRegistered, onForegroundMessage, isMessagingSupported, messagingVapidKey="";
let foregroundMessageListenerAttached=false;
import { SUPPORTED_LOCALES, initLocale, setLocale, localeText, t } from "./i18n.js";
import { DISCOVERY_LOCALES, normalizeDiscoveryLocale, sourceDiscoveryLocale, resolveDiscoveryVersion, localizedDiscoveryPath, parseLocalizedDiscoveryPath, availableDiscoveryLocales } from "./discovery-languages.js";
import { getMissingPrimaryDraftFields, getIncompleteTranslationVersions, isRetryableDraftSaveFailure, getDraftAutosaveRetryDelay, isValidClientDraftId } from "./creator-draft.js";
import { renderLegalPage } from "./legal.js";
initLocale();

const root=document.getElementById("app");
const state={page:"discover",theme:localStorage.getItem("nd-theme")||"dark",dataSaver:localStorage.getItem("nd-saver")==="true",category:"Todos",itemType:"",feedSort:"newest",categories:[],items:[],popularItems:[],saved:[],creators:[],formSchemas:null,editorType:null,editorLinks:[],editorLinksDraftId:null,user:null,creator:null,authReady:false,authError:"",creatorLoading:false,creatorLoadError:"",userSummary:null,followingCreators:[],followingLoading:false,followingHasMore:false,followingPage:1,publicCreator:null,publicCreatorLoading:false,loading:true,loadingMore:false,hasMore:false,pageNumber:1,feedRequestId:0,popularRequestId:0,detailRequestId:0,detail:null,detailLoading:false,detailError:"",detailSlug:"",savedLoading:false,drafts:[],draftsLoading:false,message:"",messageType:"notice",modal:"",editingDraft:null,searchResults:[],searchTimer:null,searchSerial:0,authMode:"login",accountLoading:false,showPassword:false,adminRole:null,adminOverview:null,adminNotifications:null,adminLoading:false,adminError:"",pushEnabled:false,creatorAnalytics:null,editorStep:0,editorClientDraftId:null};
const palette={software:["#20245C","#5742B8"],website:["#0D566B","#147FB2"],game:["#68265E","#B14483"],education_project:["#175F64","#179F9E"],digital_product:["#6B3BA7","#A64BBA"],physical_product:["#6B4B22","#B17B35"],music_audio:["#3F286D","#8952C9"],art_design:["#743B56","#C45A80"],business_service:["#174B65","#248EB0"],book_writing:["#4C4A30","#8E8A45"],video_film:["#3F365E","#7955A9"],other:["#263C69","#5376B8"]};
const typeIcons={software:"▣",website:"⌘",game:"◈",education_project:"✦",digital_product:"◇",physical_product:"⬡",music_audio:"♫",art_design:"✧",business_service:"▤",book_writing:"▧",video_film:"▶",other:"✦"};
const fallbackCategories=[{id:"software",slug:"software",name:"Aplicações e software",description:"Aplicações, programas e ferramentas"},{id:"website",slug:"website",name:"Websites",description:"Plataformas e experiências digitais"},{id:"game",slug:"game",name:"Jogos",description:"Jogos e entretenimento"},{id:"education",slug:"education",name:"Educação",description:"Descobertas e conteúdos educativos"},{id:"digital",slug:"digital",name:"Ferramentas e recursos",description:"Ferramentas, recursos e criações digitais"},{id:"design",slug:"design",name:"Arte e design",description:"Criações visuais e artísticas"},{id:"music",slug:"music",name:"Música e áudio",description:"Música, som e áudio"},{id:"services",slug:"services",name:"Serviços",description:"Serviços e negócios"}];
const faqs=[["O que é o Nexauren Discover?","É uma plataforma para descobrir aplicações, ferramentas, websites, jogos, recursos educativos, arte, música e serviços, e conhecer as pessoas que os criaram."],["Preciso de uma conta para explorar?","Não. A experiência pública permite explorar sem iniciar sessão. Uma conta confirmada é necessária para guardar projetos e utilizar as ferramentas de criador."],["Qual é a diferença entre uma conta pessoal e uma conta de criador?","Uma conta pessoal permite participar na comunidade. Uma conta de criador acrescenta um perfil público e ferramentas para apresentar descobertas. A mesma pessoa pode ativar um perfil de criador sem criar um segundo login."],["Que descobertas podem ser apresentadas?","Aplicações, software, ferramentas online, websites, jogos, recursos educativos, arte, música, livros, vídeo e serviços que respeitem as regras da comunidade."],["Todas as publicações são aprovadas automaticamente?","Não. As publicações passam por verificações de qualidade, segurança e direitos antes de ficarem públicas."],["O Nexauren Discover garante a segurança de aplicações externas?","Não. Antes de instalar, comprar ou partilhar dados, confirma sempre o destino, as permissões e as condições do serviço externo."]];
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function norm(v){return String(v??"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();}
function tokens(v){return [...new Set(norm(v).split(" ").filter(x=>x.length>1))].slice(0,8);}
async function apiRequest(path, options = {}, userOverride = null) {
  const identity = userOverride || state.user || auth?.currentUser;
  const method = String(options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set("content-type", "application/json");
  if (identity) {
    const token = await identity.getIdToken();
    if (token) headers.set("authorization", "Bearer " + token);
  }
  const controller = new AbortController();
  const timeoutMs = Number(options.timeoutMs) || (["POST", "PATCH", "DELETE"].includes(method) ? 30000 : 18000);
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch("/api/v1/discover" + path, {
      method, headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store", signal: controller.signal
    });
  } catch (error) {
    const failure = new Error(error?.name === "AbortError"
      ? "O servidor demorou demasiado a responder. A cópia local continua guardada."
      : "Não foi possível contactar o servidor. Verifica a ligação à internet. A cópia local continua guardada.");
    failure.status = 0;
    failure.code = error?.name === "AbortError" ? "request_timeout" : "network_error";
    throw failure;
  } finally {
    clearTimeout(timeoutId);
  }
  const raw = await response.text();
  let payload = {};
  if (raw) {
    try { payload = JSON.parse(raw); }
    catch { payload = { message: raw.slice(0, 300) }; }
  }
  if (!response.ok) {
    const error = new Error(payload.message || payload.error || ("O servidor respondeu com o estado " + response.status + "."));
    error.status = response.status;
    error.code = payload.error || ("http_" + response.status);
    error.details = payload.details || null;
    error.requestId = payload.request_id || response.headers.get("x-request-id") || null;
    throw error;
  }
  return payload;
}
function colors(x){return palette[x.item_type]||palette.other;}
function icon(x){return typeIcons[x.item_type]||typeIcons.other;}
function gradient(x){const c=colors(x);return "linear-gradient(135deg,"+c[0]+","+c[1]+")";}
function mapCreation(s){
  const d=s.data?s.data():s,media=Array.isArray(d.media)?d.media:[],cats=Array.isArray(d.categories)?d.categories:[],c=cats.find(item=>item.is_primary)||cats[0]||{};
  const english=document.documentElement.lang==="en";
  return {
    id:s.id||d.id||"",slug:d.slug||s.id||"",item_type:d.item_type||"other",
    name:d.title||"Untitled discovery",tagline:d.tagline||d.short_description||"",
    description:d.short_description||"",longDescription:d.description_markdown||"",
    category:english?(d.primary_category_en||c.name_en||d.primary_category||c.name_pt||"Other"):(d.primary_category_pt||c.name_pt||d.primary_category||c.name_en||"Outros"),
    categoryId:d.category_id||c.id||"",creator:d.creator_name||"Creator",
    creatorHandle:d.creator_handle?"@"+d.creator_handle:"",creatorAvatar:d.creator_avatar||"",
    popularityScore:Number(d.popularity_score||0),publishedAt:d.published_at||"",
    pricingModel:d.pricing_model||"not_applicable",
    priceAmountMinor:d.price_amount_minor===null||d.price_amount_minor===undefined?null:Number(d.price_amount_minor),
    priceCurrency:String(d.price_currency||"").toUpperCase(),
    coverUrl:d.cover_url||(()=>{const cover=media.find(item=>item&&(item.role==="cover"||item.media_role==="cover"||item.role==="logo"||item.media_role==="logo"));return cover?.url||cover?.asset_url||"";})(),
    primaryUrl:d.primary_url||(Array.isArray(d.links)&&d.links[0]?d.links[0].url:""),
    tags:Array.isArray(d.tags)?d.tags.map(tag=>typeof tag==="string"?tag:(english?(tag.name_en||tag.name_pt||tag.slug||""):(tag.name_pt||tag.name_en||tag.slug||""))).filter(Boolean):[],
    favorites:Number(d.favorites_count||0),likes:Number(d.likes_count||0),comments:Number(d.comments_count||0),
    is_favorited:d.is_favorited===true,is_liked:d.is_liked===true,featured:d.is_featured===true,raw:d
  };
}

function smartSearchPrompts(){
 const en=document.documentElement.lang!=="pt";
 const intro=en
  ? '<strong>Discovery assistant</strong><p>What are you looking for? Describe your goal or start with one of these ideas.</p>'
  : '<strong>Assistente de descoberta</strong><p>O que procuras? Descreve o teu objetivo ou começa por uma destas ideias.</p>';
 const prompts=en
  ? [["An Android productivity app","Android apps"],["A tool for studying","Study tools"],["A website for work","Work websites"],["A game to play","Games"],["Design and creative tools","Creative tools"]]
  : [["Uma aplicação Android para produtividade","Aplicações Android"],["Uma ferramenta para estudar","Ferramentas de estudo"],["Um website para trabalhar","Websites de trabalho"],["Um jogo para jogar","Jogos"],["Ferramentas de design e criatividade","Criatividade"]];
 return '<div class="search-assistant">'+intro+'<div class="search-assistant-prompts">'+prompts.map(([query,label])=>'<button data-action="search-prompt" data-query="'+esc(query)+'">'+esc(label)+'</button>').join("")+'</div></div>';
}
function searchFollowup(term,results){
 if(results.length)return "";
 const n=norm(term),en=document.documentElement.lang!=="pt";
 if(/app|aplica|android|ios/.test(n))return '<div class="note">'+(en?"Looking for an Android, iPhone or desktop app? Add the device to your search.":"Procuras uma aplicação para Android, iPhone ou computador? Acrescenta o dispositivo à pesquisa.")+'</div>';
 if(/estud|learn|aprender|curso|aula|study/.test(n))return '<div class="note">'+(en?"What would you like to learn — technology, science, languages or something else?":"Que assunto queres aprender — tecnologia, ciências, idiomas ou outro?")+'</div>';
 if(/site|website|web/.test(n))return '<div class="note">'+(en?"Are you looking for a website for work, study, creativity or business?":"Procuras um website para trabalhar, estudar, criar ou gerir um negócio?")+'</div>';
 return '<div class="note">'+(en?"Refine your search with a task, device or topic.":"Podes afinar o pedido: para que tarefa, dispositivo ou área precisas desta descoberta?")+'</div>';
}

function setSeoMeta(selector,value){
 const node=document.querySelector(selector);
 if(node&&value!==undefined&&value!==null&&String(value).trim())node.setAttribute("content",String(value));
}
function syncRouteSeo(){
 const brand="Nexauren Discover";
 const fallback="Discover ideas, creative projects, apps, websites and independent creators. Explore useful tools, meet the people behind them and share your work.";
 const category=state.categories.find(row=>row.name===state.category)||null;
 const categoryName=category?.name_en||String(category?.slug||"creative projects").replace(/-/g," ");
 let title=brand+" | Discover Ideas, Projects, Apps & Creators",description=fallback;
 let image="https://discover.nexaurenstory.com/icons/Icon-512.png",canonical="https://discover.nexaurenstory.com"+location.pathname,indexable=true;
 const page=state.page||"discover";
 if((page==="discover"||page==="category")&&state.category!=="Todos"&&category){
  title="Explore "+categoryName+" | "+brand;
  description=category.description_en||("Explore "+categoryName.toLowerCase()+" shared by independent creators on Nexauren Discover.");
 }else if(page==="categories"){
  title="Explore Creative Categories | "+brand;
  description="Browse apps, software, websites, games, education, design, music and other creative categories shared by independent creators.";
 }else if(page==="create"||page==="creator-setup"){
  title="Share Your Work with the Nexauren Community | "+brand;
  description="Create a public creator profile and submit your apps, websites, ideas and creative projects for review on Nexauren Discover.";
 }else if(page==="detail"&&state.detail){
  const item=state.detail,name=item.details?.seo_title_en||item.seo?.title_en||item.name||"Creative Project";
  title=name+" | "+brand;
  description=item.details?.seo_description_en||item.seo?.description_en||("Explore "+name+" on Nexauren Discover. Learn about this project, meet its creator and visit the official destination.");
  image=item.coverUrl||item.details?.social_image_url||image;
 }else if(page==="creator-public"&&state.publicCreator){
  const creator=state.publicCreator;
  title=(creator.public_name||"Independent Creator")+" — Creator Profile | "+brand;
  description="Explore projects and creative work by "+(creator.public_name||"an independent creator")+". Discover published work, learn about the creator and follow future projects.";
  image=creator.avatar_url||image;canonical="https://discover.nexaurenstory.com/creator/"+encodeURIComponent(creator.handle||"");
 }else if(page==="info"){
  title="About Nexauren Discover | Discover. Create. Share.";
  description="Learn how Nexauren Discover helps people explore ideas, creative projects, useful apps, websites and independent creators.";
 }else if(["privacy","terms","community-guidelines","copyright"].includes(page)){
  const labels={privacy:"Privacy Policy",terms:"Terms of Service","community-guidelines":"Community Guidelines",copyright:"Copyright and Content Rights"};
  title=labels[page]+" | "+brand;
  description="Read the "+labels[page].toLowerCase()+" for Nexauren Discover, the community platform for discovering and sharing independent creative work.";
 }else if(["saved","profile","following","studio","editor","admin"].includes(page)){
  indexable=false;
  const labels={saved:"Saved Discoveries",profile:"Your Account",following:"Creators You Follow",studio:"Creator Studio",editor:"Discovery Editor",admin:"Administration"};
  title=(labels[page]||"Account")+" | "+brand;description="Private account tools for Nexauren Discover.";
 }
 if((page==="detail"&&!state.detail)||(page==="creator-public"&&!state.publicCreator))indexable=false;
 document.title=title;setSeoMeta('meta[name="description"]',description);
 setSeoMeta('meta[name="robots"]',indexable?"index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1":"noindex,nofollow");
 setSeoMeta('meta[name="googlebot"]',indexable?"index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1":"noindex,nofollow");
 setSeoMeta('meta[property="og:type"]',page==="detail"?"article":"website");
 setSeoMeta('meta[property="og:site_name"]',brand);setSeoMeta('meta[property="og:locale"]',"en_US");
 setSeoMeta('meta[property="og:title"]',title);setSeoMeta('meta[property="og:description"]',description);
 setSeoMeta('meta[property="og:url"]',canonical);setSeoMeta('meta[property="og:image"]',image);
 setSeoMeta('meta[name="twitter:card"]',"summary_large_image");setSeoMeta('meta[name="twitter:title"]',title);
 setSeoMeta('meta[name="twitter:description"]',description);setSeoMeta('meta[name="twitter:image"]',image);
 const canonicalNode=document.querySelector('link[rel="canonical"]');if(canonicalNode)canonicalNode.href=canonical;
}

function renderToast(){
  let host=root.querySelector("#toast-host");
  if(!host){host=document.createElement("div");host.id="toast-host";root.appendChild(host);}
  host.innerHTML=state.message
    ? '<div class="toast '+esc(state.messageType)+'" role="status" aria-live="polite">'+esc(state.message)+'</div>'
    : "";
}
function toast(message,type){
  state.message=message;
  state.messageType=type||"notice";
  renderToast();
  clearTimeout(toast.timer);
  toast.timer=setTimeout(()=>{state.message="";renderToast();},4200);
}
function panel(title,message,glyph){return'<div class="state-panel"><div class="state-icon">'+(glyph||"✦")+'</div><strong>'+esc(title)+'</strong><p>'+esc(message)+'</p></div>';}
function loading(label){return '<div class="state-panel state-loading" role="status" aria-live="polite"><div class="spinner"></div><strong>'+esc(label||"A carregar...")+'</strong><p>Estamos a preparar esta área com segurança.</p><span class="loading-track"><i></i></span></div>';}
function ndIcon(name){
 const p={search:'<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',code:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-2-14-4 18"/>',game:'<path d="M7 8h10a5 5 0 0 1 4.6 6.9l-.8 2a2 2 0 0 1-3.1.9l-2.2-1.6h-5l-2.2 1.6a2 2 0 0 1-3.1-.9l-.8-2A5 5 0 0 1 7 8Z"/><path d="M8 11v4m-2-2h4m6-1h.01M18 14h.01"/>',palette:'<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7 1.5 1.5 0 0 1 1-2.8h2a3 3 0 0 0 3-3c0-4.7-4-8.5-9-8.5Z"/><path d="M7 10h.01M10 7h.01M15 7.5h.01M17 11h.01"/>',briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18m-11 0v2h4v-2"/>',star:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6Z"/>',flame:'<path d="M12 22c4 0 7-3 7-7 0-3-2-6-5-9 0 2-1 4-2 5 0-3-2-6-5-8 0 4-3 7-3 11 0 5 3 8 8 8Z"/>',trend:'<path d="m3 17 6-6 4 4 8-9M15 6h6v6"/>',heart:'<path d="M20.8 8.8c0 5-8.8 11-8.8 11S3.2 13.8 3.2 8.8a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2Z"/>',bookmark:'<path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4V4Z"/>',home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z"/>',compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z"/>',plus:'<path d="M12 4v16M4 12h16"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',moon:'<path d="M20 14A8.5 8.5 0 0 1 10 4 8.5 8.5 0 1 0 20 14Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m-14.2 0 1.4-1.4m11.4-11.4 1.4-1.4"/>',bolt:'<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>'};
 return '<svg class="nd-svg nd-svg-'+esc(name)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(p[name]||p.star)+'</svg>';
}
function ndCategoryIcon(slug){const key=String(slug||"").toLowerCase();if(/soft|app/.test(key))return "grid";if(/web/.test(key))return "globe";if(/education|digital|project|tool/.test(key))return "code";if(/game/.test(key))return "game";if(/design|art/.test(key))return "palette";if(/business|service/.test(key))return "briefcase";if(/music|audio/.test(key))return "trend";return "star";}
function ndHomeCategories(){
 const rows=state.categories&&state.categories.length?state.categories:fallbackCategories;
 const defs=[
  {parts:["technology-apps","software"],type:"software",icon:"grid",en:"Apps",pt:"Apps",color:"#168CFF"},
  {parts:["technology-apps","website"],type:"website",icon:"globe",en:"Websites",pt:"Websites",color:"#A14BFF"},
  {parts:["education-projects","education","digital","project"],type:"education_project",icon:"code",en:"Projects",pt:"Projetos",color:"#00D6A1"},
  {parts:["games-entertainment","game"],type:"game",icon:"game",en:"Games",pt:"Jogos",color:"#FF9A36"},
  {parts:["art-design","design","art"],type:"art_design",icon:"palette",en:"Design",pt:"Design",color:"#C052FF"},
  {parts:["products-businesses","business","service"],type:"business_service",icon:"briefcase",en:"Business",pt:"Negócios",color:"#11C8F3"}
 ];
 return defs.map(def=>{
  const row=rows.find(item=>def.parts.some(part=>String(item.slug||"").toLowerCase().includes(part)));
  if(!row)return null;
  return {category:row,type:def.type,icon:def.icon,label:document.documentElement.lang==="en"?def.en:def.pt,color:def.color};
 }).filter(Boolean);
}
function ndCompactMetric(value){const amount=Number(value)||0;try{return new Intl.NumberFormat(document.documentElement.lang==="en"?"en":"pt",{notation:"compact",maximumFractionDigits:1}).format(amount);}catch{return String(amount);}}
function navButton(index,label,glyph){
 const pages=["discover","categories","create","saved","profile"],active=state.page===pages[index]||(index===0&&["detail","creator-public","following","category","info","privacy","terms","community-guidelines","copyright"].includes(state.page))||(index===2&&["creator-setup","studio","editor"].includes(state.page)),icons=["home","grid","plus","bookmark","user"];
 return '<button type="button" class="nd-nav-item '+(active?"is-active ":"")+(index===2?"nd-nav-create":"")+'" data-action="tab" data-tab="'+index+'" '+(active?'aria-current="page"':"")+'><span class="nd-nav-icon">'+ndIcon(icons[index])+'</span><span class="nd-nav-label">'+label+'</span></button>';
}
function renderNav(wide){
 const home=navButton(0,t("start")||"Início","home"),explore='<button type="button" class="nd-nav-item" data-action="home-scroll" data-target="nd-featured"><span class="nd-nav-icon">'+ndIcon("compass")+'</span><span class="nd-nav-label">'+(document.documentElement.lang==="en"?"Explore":"Descobrir")+'</span></button>',create=navButton(2,t("create"),"plus"),saved=navButton(3,t("saved"),"bookmark"),profile=navButton(4,t("profile"),"user");
 if(!wide)return '<nav class="nd-bottom-nav" aria-label="'+(document.documentElement.lang==="en"?"Main navigation":"Navegação principal")+'">'+home+explore+create+saved+profile+'</nav>';
 return '<aside class="nd-sidebar"><div class="nd-sidebar-brand"><span class="nd-brand-mark">N</span><span><strong>Nexauren</strong><small>DISCOVER</small></span></div><span class="nd-sidebar-label">'+(document.documentElement.lang==="en"?"WORKSPACE":"ESPAÇO")+'</span><div class="nd-sidebar-links">'+home+'<button type="button" class="nd-nav-item" data-action="search"><span class="nd-nav-icon">'+ndIcon("search")+'</span><span class="nd-nav-label">'+t("search")+'</span></button>'+navButton(1,t("categories"),"grid")+create+saved+profile+'</div><div class="nd-sidebar-promo"><span>'+ndIcon("star")+'</span><strong>'+t("joinCommunity")+'</strong><p>'+t("followShareDiscover")+'</p><button type="button" data-action="creator-start">'+t("signIn")+' '+ndIcon("arrow")+'</button></div><div class="nd-sidebar-footer"><button type="button" data-action="theme">'+ndIcon(state.theme==="dark"?"sun":"moon")+'<span>'+t("appearance")+'</span></button></div></aside>';
}
function topbar(){
 const wide=innerWidth>760,desktop=innerWidth>=1120,standalone=["detail","category","info","privacy","terms","community-guidelines","copyright","creator-setup","studio","editor","admin"].includes(state.page);
 const localeOptions=SUPPORTED_LOCALES.map(locale=>'<option value="'+locale.code+'" '+(document.documentElement.lang===locale.code?"selected":"")+'>'+locale.label+'</option>').join("");
 const avatar=state.user?.photoURL||state.creator?.avatar_url||"",initials=(state.user?.displayName||state.creator?.public_name||"N").trim().slice(0,1).toUpperCase();
 const brand='<div class="nd-brand"><span class="nd-brand-mark">N</span><span class="nd-brand-copy"><strong>Nexauren</strong><small>'+(state.page==="studio"?"CREATOR":"DISCOVER")+'</small></span></div>';
 const search=["discover","category","categories","saved","profile"].includes(state.page)?(wide?'<button type="button" class="nd-search-trigger" data-action="search">'+ndIcon("search")+'<span>'+t("search")+'</span><kbd>Ctrl + K</kbd></button>':'<button type="button" class="nd-icon-button" aria-label="'+t("search")+'" data-action="search">'+ndIcon("search")+'</button>'):'<div class="nd-topbar-context">'+(state.page==="studio"?"Creator Studio":state.page==="editor"?t("newProject"):state.page==="category"?state.category:state.detail?.name||"Nexauren Discover")+'</div>';
 const notifications=["discover","category","categories","saved","profile"].includes(state.page)?'<button type="button" class="nd-icon-button nd-notification-button" data-action="notifications" aria-label="'+(document.documentElement.lang==="en"?"Notifications":"Notificações")+'">'+ndIcon("bell")+'</button>':"";
 const profile='<button type="button" class="nd-avatar-button" data-action="tab" data-tab="4" aria-label="'+t("profile")+'">'+(avatar?'<img src="'+esc(avatar)+'" alt="">':'<span>'+esc(initials)+'</span>')+'</button>';
 const back=state.page==="editor"?"studio":"back",backLabel=state.page==="editor"?(document.documentElement.lang==="en"?"Back to Creator Studio":"Voltar ao Creator Studio"):t("backDiscover");
 const locale='<select class="nd-locale-select" data-action="language" aria-label="Language" title="Language">'+localeOptions+'</select>';
 return '<header class="nd-topbar '+(desktop?"nd-topbar-desktop":"")+(standalone?" nd-topbar-standalone":"")+'">'+(desktop&&!standalone?"":brand)+search+'<div class="nd-topbar-actions">'+locale+'<button type="button" class="nd-icon-button nd-saver-button" title="'+t("dataSaver")+'" aria-label="'+t("dataSaver")+'" data-action="saver">'+ndIcon("bolt")+'</button><button type="button" class="nd-icon-button nd-theme-button" title="'+t("theme")+'" aria-label="'+t("theme")+'" data-action="theme">'+ndIcon(state.theme==="dark"?"sun":"moon")+'</button>'+notifications+profile+(standalone?'<button type="button" class="nd-back-button" data-action="'+back+'">'+backLabel+'</button>':"")+'</div></header>';
}
function card(x){
 const image=!state.dataSaver&&x.coverUrl?'<img class="creation-cover" src="'+esc(x.coverUrl)+'" alt="" loading="lazy" decoding="async">':"";
 const favored=x.is_favorited||state.saved.some(item=>item.id===x.id);
 return '<article class="creation-card" style="--card-gradient:'+gradient(x)+'">'+image+'<span class="creation-watermark">'+icon(x)+'</span><a class="card-open" href="/discovery/'+encodeURIComponent(x.slug)+'" data-action="open-item" data-id="'+esc(x.id)+'" data-slug="'+esc(x.slug)+'"><span class="card-top"><span class="glass-pill">'+esc(x.category)+'</span><span class="card-arrow">↗</span></span><span class="card-copy"><span class="card-icon">'+icon(x)+'</span><strong class="card-title">'+esc(x.name)+'</strong><span class="card-subtitle">'+esc(x.tagline)+'</span><span class="card-creator">'+(document.documentElement.lang==="en"?"by ":"por ")+esc(x.creator)+'</span></span></a><div class="card-reactions"><button class="reaction-button '+(x.is_liked?"active":"")+'" data-action="toggle-like" data-id="'+esc(x.id)+'" aria-label="'+(document.documentElement.lang==="en"?"Like":"Gostar")+'">♥ <span>'+Number(x.likes||0)+'</span></button><button class="reaction-button '+(favored?"active":"")+'" data-action="toggle-save" data-id="'+esc(x.id)+'" aria-label="'+t("saved")+'">♡</button></div></article>';
}
function cards(rows){return'<div class="creation-grid">'+rows.map(card).join("")+'</div>';}

function discoveryCard(x){
 const image=!state.dataSaver&&x.coverUrl?'<img class="discover-image" src="'+esc(x.coverUrl)+'" alt="" loading="lazy" decoding="async">':'<span class="discover-artwork-fallback">'+icon(x)+'</span>';
 const favored=x.is_favorited||state.saved.some(item=>item.id===x.id);
 return '<article class="discover-card" style="--card-gradient:'+gradient(x)+'"><a class="discover-card-open" href="/discovery/'+encodeURIComponent(x.slug)+'" data-action="open-item" data-id="'+esc(x.id)+'" data-slug="'+esc(x.slug)+'"><span class="discover-media">'+image+'<span class="discover-category">'+esc(x.category)+'</span><span class="discover-open-glyph">↗</span></span><span class="discover-card-body"><span class="discover-type">'+icon(x)+' <span>'+esc(x.item_type.replace(/_/g," "))+'</span></span><strong class="discover-title">'+esc(x.name)+'</strong><span class="discover-description">'+esc(x.tagline||x.description||t("recentSub"))+'</span><span class="discover-creator"><span class="discover-creator-avatar">'+(x.creatorAvatar?'<img src="'+esc(x.creatorAvatar)+'" alt="" loading="lazy">':esc((x.creator||"N").trim().slice(0,1).toUpperCase()))+'</span>'+(document.documentElement.lang==="en"?"by ":"por ")+esc(x.creator)+'</span></span></a><div class="discover-card-actions"><button class="reaction-button '+(x.is_liked?"active":"")+'" data-action="toggle-like" data-id="'+esc(x.id)+'" aria-label="'+(document.documentElement.lang==="en"?"Like":"Gostar")+'">♥ <span>'+Number(x.likes||0)+'</span></button><button class="reaction-button '+(favored?"active":"")+'" data-action="toggle-save" data-id="'+esc(x.id)+'" aria-label="'+t("saved")+'">♡</button></div></article>';
}
function discoverySection(title,subtitle,rows,extraClass="",action=""){
  if(!rows.length)return "";
  return '<section class="discover-section">'+
    '<div class="discover-section-heading">'+
      '<div><span class="discover-eyebrow">NEXAUREN DISCOVER</span><h2>'+esc(title)+'</h2><p>'+esc(subtitle)+'</p></div>'+
      (action||'<span class="discover-section-mark">✦</span>')+
    '</div>'+
    '<div class="discover-rail '+extraClass+'">'+rows.map(discoveryCard).join("")+'</div>'+
  '</section>';
}

function renderCreatorsRail(){
 const rows=state.creators.slice(0,3);if(!rows.length)return "";
 return '<section class="nd-home-section nd-creators-section" aria-labelledby="nd-creators-title"><div class="nd-section-heading"><div class="nd-section-heading-copy"><span class="nd-section-kicker">NEXAUREN COMMUNITY</span><h2 id="nd-creators-title">'+(document.documentElement.lang==="en"?"Creators to follow":"Criadores para seguir")+'</h2></div><button type="button" class="nd-view-all" data-action="refresh-creators">'+t("viewAll")+' '+ndIcon("arrow")+'</button></div><div class="nd-creators-grid">'+rows.map(creator=>{
  const handle=String(creator.handle||"").trim();
  const avatar=creator.avatar_url?'<img src="'+esc(creator.avatar_url)+'" alt="" loading="lazy" decoding="async">':'<span>'+esc((creator.public_name||"N").trim().slice(0,1).toUpperCase())+'</span>';
  return '<article class="nd-creator-card"><a class="nd-creator-profile-link" href="/creator/'+encodeURIComponent(handle)+'" data-action="creator-profile" data-handle="'+esc(handle)+'"><span class="nd-creator-avatar">'+avatar+'</span><span class="nd-creator-copy"><strong>'+esc(creator.public_name||"Creator")+'</strong><small>@'+esc(handle)+' · '+Number(creator.follower_count||0).toLocaleString()+'</small></span></a><button type="button" class="nd-follow-button '+(creator.is_following?"is-following":"")+'" data-action="follow-creator" data-handle="'+esc(handle)+'">'+(creator.is_following?t("following"):t("follow"))+'</button></article>';
 }).join("")+'</div></section>';
}
function catalogSkeleton(){
  return '<div class="discover-rail catalog-skeleton" aria-label="A carregar descobertas">'+Array.from({length:6},()=>'<article class="catalog-skeleton-card"><div class="skeleton-media"></div><div class="skeleton-content"><i class="skeleton-line short"></i><i class="skeleton-line"></i><i class="skeleton-line medium"></i><i class="skeleton-line tiny"></i></div></article>').join("")+'</div>';
}
function renderDiscover(){
 const english=document.documentElement.lang==="en",categories=ndHomeCategories();
 const popularSource=state.popularItems.length?state.popularItems:state.items.slice().sort((a,b)=>b.popularityScore-a.popularityScore);
 const featured=state.items.find(item=>item.featured)||popularSource[0]||state.items[0]||null;
 const trending=[],used=new Set(featured?[featured.id]:[]);
 for(const item of popularSource){if(!used.has(item.id)&&trending.length<3){trending.push(item);used.add(item.id);}}
 for(const item of state.items){if(!used.has(item.id)&&trending.length<3){trending.push(item);used.add(item.id);}}
 const latest=state.items.filter(item=>!used.has(item.id)).slice(0,4);
 const labels=english?{welcome:"Welcome to Nexauren Discover",explore:"Explore now",categories:"Popular categories",featured:"Featured discovery",trending:"Trending now",latest:"Latest discoveries",by:"by",save:"Save",empty:"Fresh discoveries are on the way.",description:"Discover apps, websites, creative projects and independent creators. Explore useful ideas and meet the people behind them."}:{welcome:"Bem-vindo ao Nexauren Discover",explore:"Explorar agora",categories:"Categorias populares",featured:"Descoberta em destaque",trending:"Em alta agora",latest:"Descobertas recentes",by:"por",save:"Guardar",empty:"Novas descobertas estarão disponíveis em breve.",description:"Descobre aplicações, websites, projetos criativos e criadores independentes. Explora ideias úteis e conhece quem está por trás delas."};
 document.title="Nexauren Discover | Discover. Create. Share.";
 const meta=document.querySelector('meta[name="description"]');if(meta)meta.content="Discover apps, websites, creative projects and independent creators. Explore useful ideas and meet the people behind them on Nexauren Discover.";
 const categoryMarkup=categories.map(item=>'<a class="nd-category-tile" href="/category/'+encodeURIComponent(item.category.slug)+'?type='+encodeURIComponent(item.type)+'" style="--nd-category-accent:'+item.color+'" data-action="category" data-category="'+esc(item.category.name)+'" data-item-type="'+esc(item.type)+'"><span class="nd-category-icon">'+ndIcon(item.icon)+'</span><span class="nd-category-label">'+esc(item.label)+'</span></a>').join("");
 const featuredMarkup=featured
  ?'<article class="nd-feature-card"><a class="nd-feature-open discover-card-open" href="/discovery/'+encodeURIComponent(featured.slug)+'" data-action="open-item" data-id="'+esc(featured.id)+'" data-slug="'+esc(featured.slug)+'"><span class="nd-feature-art">'+(featured.coverUrl&&!state.dataSaver?'<img src="'+esc(featured.coverUrl)+'" alt="" loading="eager" decoding="async">':'<span class="nd-feature-art-fallback" style="--nd-feature-gradient:'+gradient(featured)+'">'+ndIcon(ndCategoryIcon(featured.item_type))+'</span>')+'<span class="nd-feature-badge">'+ndIcon("star")+(english?"Featured":"Em destaque")+'</span></span><span class="nd-feature-copy"><span class="nd-feature-head"><span class="nd-feature-app-mark" style="--nd-feature-gradient:'+gradient(featured)+'">'+ndIcon(ndCategoryIcon(featured.item_type))+'</span><strong>'+esc(featured.name)+'</strong><span class="nd-feature-open-arrow">'+ndIcon("arrow")+'</span></span><span class="nd-feature-description">'+esc(featured.tagline||featured.description||labels.description)+'</span><span class="nd-feature-creator">'+(featured.creatorAvatar?'<img src="'+esc(featured.creatorAvatar)+'" alt="" loading="lazy">':'<span>'+esc((featured.creator||"N").trim().slice(0,1).toUpperCase())+'</span>')+'<span>'+labels.by+' '+esc(featured.creator)+'</span></span></span></a><div class="nd-feature-actions"><button type="button" class="nd-metric-action '+(featured.is_liked?"is-active":"")+'" data-action="toggle-like" data-id="'+esc(featured.id)+'" aria-label="'+(english?"Like":"Gostar")+'">'+ndIcon("heart")+'<span>'+ndCompactMetric(featured.likes)+'</span></button><button type="button" class="nd-metric-action '+((featured.is_favorited||state.saved.some(item=>item.id===featured.id))?"is-active":"")+'" data-action="toggle-save" data-id="'+esc(featured.id)+'" aria-label="'+t("saved")+'">'+ndIcon("bookmark")+'<span>'+labels.save+'</span></button></div></article>'
  :state.loading?'<div class="nd-feature-skeleton"><span></span><span><i></i><i></i><i></i></span></div>':panel(t("noDiscoveries"),t("categoryWaiting"),"✦");
 const trendingMarkup=trending.length
  ?'<div class="nd-trending-grid">'+trending.map((item,index)=>{
    const cover=item.coverUrl&&!state.dataSaver?'<img src="'+esc(item.coverUrl)+'" alt="" loading="lazy" decoding="async">':'<span class="nd-trend-fallback" style="--nd-feature-gradient:'+gradient(item)+'">'+ndIcon(ndCategoryIcon(item.item_type))+'</span>';
    return '<article class="nd-trend-card"><a class="nd-trend-open discover-card-open" href="/discovery/'+encodeURIComponent(item.slug)+'" data-action="open-item" data-id="'+esc(item.id)+'" data-slug="'+esc(item.slug)+'"><span class="nd-trend-rank">'+(index+1)+'</span><span class="nd-trend-cover">'+cover+'</span><span class="nd-trend-copy"><strong>'+esc(item.name)+'</strong><small>'+esc(item.category)+'</small><span class="nd-trend-likes">'+ndIcon("heart")+' '+ndCompactMetric(item.likes)+'</span></span></a></article>';
  }).join("")+'</div>'
  :state.loading?'<div class="nd-trending-skeleton"><i></i><i></i><i></i></div>':'<div class="nd-empty-inline">'+labels.empty+'</div>';
 const latestMarkup=latest.length
  ?'<div class="nd-latest-grid">'+latest.map(item=>'<article class="nd-latest-card"><a class="nd-latest-open discover-card-open" href="/discovery/'+encodeURIComponent(item.slug)+'" data-action="open-item" data-id="'+esc(item.id)+'" data-slug="'+esc(item.slug)+'"><span class="nd-latest-cover">'+(item.coverUrl&&!state.dataSaver?'<img src="'+esc(item.coverUrl)+'" alt="" loading="lazy" decoding="async">':'<span style="--nd-feature-gradient:'+gradient(item)+'">'+ndIcon(ndCategoryIcon(item.item_type))+'</span>')+'</span><span class="nd-latest-copy"><small>'+esc(item.category)+'</small><strong>'+esc(item.name)+'</strong><span>'+esc(item.tagline||item.description||"")+'</span><em>'+labels.by+' '+esc(item.creator)+'</em></span></a></article>').join("")+'</div>'
  :"";
 const hero='<section class="nd-hero" aria-labelledby="nd-hero-title"><div class="nd-hero-copy"><span class="nd-hero-pill"><span class="nd-hero-pill-star">'+ndIcon("star")+'</span>'+labels.welcome+'</span><h1 id="nd-hero-title"><span>Discover.</span><span class="nd-hero-gradient">Create. Share.</span></h1><p>'+labels.description+'</p><button type="button" class="nd-hero-cta" data-action="home-scroll" data-target="nd-featured">'+labels.explore+' '+ndIcon("arrow")+'</button></div><img class="nd-hero-art" src="/images/discover-rocket.svg" alt="" loading="eager" decoding="async"><span class="nd-hero-glow" aria-hidden="true"></span></section>';
 const viewCategories='<button type="button" class="nd-view-all" data-action="tab" data-tab="1">'+t("viewAll")+' '+ndIcon("arrow")+'</button>';
 const viewFeatured='<button type="button" class="nd-view-all" data-action="feed-mode" data-mode="featured">'+t("viewAll")+' '+ndIcon("arrow")+'</button>';
 const viewTrending='<button type="button" class="nd-view-all" data-action="feed-mode" data-mode="popular">'+t("viewAll")+' '+ndIcon("arrow")+'</button>';
 const viewLatest='<button type="button" class="nd-view-all" data-action="feed-mode" data-mode="newest">'+t("viewAll")+' '+ndIcon("arrow")+'</button>';
 const errorMarkup=state.error&&!state.items.length?'<div class="nd-home-error">'+panel(t("discoverLoadFailed"),state.error,"☁")+'<button type="button" class="outline-button" data-action="retry">'+t("tryAgain")+'</button></div>':"";
 return '<div class="nd-home">'+hero+
  '<section class="nd-home-section nd-categories-section" aria-labelledby="nd-categories-title"><div class="nd-section-heading"><div class="nd-section-heading-copy"><span class="nd-section-kicker">'+(english?"EXPLORE BY INTEREST":"EXPLORA POR INTERESSE")+'</span><h2 id="nd-categories-title"><span class="nd-heading-flame">'+ndIcon("flame")+'</span>'+labels.categories+'</h2></div>'+viewCategories+'</div><div class="nd-category-grid">'+categoryMarkup+'</div></section>'+
  '<section class="nd-home-section" id="nd-featured" aria-labelledby="nd-featured-title"><div class="nd-section-heading"><div class="nd-section-heading-copy"><span class="nd-section-kicker">NEXAUREN DISCOVER</span><h2 id="nd-featured-title"><span class="nd-heading-star">'+ndIcon("star")+'</span>'+labels.featured+'</h2></div>'+viewFeatured+'</div>'+featuredMarkup+'</section>'+
  '<section class="nd-home-section" id="nd-trending" aria-labelledby="nd-trending-title"><div class="nd-section-heading"><div class="nd-section-heading-copy"><span class="nd-section-kicker">NEXAUREN DISCOVER</span><h2 id="nd-trending-title"><span class="nd-heading-trend">'+ndIcon("trend")+'</span>'+labels.trending+'</h2></div>'+viewTrending+'</div>'+trendingMarkup+'</section>'+
  (latestMarkup?'<section class="nd-home-section" id="nd-latest" aria-labelledby="nd-latest-title"><div class="nd-section-heading"><div class="nd-section-heading-copy"><span class="nd-section-kicker">NEXAUREN DISCOVER</span><h2 id="nd-latest-title">'+ndIcon("bolt")+' '+labels.latest+'</h2></div>'+viewLatest+'</div>'+latestMarkup+'</section>':"")+
  renderCreatorsRail()+errorMarkup+
  (state.hasMore?'<div class="nd-load-more"><button type="button" class="nd-load-more-button" data-action="more" '+(state.loadingMore?"disabled":"")+'>'+(state.loadingMore?t("loadingMore"):t("loadMoreDiscoveries"))+'</button></div>':"")+
  '<footer class="nd-home-footer">NEXAUREN DISCOVER · DISCOVER. CREATE. SHARE.</footer></div>';
}
function renderCategories(){
  const rows=(state.categories.length?state.categories:fallbackCategories).filter(category=>category.name!=="Todos");
  const glyphs={software:"▣",website:"⌘",game:"◈",education:"✦",digital:"◇",design:"✧",music:"♫",services:"▤",applications:"▣",tools:"⌁",books:"▤",video:"▶"};
  const colors=["#7545EA","#0B9EC9","#0D9188","#DB4DAD","#466DD4","#B56B2A"];
  return '<section class="page-intro"><span class="eyebrow">NEXAUREN DISCOVER</span><h1 class="page-title">'+t("categoriesTitle")+'</h1><p class="page-subtitle">'+t("categoriesSub")+'</p></section><div class="category-grid category-grid-premium">'+rows.map((category,index)=>{
    const key=String(category.slug||category.id||"").toLowerCase();
    return '<a class="category-card" href="/category/'+encodeURIComponent(category.slug)+'" data-action="category" data-category="'+esc(category.name)+'"><span class="category-icon" style="--category-color:'+colors[index%colors.length]+'">'+(glyphs[key]||"✧")+'</span><span class="category-card-title">'+esc(category.name)+'</span><span class="category-card-subtitle">'+t("exploreCreations")+' <span>↗</span></span></a>';
  }).join("")+'</div>';
}

function renderCategory(){
  const english=document.documentElement.lang==="en";
  const slug=directCategorySlug()||state.categories.find(item=>item.name===state.category)?.slug||"";
  const category=state.categories.find(item=>item.name===state.category)||state.categories.find(item=>item.slug===slug)||null;
  const name=category?.name||(state.category!=="Todos"?state.category:slug.replace(/-/g," "));
  const description=category?.description||(english?"Explore projects and discoveries shared in this category.":"Explora projetos e descobertas partilhados nesta categoria.");
  const accents={"technology-apps":"#168CFF","software":"#168CFF","website":"#A14BFF","education-projects":"#00B995","education":"#00B995","games-entertainment":"#FF9A36","game":"#FF9A36","art-design":"#C052FF","design":"#C052FF","products-businesses":"#11C8F3","business":"#11C8F3"};
  const accent=accents[slug]||"#6F72FF";
  const iconName=ndCategoryIcon(slug||state.itemType);
  const count=state.items.length;
  const resultHeading=english?"Discoveries in this category":"Descobertas nesta categoria";
  let results="";
  if(state.loading&&!count){
    results=loading(english?"Loading category discoveries…":"A carregar descobertas da categoria…");
  }else if(state.error&&!count){
    results=panel(english?"Could not load this category":"Não foi possível carregar esta categoria",state.error,"☁")+'<div class="nd-category-retry"><button type="button" class="outline-button" data-action="retry">'+(english?"Try again":"Tentar novamente")+'</button></div>';
  }else if(!count){
    results=panel(english?"No published discoveries yet":"Ainda não existem descobertas nesta categoria",english?"New projects will appear here when they are approved.":"Novos projetos aparecerão aqui quando forem aprovados.","✦");
  }else{
    results='<div class="nd-category-results-grid">'+state.items.map(discoveryCard).join("")+'</div>';
  }
  const more=state.hasMore?'<div class="nd-category-load-more"><button type="button" class="nd-load-more-button" data-action="more" '+(state.loadingMore?"disabled":"")+'>'+(state.loadingMore?(english?"Loading…":"A carregar…"):(english?"Load more":"Carregar mais"))+'</button></div>':"";
  return '<div class="nd-category-page"><section class="nd-category-hero" style="--nd-category-accent:'+accent+'"><div class="nd-category-hero-copy"><span class="nd-category-kicker">'+(english?"EXPLORE CATEGORY":"EXPLORAR CATEGORIA")+'</span><h1>'+esc(name||(english?"Category":"Categoria"))+'</h1><p>'+esc(description)+'</p><div class="nd-category-meta"><span>'+count.toLocaleString()+' '+(english?"discoveries":"descobertas")+'</span>'+(state.itemType?'<span>'+esc(state.itemType.replace(/_/g," "))+'</span>':"")+'</div></div><div class="nd-category-icon-bubble">'+ndIcon(iconName)+'</div></section><section class="nd-category-results"><div class="nd-category-results-heading"><div><span class="nd-section-kicker">NEXAUREN DISCOVER</span><h2>'+resultHeading+'</h2></div><span class="nd-category-results-count">'+count.toLocaleString()+'</span></div>'+results+more+'</section></div>';
}
function renderCreate(){
  const features=[
    ["▧",t("coverGallery"),t("coverGallerySub")],
    ["▤",t("descriptionDetails"),t("descriptionDetailsSub")],
    ["↗",t("linksFiles"),t("linksFilesSub")],
    ["◇",t("categoriesTags"),t("categoriesTagsSub")]
  ];
  return '<section class="create-page"><div class="create-mark">＋</div><h1 class="page-title">'+t("createTitle")+'</h1><p class="create-intro">'+t("createIntro")+'</p><div class="section-heading"><span class="section-accent"></span><div><h2>'+t("createIncludes")+'</h2><p>'+t("createIncludesSub")+'</p></div></div><div class="feature-list">'+features.map((feature,index)=>'<article class="feature-tile"><span class="feature-icon">'+feature[0]+'</span><span class="feature-copy"><strong>'+feature[1]+'</strong><small>'+feature[2]+'</small></span><span class="feature-number">0'+(index+1)+'</span></article>').join("")+'</div><button class="primary-button create-cta" data-action="creator-start">↗ '+t("createProfileCta")+'</button><p class="create-footnote">'+t("sameLogin")+'</p></section>';
}
function renderSaved(){
  if(!state.user)return '<section class="page-intro"><span class="eyebrow">NEXAUREN DISCOVER</span><h1 class="page-title">'+t("savedPage")+'</h1><p class="page-subtitle">'+t("savedIntro")+'</p></section>'+panel(t("signInToSave"),t("savedAccountOnly"),"♡")+'<div class="empty-action"><button class="primary-button" data-action="auth">'+t("signIn")+'</button></div>';
  if(!state.user.emailVerified)return panel(t("verifyEmail"),t("savedNeedsVerification"));
  if(state.savedLoading)return loading(t("loadingSaved"));
  const content=state.saved.length?'<div class="saved-list">'+state.saved.map(item=>'<button class="saved-row" data-action="open-item" data-id="'+esc(item.id)+'"><span class="saved-icon" style="--card-gradient:'+gradient(item)+'">'+icon(item)+'</span><span class="saved-copy"><strong>'+esc(item.name)+'</strong><small>'+esc(item.category)+' · '+esc(item.creator)+'</small></span><span class="saved-arrow">›</span></button>').join("")+'</div>':panel(t("nothingSaved"),t("saveInstruction"),"♡");
  return '<section class="page-intro"><span class="eyebrow">NEXAUREN DISCOVER</span><h1 class="page-title">'+t("savedPage")+'</h1><p class="page-subtitle">'+t("savedIntro")+'</p></section>'+content;
}

function renderFollowing(){
  const creators=state.followingCreators||[];
  const content=creators.length?'<div class="following-grid">'+creators.map(creator=>'<article class="following-card"><div class="following-avatar">'+(creator.avatar_url?'<img src="'+esc(creator.avatar_url)+'" alt="">':esc((creator.public_name||"N").trim().slice(0,1).toUpperCase()))+'</div><div class="following-copy"><strong>'+esc(creator.public_name||"Creator")+'</strong><small>@'+esc(creator.handle||"")+'</small><span>'+esc(creator.headline||"Nexauren Creator")+'</span><small>'+Number(creator.published_count||0)+' '+t("projects").toLowerCase()+' · '+Number(creator.follower_count||0)+' '+t("followers").toLowerCase()+'</small></div><a class="outline-button" href="/creator/'+encodeURIComponent(creator.handle||"")+'" data-action="creator-profile" data-handle="'+esc(creator.handle||"")+'">'+t("viewCreatorProfile")+'</a></article>').join("")+'</div>':panel(t("noFollowing"),t("followingHint"),"♟");
  return '<section class="page-intro"><span class="eyebrow">NEXAUREN DISCOVER</span><h1 class="page-title">'+t("followingTitle")+'</h1><p class="page-subtitle">'+t("followingSub")+'</p></section>'+(state.followingLoading?loading(t("loadingFollowing")):content)+(state.followingHasMore?'<div class="discover-more-wrap"><button class="outline-button" data-action="following-more">'+t("loadMoreFollowing")+'</button></div>':"");
}

function renderPublicCreator(){
  if(state.publicCreatorLoading)return loading(document.documentElement.lang==="en"?"Opening creator profile...":"A abrir o perfil do criador...");
  const creator=state.publicCreator;
  if(!creator)return panel(t("creatorNotFound"),t("creatorNotFoundSub"),"♟")+'<button class="outline-button" data-action="back">'+t("backDiscover")+'</button>';
  document.title=creator.public_name+" | Nexauren Discover";
  const profileDescription=document.querySelector('meta[name="description"]');if(profileDescription)profileDescription.content=(creator.headline||t("creatorProfile"))+". "+t("creatorProjectsSub");
  const canonical=document.querySelector('link[rel="canonical"]');if(canonical)canonical.href="https://discover.nexaurenstory.com/creator/"+encodeURIComponent(creator.handle);
  const items=Array.isArray(creator.discoveries)?creator.discoveries:[];
  const own=state.creator?.handle===creator.handle;
  const links=Object.entries(creator.social_links||{}).map(([key,url])=>'<a class="creator-social-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(key)+'</a>').join("");
  return '<button class="outline-button detail-back" data-action="back">← '+t("backDiscover")+'</button><section class="public-creator-hero"><div class="public-creator-avatar">'+(creator.avatar_url?'<img src="'+esc(creator.avatar_url)+'" alt="">':esc((creator.public_name||"N").slice(0,1).toUpperCase()))+'</div><div class="public-creator-copy"><span class="eyebrow">'+t("creatorProfile").toUpperCase()+'</span><h1>'+esc(creator.public_name)+'</h1><p>@'+esc(creator.handle)+' · '+esc(creator.headline||t("independentCreator"))+'</p><div class="public-creator-stats"><span><strong>'+Number(creator.published_count||0)+'</strong> '+t("projects").toLowerCase()+'</span><span><strong>'+Number(creator.follower_count||0)+'</strong> '+t("followers").toLowerCase()+'</span></div></div>'+(own?'<button class="outline-button" data-action="studio">'+t("openStudio")+'</button>':state.user?.emailVerified?'<button class="primary-button" data-action="follow-creator" data-handle="'+esc(creator.handle)+'">'+(creator.is_following?t("followingCreator"):t("followCreator"))+'</button>':'<button class="primary-button" data-action="auth">'+t("followCreator")+'</button>')+'</section>'+
    (creator.biography?'<section class="public-creator-bio"><h2>'+t("aboutCreator")+'</h2><p>'+esc(creator.biography).replace(/\n/g,"<br>")+'</p></section>':"")+
    (creator.expertise?.length?'<div class="detail-tags">'+creator.expertise.map(item=>'<span class="chip">'+esc(item)+'</span>').join("")+'</div>':"")+
    (links?'<div class="creator-social-links">'+links+'</div>':"")+
    '<div class="discover-section-heading"><div><span class="discover-eyebrow">'+t("publishedWork")+'</span><h2>'+t("creatorProjects")+' '+esc(creator.public_name)+'</h2><p>'+t("creatorProjectsSub")+'</p></div></div>'+
    (items.length?cards(items.map(item=>mapCreation({id:item.id,data:()=>item}))):panel(t("noCreatorProjects"),t("creatorProjectsSub"),"✦"));
}
function renderProfile(){
  if(!state.user){
    return '<section class="account-welcome"><div class="account-welcome-mark">N</div><span class="eyebrow">NEXAUREN DISCOVER</span><h1>'+t("accountActivityTitle")+'</h1><p>'+t("accountActivitySub")+'</p><button class="primary-button account-main-action" data-action="auth">↗ '+t("signIn")+'</button><p class="account-footnote">'+t("sameLogin")+'</p><button class="text-button" data-action="info">'+(document.documentElement.lang==="en"?"About and help":"Sobre e ajuda")+'</button></section>';
  }
  if(state.accountLoading)return loading(document.documentElement.lang==="en"?"Loading your account...":"A carregar a tua conta...");
  const user=state.user,name=user.displayName||"Nexauren user";
  if(!user.emailVerified){
    return '<section class="account-shell"><div class="account-hero"><div class="avatar account-avatar">'+esc(name.charAt(0).toUpperCase())+'</div><div><h1>'+esc(name)+'</h1><p>'+esc(user.email||"")+'</p></div></div><div class="account-section"><span class="eyebrow">ACCOUNT SECURITY</span><h2>'+t("confirmEmail")+'</h2><p>'+t("confirmEmailSub")+'</p><div class="form-actions"><button class="primary-button" data-action="resend-verification">'+t("resendEmail")+'</button><button class="outline-button" data-action="refresh-verification">'+t("alreadyConfirmed")+'</button></div></div><button class="outline-button account-signout" data-action="logout">'+t("accountSignOut")+'</button></section>';
  }
  const creator=state.creator,stats=state.userSummary||{};
  const creatorCard=creator
    ? '<article class="account-info-tile"><span class="account-info-icon">✦</span><div class="account-info-copy"><strong>'+t("creatorStudio")+'</strong><small>@'+esc(creator.handle||"")+' · '+esc(creator.public_name||name)+'</small></div><button class="outline-button" data-action="studio">'+t("openStudio")+'</button></article>'
    : '<article class="account-info-tile"><span class="account-info-icon">＋</span><div class="account-info-copy"><strong>'+t("presentWork")+'</strong><small>'+t("activateCreatorSub")+'</small></div><button class="primary-button" data-action="creator-start">'+t("activateCreator")+'</button></article>';
  const pushCard=messagingVapidKey
    ? '<section class="account-push-card"><div><span class="eyebrow">NAVEGADOR</span><strong>Notificações do Discover</strong><small>'+ (state.pushEnabled?"Este navegador está inscrito.":"Recebe avisos quando houver novidades importantes.") +'</small></div><button class="outline-button" data-action="enable-push">'+(state.pushEnabled?"Atualizar inscrição":"Ativar notificações")+'</button></section>'
    : "";
  const stat=(value,label,glyph)=>'<div class="personal-stat"><span>'+glyph+'</span><strong>'+Number(value||0).toLocaleString()+'</strong><small>'+label+'</small></div>';
  return '<section class="account-shell"><div class="account-hero"><div class="avatar account-avatar">'+esc(name.charAt(0).toUpperCase())+'</div><div class="account-hero-copy"><span class="eyebrow">'+t("accountSpace")+'</span><h1>'+t("accountGreeting")+', '+esc(name)+'</h1><p>'+esc(user.email||"")+'</p></div><span class="verified-mark" title="✓">✓</span></div>'+
    '<div class="personal-dashboard-heading"><div><span class="eyebrow">'+t("accountActivity")+'</span><h2>'+t("accountActivityTitle")+'</h2><p>'+t("accountActivitySub")+'</p></div><button class="outline-button" data-action="refresh-account">↻ '+t("refresh")+'</button></div>'+
    '<div class="personal-stats-grid">'+stat(stats.saved,t("savedLabel"),"♡")+stat(stats.following,t("followingLabel"),"♟")+stat(stats.likes,t("likesLabel"),"♥")+stat(stats.comments,t("commentsLabel"),"▤")+stat(stats.reviews,t("reviewsLabel"),"★")+'</div>'+
    '<div class="personal-action-grid"><button class="personal-action-card" data-action="saved"><span>♡</span><strong>'+t("yourCollection")+'</strong><small>'+t("reviewSaved")+'</small><b>'+t("viewCollection")+' ↗</b></button><button class="personal-action-card" data-action="discover-following"><span>♟</span><strong>'+t("creatorsFollowed")+'</strong><small>'+t("discoverPeople")+'</small><b>'+t("viewCreators")+' ↗</b></button></div>'+
    '<div class="section-heading"><span class="section-accent"></span><div><h2>'+t("creatorSpace")+'</h2><p>'+t("creatorSpaceSub")+'</p></div></div>'+creatorCard+
    pushCard+'<div class="account-bottom"><button class="outline-button" data-action="info">'+(document.documentElement.lang==="en"?"About and help":"Sobre e ajuda")+'</button><button class="outline-button" data-action="logout">'+t("accountSignOut")+'</button></div></section>';
}
function renderDetail(){
  if(state.detailLoading)return loading(document.documentElement.lang==="en"?"Opening discovery...":"A abrir descoberta...");
  const item=state.detail;
  if(!item){
    const message=state.detailError||t("detailUnavailableSub");
    const action=state.detailSlug
      ? '<button class="primary-button" data-action="retry-detail" data-slug="'+esc(state.detailSlug)+'">'+t("tryAgain")+' ↻</button>'
      : '<button class="outline-button" data-action="back">'+t("detailBack")+'</button>';
    return panel(t("detailUnavailable"),message,"⌕")+action;
  }
  const media=(Array.isArray(item.media)?item.media:[]).filter(entry=>entry&&(entry.url||entry.asset_url)&&["cover","logo"].includes(entry.media_role||entry.role)).sort((a,b)=>Number(a.position||0)-Number(b.position||0));
  const coverMedia=media[0]||null;
  const coverUrl=item.coverUrl||coverMedia?.asset_url||coverMedia?.url||"";
  const tags=(item.tags||[]).map(tag=>'<span class="chip">'+esc(tag)+'</span>').join("");
  const description=esc(item.longDescription||item.description||item.tagline).replace(/\n/g,"<br>");
  const saved=item.is_favorited||state.saved.some(entry=>entry.id===item.id);
  const seoTitle=item.seo?.title||item.details?.seo_title||item.name;
  const seoDescription=item.seo?.description||item.details?.seo_description||item.description||"";
  const seoImage=coverUrl;
  document.title=seoTitle+" | Nexauren Discover";
  const metaDescription=document.querySelector('meta[name="description"]');
  if(metaDescription)metaDescription.content=seoDescription;
  const syncMeta=(selector,value)=>{
    const meta=document.querySelector(selector);
    if(meta&&value)meta.setAttribute("content",value);
  };
  syncMeta('meta[property="og:title"]',seoTitle);
  syncMeta('meta[property="og:description"]',seoDescription);
  syncMeta('meta[property="og:url"]',location.origin+location.pathname);
  syncMeta('meta[property="og:locale"]',(document.documentElement.lang||"en").replace("-","_"));
  syncMeta('meta[property="og:image"]',seoImage);
  syncMeta('meta[name="twitter:title"]',seoTitle);
  syncMeta('meta[name="twitter:description"]',seoDescription);
  syncMeta('meta[name="twitter:image"]',seoImage);
  const canonical=document.querySelector('link[rel="canonical"]');
  if(canonical)canonical.href=location.origin+location.pathname;
  const ratings=item.ratings||{count:0,average:null,distribution:[]};
  const average=ratings.average==null?"—":Number(ratings.average).toFixed(1).replace(".",",");
  const count=Number(ratings.count||0),distribution=Array.isArray(ratings.distribution)?ratings.distribution:[];
  const reviewCards=(item.reviews||[]).length?(item.reviews||[]).map(review=>{
    const date=review.created_at?new Date(review.created_at).toLocaleDateString(document.documentElement.lang||"pt",{day:"2-digit",month:"short",year:"numeric"}):"";
    const score=Math.max(0,Math.min(5,Number(review.rating||0)));
    return '<article class="detail-review-card"><div class="detail-review-head"><div class="review-avatar">'+esc((review.reviewer_name||"C").trim().slice(0,1).toUpperCase())+'</div><div><strong>'+esc(review.reviewer_name||"Creator")+'</strong><small>'+(review.reviewer_handle?"@"+esc(review.reviewer_handle)+" · ":"")+esc(date)+'</small></div><span class="review-stars" aria-label="'+score+' out of 5">'+"★".repeat(score)+'</span><small class="review-score">'+score+'/5</small></div><p>'+esc(review.review_text||"")+'</p></article>';
  }).join(""):panel(t("noWrittenReviews"),t("beFirstReview"),"✦");
  const reviewForm=!state.user||!state.user.emailVerified
    ? '<div class="review-signin"><p>'+t("signInToReview")+'</p><button class="outline-button" data-action="auth">'+t("signIn")+'</button></div>'
    : (state.creator?.handle&&item.creatorHandle==="@"+state.creator.handle
      ? '<div class="review-signin"><p>'+t("cannotReviewOwn")+'</p></div>'
      : '<form class="review-form" data-form="review"><label for="review-rating">'+t("yourRating")+'</label><select id="review-rating" name="rating" required><option value="5">★★★★★ · '+t("excellent")+'</option><option value="4">★★★★☆ · '+t("veryGood")+'</option><option value="3">★★★☆☆ · '+t("good")+'</option><option value="2">★★☆☆☆ · '+t("fair")+'</option><option value="1">★☆☆☆☆ · '+t("weak")+'</option></select><label for="review-text">'+t("writeReview")+'</label><textarea id="review-text" name="review_text" rows="3" maxlength="1600" placeholder="'+t("reviewPlaceholder")+'"></textarea><button class="primary-button" type="submit">'+t("publishReview")+'</button></form>');
  const privateDetailKeys=new Set(["primary_action_label","primary_action_type","seo_title","seo_description","seo_keywords","seo_title_en","seo_description_en","seo_keywords_en","social_image_url","social_image_alt_en","cover_image_url"]);
  const details=Object.entries(item.details||{}).filter(([key,value])=>!privateDetailKeys.has(key)&&value!==null&&value!==undefined&&value!==""&&!(Array.isArray(value)&&!value.length));
  const detailInfo=details.length?'<section class="detail-info-panel"><div class="detail-section-heading"><div><span class="discover-eyebrow">'+t("details").toUpperCase()+'</span><h2>'+t("projectInformation")+'</h2></div></div><div class="detail-info-grid">'+details.map(([key,value])=>{
    const meta=schemaFieldMeta(key);
    const label=meta?localeText(meta.label,key.replace(/[_-]/g," ")):key.replace(/[_-]/g," ");
    return '<div><small>'+esc(label)+'</small><strong>'+esc(schemaValueLabel(key,value))+'</strong></div>';
  }).join("")+'</div></section>':"";
  const ratingPanel='<section class="detail-info-panel detail-ratings"><div class="detail-section-heading"><div><span class="discover-eyebrow">'+t("community")+'</span><h2>'+t("ratingsReviews")+'</h2></div></div><div class="rating-layout"><div class="rating-total"><strong>'+average+'</strong><span class="review-stars">★★★★★</span><small>'+count+' '+(count===1?t("rating"):t("ratings"))+'</small></div><div class="rating-bars">'+[5,4,3,2,1].map(star=>{const entry=distribution.find(row=>Number(row.rating)===star);const value=Number(entry?.count||0);const width=count?Math.round(value/count*100):0;return '<div class="rating-bar-row"><span>'+star+'</span><span class="rating-bar-track"><span style="width:'+width+'%"></span></span><small>'+value+'</small></div>';}).join("")+'</div></div><div class="detail-review-list">'+reviewCards+'</div><div class="detail-review-compose"><h3>'+t("yourRating")+'</h3>'+reviewForm+'</div></section>';
  const requestedLabel=DISCOVERY_LOCALES.find(locale=>locale.code===document.documentElement.lang)?.label||document.documentElement.lang||"English";
  const sourceLabel=DISCOVERY_LOCALES.find(locale=>locale.code===item.sourceLocale)?.label||item.sourceLocale||"English";
  const localeNoticeMessages={
    pt:"Esta descoberta está disponível em {source}. O criador ainda não adicionou uma versão completa em {requested}.",
    en:"This discovery is currently available in {source}. The creator has not added a complete {requested} version yet.",
    es:"Esta publicación está disponible en {source}. El creador todavía no ha añadido una versión completa en {requested}.",
    fr:"Cette découverte est actuellement disponible en {source}. Le créateur n’a pas encore ajouté de version complète en {requested}.",
    "zh-Hans":"此发现目前提供 {source} 版本。创作者尚未添加完整的 {requested} 版本。",
    hi:"यह खोज अभी {source} में उपलब्ध है। निर्माता ने अभी तक {requested} का पूरा संस्करण नहीं जोड़ा है।",
    ar:"هذا الاكتشاف متاح حاليًا باللغة {source}. لم يضف المنشئ بعد نسخة كاملة باللغة {requested}.",
    bn:"এই আবিষ্কারটি বর্তমানে {source} ভাষায় উপলব্ধ। নির্মাতা এখনও {requested} ভাষায় সম্পূর্ণ সংস্করণ যোগ করেননি。",
    id:"Temuan ini saat ini tersedia dalam {source}. Kreator belum menambahkan versi lengkap dalam {requested}.",
    ur:"یہ دریافت فی الحال {source} میں دستیاب ہے۔ تخلیق کار نے ابھی تک {requested} کا مکمل ورژن شامل نہیں کیا۔"
  };
  const localeNoticeText=(localeNoticeMessages[document.documentElement.lang]||localeNoticeMessages.en)
    .replace("{source}",sourceLabel).replace("{requested}",requestedLabel);
  const localeNotice=item.translationAvailable===false
    ? '<div class="discovery-language-notice" role="status">'+esc(localeNoticeText)+'</div>'
    : "";
  const projectType=t("projectType"+item.item_type)||item.item_type.replace(/_/g," ");
  const mainUrl=item.primaryUrl||(item.links||[])[0]?.url||"";
  const mainLink=(item.links||[]).find(link=>link.url===mainUrl)||((item.links||[])[0]||{});
  const mainActionType=item.details?.primary_action_type||mainLink.type||(
    item.item_type==="music_audio"?"stream":item.item_type==="video_film"?"watch":
    item.item_type==="book_writing"?"read":item.item_type==="software"?"install":
    item.item_type==="game"?"install":"website");
  const mainActionLabel=item.details?.primary_action_label||mainLink.label||editorDefaultAction(mainActionType,item.item_type);
  const otherLinks=(item.links||[]).filter(link=>link&&link.url&&link.url!==mainUrl);
  const secondaryLinks=otherLinks.map(link=>'<a class="outline-button detail-secondary-link" data-action="track-outbound" data-slug="'+esc(item.slug)+'" href="'+esc(link.url)+'" target="_blank" rel="noopener noreferrer">'+esc(link.label||editorDefaultAction(link.type||"other",item.item_type))+' ↗</a>').join("");
  return '<button class="outline-button detail-back" data-action="back">← '+t("detailBack")+'</button>'+localeNotice+
    '<section class="detail-app-header"><div class="detail-app-icon" style="--card-gradient:'+gradient(item)+'">'+(coverUrl&&!state.dataSaver?'<img src="'+esc(coverUrl)+'" alt="">':'<span>'+icon(item)+'</span>')+'</div><div class="detail-app-copy"><span class="discover-eyebrow">'+esc(item.category||"NEXAUREN DISCOVER")+'</span><h1>'+esc(item.name)+'</h1><p>'+esc(item.creator)+(item.creatorHandle?" · "+esc(item.creatorHandle):"")+'</p><small>'+esc(projectType)+'</small>'+'</div></section>'+
    '<div class="detail-stat-strip"><div><strong>'+average+'</strong><span>★</span><small>'+count+' '+t("ratings")+'</small></div><i></i><div><strong>'+Number(item.likes||0)+'</strong><span>♥</span><small>'+t("likesMetric")+'</small></div><i></i><div><strong>'+esc(item.category||"—")+'</strong><span>▦</span><small>'+t("mainCategory")+'</small></div></div>'+
    '<div class="detail-actions">'+(mainUrl?'<a class="primary-button detail-primary-action" data-action="track-outbound" data-slug="'+esc(item.slug)+'" data-event="'+(mainActionType==="install"?"install":mainActionType==="download"?"download":"outbound_click")+'" href="'+esc(mainUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(mainActionLabel)+' ↗</a>':'<span class="outline-button" aria-disabled="true">'+t("unavailableLink")+'</span>')+secondaryLinks+'<button class="outline-button" data-action="toggle-save" data-id="'+esc(item.id)+'">'+(saved?"♥ "+t("removeSaved"):"♡ "+t("saveProject"))+'</button><button class="outline-button" data-action="toggle-like" data-id="'+esc(item.id)+'">'+(item.is_liked?"♥ "+t("liked"):"♡ "+t("like"))+'</button><button class="outline-button" data-action="share-discovery" data-slug="'+esc(item.slug)+'">'+(document.documentElement.lang==="en"?"↗ Share":"↗ Partilhar")+'</button></div>'+
    (coverUrl?'<section class="detail-gallery-section"><div class="detail-section-heading"><div><span class="discover-eyebrow">NEXAUREN DISCOVER</span><h2>'+(document.documentElement.lang==="en"?"Cover image":"Imagem de capa")+'</h2></div></div><div class="detail-gallery">'+(state.dataSaver?'<div class="detail-gallery-placeholder">'+t("dataSaverImages")+'</div>':'<figure class="detail-gallery-item"><img src="'+esc(coverUrl)+'" alt="'+esc(item.name)+'" loading="lazy" decoding="async"></figure>')+'</div></section>':"")+
    '<section class="detail-info-panel"><div class="detail-section-heading"><div><span class="discover-eyebrow">'+t("aboutCreator").toUpperCase()+'</span><h2>'+t("aboutProject")+'</h2></div></div><p class="detail-description">'+description+'</p><div class="detail-tags">'+tags+'</div></section>'+
    detailInfo+
    '<section class="detail-creator-panel"><div class="detail-creator-mark">N</div><div><small>'+t("createdBy")+'</small>'+(item.creatorHandle?'<a href="/creator/'+encodeURIComponent(String(item.creatorHandle).replace("@",""))+'" data-action="creator-profile" data-handle="'+esc(String(item.creatorHandle).replace("@",""))+'"><strong>'+esc(item.creator)+'</strong><span>'+esc(item.creatorHandle)+'</span></a>':'<strong>'+esc(item.creator)+'</strong><span>'+t("communityName")+'</span>')+'</div></section>'+
    ratingPanel;
}

function renderInfo(){
  const en=document.documentElement.lang==="en";
  const documents=[
    ["privacy",en?"Privacy Policy":"Política de Privacidade",en?"How account and content data are handled":"Como são tratados os dados da conta e do conteúdo"],
    ["terms",en?"Terms of Service":"Termos de Serviço",en?"Rules for using the platform":"Regras de utilização da plataforma"],
    ["community-guidelines",en?"Community Guidelines":"Regras da Comunidade",en?"Standards for safe and useful discoveries":"Normas para descobertas seguras e úteis"],
    ["copyright",en?"Copyright & Rights Requests":"Direitos de Autor e Pedidos",en?"Report rights and intellectual-property issues":"Denunciar questões de direitos e propriedade intelectual"]
  ];
  return '<section class="promo-panel"><div class="hero-pill">NEXAUREN DISCOVER</div><h2>'+(en?"Good ideas deserve to be discovered.":"Boas ideias merecem ser descobertas.")+'</h2><p>'+(en?"A place to explore creations, meet their authors and help useful projects reach more people.":"Um espaço para encontrar criações, conhecer os seus autores e dar visibilidade a projetos úteis.")+'</p></section><div class="section-heading"><span class="section-accent"></span><div><h2>'+(en?"Our mission":"A nossa missão")+'</h2></div></div><p style="font-size:14px;line-height:1.7;max-width:900px">'+(en?"Nexauren Discover makes applications, tools, websites and other creations easier to find. Independent creators, students, artists and teams can present their work in an organised public space.":"O Nexauren Discover torna aplicações, ferramentas, websites e outras criações mais fáceis de encontrar. Criadores independentes, estudantes, artistas e equipas podem apresentar o seu trabalho num espaço público e organizado.")+'</p><div class="section-heading"><span class="section-accent"></span><div><h2>'+(en?"Frequently asked questions":"Perguntas frequentes")+'</h2></div></div><div class="faq-list">'+faqs.map(f=>'<details class="faq-item"><summary>'+esc(f[0])+'</summary><p>'+esc(f[1])+'</p></details>').join("")+'</div><div class="section-heading"><span class="section-accent"></span><div><h2>'+(en?"Legal documents":"Documentos legais")+'</h2><p>'+(en?"Platform policies and rights information.":"Políticas da plataforma e informação sobre direitos.")+'</p></div></div><div class="legal-document-grid">'+documents.map(([key,title,sub])=>'<button class="legal-document-card" data-action="legal-page" data-doc="'+key+'"><span class="legal-document-icon">§</span><span><strong>'+title+'</strong><small>'+sub+'</small></span><b>↗</b></button>').join("")+'</div>';
}
function renderCreatorSetup(){
  if(!state.user)return panel(t("signInFirst"),t("verifiedAccountRequired"));
  const typeOptions=[["person",t("person")],["team",t("team")],["business",t("business")],["studio",t("studio")],["organization",t("organization")]];
  return '<section class="setup-page"><div class="setup-hero"><span class="setup-hero-icon">✦</span><h1>'+t("setupTitle")+'</h1><p>'+t("setupSub")+'</p></div><h2 class="page-title">'+t("creatorProfile")+'</h2><p class="page-subtitle">'+t("setupSubTitle")+'</p><form class="form-card" data-form="creator"><div class="field"><label for="creator-name">'+t("publicName")+'</label><input id="creator-name" name="public_name" required minlength="2" maxlength="80" autocomplete="name" value="'+esc(state.user.displayName||"")+'" placeholder="'+t("yourNameOrTeam")+'"></div><div class="field"><label for="creator-handle">'+t("publicHandle")+'</label><input id="creator-handle" name="handle" required minlength="3" maxlength="30" pattern="[a-z0-9][a-z0-9-]{1,28}[a-z0-9]" autocapitalize="none" autocomplete="off" placeholder="your-name"><small class="field-help">'+t("handleHint")+'</small></div><div class="field"><label for="creator-kind">'+t("creatorKind")+'</label><select id="creator-kind" name="account_kind">'+typeOptions.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join("")+'</select></div><div class="field"><label for="creator-headline">'+t("headline")+'</label><input id="creator-headline" name="headline" maxlength="120" placeholder="'+t("whatYouDo")+'"></div><div class="field"><label for="creator-bio">'+t("biography")+'</label><textarea id="creator-bio" name="biography" maxlength="2400" rows="4" placeholder="'+t("bioPlaceholder")+'"></textarea></div><div class="field"><label for="creator-language">'+t("profileLanguage")+'</label><select id="creator-language" name="profile_language"><option value="pt">Português</option><option value="en">English</option></select></div><div class="form-actions"><button class="primary-button" type="submit">✦ '+t("createCreatorProfile")+'</button><button class="outline-button" type="button" data-action="tab" data-tab="4">'+t("cancel")+'</button></div></form></section>';
}

function renderStudio(){
  const en=document.documentElement.lang==="en";
  if(!state.authReady)return '<section class="creator-gate creator-session-loading">'+loading(en?"Restoring your session...":"A verificar a tua sessão...")+'</section>';
  if(state.authError)return '<section class="creator-gate auth-initialization-error"><span class="eyebrow">NEXAUREN CREATOR</span><h1>'+(en?"Session unavailable":"Sessão indisponível")+'</h1><p>'+esc(state.authError)+'</p><button class="primary-button" data-action="auth">'+(en?"Sign in":"Iniciar sessão")+' ↗</button></section>';
  if(!state.user)return '<section class="creator-gate"><span class="eyebrow">NEXAUREN CREATOR</span><h1>'+t("studioTitle")+'</h1><p>'+t("studioSub")+'</p><button class="primary-button" data-action="auth">'+t("signIn")+' ↗</button></section>';
  if(!state.user.emailVerified)return '<section class="creator-gate"><span class="eyebrow">NEXAUREN CREATOR</span><h1>'+(en?"Verify your email":"Confirma o teu email")+'</h1><p>'+(en?"Confirm the email address on your account to open Creator Studio.":"Confirma o endereço de email da tua conta para aceder ao Creator Studio.")+'</p><div class="creator-gate-actions"><button class="primary-button" data-action="resend-verification">'+(en?"Resend verification email":"Reenviar email de confirmação")+'</button><button class="outline-button" data-action="refresh-verification">'+(en?"I have verified":"Já confirmei")+'</button></div></section>';
  if(state.creatorLoading)return '<section class="creator-gate creator-session-loading">'+loading(en?"Loading your creator profile...":"A carregar o teu perfil de criador...")+'</section>';
  if(state.creatorLoadError)return '<section class="creator-gate"><span class="eyebrow">NEXAUREN CREATOR</span><h1>'+(en?"Could not load your profile":"Não foi possível carregar o perfil")+'</h1><p>'+esc(state.creatorLoadError)+'</p><button class="primary-button" data-action="reload-account">'+(en?"Try again":"Tentar novamente")+' ↻</button></section>';
  if(!state.creator)return '<section class="creator-gate"><span class="eyebrow">NEXAUREN CREATOR</span><h1>'+t("presentWork")+'</h1><p>'+t("activateCreatorSub")+'</p><button class="primary-button" data-action="creator-start">'+t("activateCreator")+' ↗</button></section>';
  const docs=state.drafts||[],creatorAvatar=state.creator?.avatar_url||state.user?.photoURL||"";
  const creatorInitial=(state.creator?.public_name||state.user?.displayName||"N").trim().slice(0,1).toUpperCase();
  const pending=docs.filter(d=>d.status==="pending_review").length;
  const published=docs.filter(d=>d.status==="published").length;
  const drafts=docs.filter(d=>["draft","changes_requested"].includes(d.status)).length;
  const statusLabel=d=>d.status==="pending_review"?t("statusPending"):d.status==="changes_requested"?t("statusChanges"):d.status==="published"?t("statusPublished"):d.status==="approved"?t("statusApproved"):d.status==="rejected"?t("statusRejected"):t("statusDraft");
  const rows=docs.length?'<div class="studio-project-list">'+docs.map(d=>{
    const editable=["draft","changes_requested","published"].includes(d.status);
    const cover=d.cover_url?'<img class="studio-project-cover" src="'+esc(d.cover_url)+'" alt="" loading="lazy">':'<span class="studio-project-icon" style="--card-gradient:'+gradient(d)+'">'+(typeIcons[d.item_type]||"✦")+'</span>';
    const publicLink=d.status==="published"
      ? '<button class="outline-button studio-copy-link" data-action="copy-discovery-link" data-slug="'+esc(d.slug)+'">↗ '+(en?"Copy public link":"Copiar ligação pública")+'</button>'
      : '<span class="studio-project-lock">'+(en?"Public link after approval":"Ligação pública após aprovação")+'</span>';
    return '<article class="studio-project"><div class="studio-project-main">'+cover+'<div class="studio-project-copy"><strong>'+esc(d.title||t("projects"))+'</strong><small>'+esc(d.tagline||"")+'</small><span class="status-pill status-'+esc(d.submission_status||d.status||"draft")+'">'+statusLabel(d)+'</span></div></div><div class="studio-project-actions">'+publicLink+(editable?'<button class="outline-button" data-action="edit-draft" data-id="'+esc(d.id)+'">'+(en?"Edit":"Editar")+'</button>':'')+'<button class="studio-delete-button" data-action="delete-discovery" data-id="'+esc(d.id)+'">'+(en?"Delete":"Eliminar")+'</button></div></article>';
  }).join("")+'</div>':panel(t("noProjects"),t("createFirstDraft"));
  const analytics=state.creatorAnalytics?.stats||{};
  const topDiscoveries=Array.isArray(state.creatorAnalytics?.top_discoveries)?state.creatorAnalytics.top_discoveries:[];
  const topDiscoveriesMarkup=topDiscoveries.length
    ? '<div class="creator-analytics-top"><h3>'+(en?"Top discoveries":"Descobertas em destaque")+'</h3>'+topDiscoveries.slice(0,5).map((item,index)=>'<button class="creator-analytics-top-row" data-action="open-item" data-slug="'+esc(item.slug)+'"><span class="analytics-rank">'+(index+1)+'</span><span class="analytics-project-name">'+esc(item.title)+'</span><span><strong>'+Number(item.views||0).toLocaleString()+'</strong><small>'+(en?"views":"visitas")+'</small></span><span><strong>'+Number(item.outbound_clicks||0).toLocaleString()+'</strong><small>'+(en?"clicks":"cliques")+'</small></span></button>').join("")+'</div>'
    : '<p class="creator-analytics-empty">'+(en?"Your published discoveries will appear here as they receive activity.":"As tuas descobertas publicadas aparecerão aqui à medida que receberem visitas.")+'</p>';
  const creatorGaId=String(state.creator?.google_analytics_id||"");
  const analyticsPanel='<section class="creator-performance-overview"><div class="creator-analytics-head"><div><span class="eyebrow">CREATOR INTELLIGENCE</span><h2>'+(en?"Performance overview":"Desempenho do criador")+'</h2><p>'+(en?"Your projects over the last 30 days. Only you can see this dashboard.":"Os teus projetos nos últimos 30 dias. Só tu podes consultar este painel.")+'</p></div><span class="analytics-period">30 '+(en?"days":"dias")+'</span></div><div class="creator-analytics-grid">'+[
    [analytics.profile_views,"Profile views","Visitas ao perfil"],
    [analytics.profile_unique_visitors,"Unique profile visitors","Visitantes únicos do perfil"],
    [analytics.views,"Discovery views","Visitas às descobertas"],
    [analytics.unique_visitors,"Unique discovery visitors","Visitantes únicos das descobertas"],
    [analytics.outbound_clicks,"Outbound clicks","Cliques externos"],
    [analytics.shares,"Shares","Partilhas"],
    [analytics.likes,"Likes","Gostos"],
    [analytics.favorites,"Saves","Guardados"],
    [analytics.reviews,"Reviews","Avaliações"],
    [analytics.new_followers,"New followers","Novos seguidores"]
  ].map(([value,enLabel,ptLabel])=>'<div class="creator-analytics-stat"><strong>'+Number(value||0).toLocaleString()+'</strong><small>'+(en?enLabel:ptLabel)+'</small></div>').join("")+'</div>'+topDiscoveriesMarkup+'<div class="creator-ga-settings"><div><strong>Google Analytics 4</strong><small>'+(en?"Connect your own property to measure visits to your creator profile and every published discovery.":"Liga a tua propriedade para medir visitas ao teu perfil e a todas as tuas descobertas publicadas.")+'</small></div><label class="creator-ga-input"><span>Measurement ID</span><input id="creator-ga4-id" type="text" maxlength="24" autocapitalize="characters" spellcheck="false" placeholder="G-XXXXXXXXXX" value="'+esc(creatorGaId)+'"></label><button class="outline-button" data-action="save-creator-analytics">'+(en?"Save analytics ID":"Guardar ID de análise")+'</button></div></section>';
  return '<section class="studio-page"><div class="studio-hero"><span class="eyebrow">'+t("studioEyebrow")+'</span><h1>'+t("studioTitle")+'</h1><p>'+t("studioSub")+'</p><div class="studio-metrics"><div><strong>'+docs.length+'</strong><small>'+t("projects")+'</small></div><div><strong>'+drafts+'</strong><small>'+t("drafts")+'</small></div><div><strong>'+pending+'</strong><small>'+t("underReview")+'</small></div><div><strong>'+published+'</strong><small>'+t("published")+'</small></div></div></div>'+
    '<div class="studio-profile-actions"><a class="outline-button" href="/creator/'+encodeURIComponent(state.creator.handle)+'" data-action="creator-profile" data-handle="'+esc(state.creator.handle)+'">'+(en?"Open public profile ↗":"Abrir perfil público ↗")+'</a><button class="outline-button" type="button" data-action="copy-creator-profile" data-handle="'+esc(state.creator.handle)+'">'+(en?"Copy profile link":"Copiar ligação do perfil")+'</button></div>'+
    '<section class="creator-avatar-settings"><div class="creator-avatar-large">'+(creatorAvatar?'<img src="'+esc(creatorAvatar)+'" alt="">':'<span>'+esc(creatorInitial)+'</span>')+'</div><div class="creator-avatar-copy"><strong>'+t("profilePhoto")+'</strong><small>'+t("profilePhotoSub")+'</small></div><label class="avatar-upload-button">'+t("changePhoto")+'<input id="creator-avatar-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label></section>'+
    analyticsPanel+
    '<div class="studio-heading"><div><h2>'+t("yourProjects")+'</h2><p>'+t("projectStatusHelp")+'</p></div><button class="primary-button" data-action="new-draft">＋ '+t("newProject")+'</button></div>'+
    (state.draftsLoading?loading(en?"Loading your discoveries...":"A carregar as tuas descobertas..."):rows)+'<section class="creator-principles"><span class="eyebrow">NEXAUREN CREATOR PRINCIPLES</span><blockquote>«Não formamos alunos para repetir o conhecimento. Formamos pessoas capazes de expandi-lo.»</blockquote><div class="creator-principles-notes"><p>«Pequenos passos, mas na direção certa.»</p><p>«Não avançar um pé enquanto o outro está avançando porque vais cair.»</p><p>«A pressa pode fazer-nos chegar mais cedo ao lugar errado.»</p></div></section><p class="studio-footnote">'+t("publishedOnlyAfterReview")+'</p></section>';
}
function schemaValueText(value){
  if(value===null||value===undefined)return "";
  if(Array.isArray(value)){
    return value.map(item=>{
      if(item&&typeof item==="object")return [item.key,item.value].filter(Boolean).join(": ");
      return String(item);
    }).join(", ");
  }
  return String(value);
}
function schemaOptionLabel(option){
  const labels={
    "New":"Novo","Used":"Usado","Handmade":"Feito à mão","Refurbished":"Recondicionado","Other":"Outro",
    "In stock":"Em stock","Made to order":"Por encomenda","Pre-order":"Pré-encomenda","Out of stock":"Sem stock","Contact seller":"Contactar vendedor",
    "Mobile":"Telemóvel","Tablet":"Tablet","Desktop":"Computador","No account required":"Sem conta","Account required":"Requer conta","Invitation only":"Só por convite"
  };
  const pricing={
    not_applicable:t("notApplicable"),free:t("free"),freemium:t("freemium"),
    one_time:t("oneTime"),subscription:t("subscription"),quote:t("quote"),varies:t("varies")
  };
  return pricing[option]||labels[option]||option;
}
function schemaFieldMeta(key){
  const schemas=state.formSchemas||{};
  for(const field of schemas.shared||[])if(field.key===key)return field;
  for(const schema of Object.values(schemas.types||{})){
    for(const section of schema.sections||[])for(const field of section.fields||[])if(field.key===key)return field;
  }
  return null;
}
function schemaValueLabel(key,value){
  const labels={
    pricing_model:{not_applicable:t("notApplicable"),free:t("free"),freemium:t("freemium"),one_time:t("oneTime"),subscription:t("subscription"),quote:t("quote"),varies:t("varies")},
    language_code:{pt:"Português",en:"English",multi:t("multilingual"),other:t("other")}
  };
  if(labels[key]&&labels[key][value])return labels[key][value];
  if(Array.isArray(value))return value.map(item=>schemaValueLabel("",item)).join(", ");
  if(value&&typeof value==="object")return JSON.stringify(value);
  return String(value??"");
}
function renderSchemaField(field,details){
  const key=String(field.key||"");
  const id="detail-"+key;
  const value=details[key];
  const label=localeText(field.label,key);
  const help=localeText(field.help,"");
  const required=field.required===true;
  const requiredNote=required?'<small class="field-help">'+(document.documentElement.lang==="en"?"Required for submission":"Obrigatório para publicar")+"</small>":"";
  const attr=' data-schema-field="'+esc(key)+'" data-schema-type="'+esc(field.type||"text")+'"';
  if(field.type==="checkbox"){
    return '<div class="field schema-checkbox"><label for="'+id+'"><input id="'+id+'" type="checkbox"'+attr+(value===true?" checked":"")+'>'+esc(label)+'</label>'+requiredNote+(help?'<small class="field-help">'+esc(help)+'</small>':"")+'</div>';
  }
  if(field.type==="select"||field.type==="multi-select"){
    const multiple=field.type==="multi-select";
    const selected=multiple?(Array.isArray(value)?value:[]):[String(value??"")];
    const options=(field.options||[]).map(option=>'<option value="'+esc(option)+'" '+(selected.includes(option)?"selected":"")+'">'+esc(schemaOptionLabel(option))+'</option>').join("");
    return '<div class="field"><label for="'+id+'">'+esc(label)+'</label><select id="'+id+'"'+attr+(multiple?' multiple size="4"':'')+'>'+(!multiple?'<option value="">Escolher...</option>':"")+options+'</select>'+requiredNote+(help?'<small class="field-help">'+esc(help)+'</small>':"")+'</div>';
  }
  if(["text-list","url-list","link-list","key-value-list"].includes(field.type)){
    const textValue=schemaValueText(value);
    const placeholder=field.type==="url-list"?"https://... (separa vários por vírgulas ou linhas novas)":field.type==="link-list"?"Spotify, YouTube, SoundCloud":field.type==="key-value-list"?"Formato: valor\nCompatibilidade: valor":"Separa os valores por vírgulas";
    return '<div class="field"><label for="'+id+'">'+esc(label)+'</label><textarea id="'+id+'" rows="2"'+attr+' placeholder="'+esc(placeholder)+'">'+esc(textValue)+'</textarea>'+requiredNote+(help?'<small class="field-help">'+esc(help)+'</small>':"")+'</div>';
  }
  const isArea=field.type==="textarea";
  const type=field.type==="url"?"url":field.type==="date"?"date":field.type==="number"?"number":"text";
  const input=isArea
    ? '<textarea id="'+id+'" rows="3" maxlength="'+Number(field.maxLength||2000)+'"'+attr+'>'+esc(value??"")+'</textarea>'
    : '<input id="'+id+'" type="'+type+'"'+(field.maxLength?' maxlength="'+Number(field.maxLength)+'"':"")+(field.min!==undefined?' min="'+Number(field.min)+'"':"")+(field.max!==undefined?' max="'+Number(field.max)+'"':"")+attr+' value="'+esc(value??"")+'" placeholder="'+esc(field.type==="url"?"https://...":"")+'">';
  return '<div class="field"><label for="'+id+'">'+esc(label)+'</label>'+input+requiredNote+(help?'<small class="field-help">'+esc(help)+'</small>':"")+'</div>';
}
function renderTypeFields(itemType,details){
  const schema=state.formSchemas?.types?.[itemType];
  if(!schema)return panel("Campos adicionais indisponíveis","Não foi possível carregar o formulário deste tipo de projecto. Actualiza a página.");
  return (schema.sections||[]).map(section=>{
    const title=localeText(section.title,t("projectDetails"));
    return '<div class="editor-section-title">'+esc(title)+'</div><div class="schema-fields">'+(section.fields||[]).map(field=>renderSchemaField(field,details)).join("")+'</div>';
  }).join("");
}
function readSchemaDetails(form){
  const details={...(state.editingDraft?.details||{})};
  for(const field of form.querySelectorAll("[data-schema-field]")){
    const key=field.dataset.schemaField;
    const kind=field.dataset.schemaType;
    let value;
    if(kind==="checkbox")value=field.checked;
    else if(kind==="multi-select")value=Array.from(field.selectedOptions).map(option=>option.value);
    else if(["text-list","url-list","link-list"].includes(kind))value=field.value.split(/[,\n]/).map(item=>item.trim()).filter(Boolean);
    else if(kind==="key-value-list"){
      value=field.value.split(/\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
        const split=line.indexOf(":");
        return split<0?{key:line,value:""}:{key:line.slice(0,split).trim(),value:line.slice(split+1).trim()};
      });
    }else if(kind==="number")value=field.value.trim()===""?null:Number(field.value);
    else value=field.value.trim();
    if(value!==null&&value!==""&&!(Array.isArray(value)&&value.length===0))details[key]=value;
    else delete details[key];
  }
  return details;
}
const EDITOR_LINK_TYPES=[
  ["website","Abrir site"],["demo","Ver demonstração"],["install","Instalar aplicação"],["download","Descarregar"],
  ["purchase","Ver opções de aquisição"],["stream","Ouvir música / áudio"],["watch","Ver vídeo"],["read","Ler livro / conteúdo"],
  ["documentation","Documentação"],["source_code","Código-fonte"],["support","Suporte"],["contact","Contacto"],
  ["social","Rede social"],["other","Outro destino"]
];
function editorDefaultAction(type,itemType){
  if(type==="install")return itemType==="game"?"Instalar jogo":"Instalar aplicação";
  if(type==="stream")return itemType==="music_audio"?"Ouvir música":"Ouvir áudio";
  if(type==="watch")return "Ver vídeo";
  if(type==="read")return itemType==="book_writing"?"Ler livro":"Ler conteúdo";
  if(type==="website")return "Abrir site";
  const labels={demo:"Ver demonstração",download:"Descarregar ficheiro",purchase:"Ver opções de aquisição",
    documentation:"Abrir documentação",source_code:"Ver código-fonte",support:"Obter suporte",
    contact:"Contactar",social:"Ver perfil",other:"Abrir ligação"};
  return labels[type]||"Abrir ligação";
}
function ensureEditorLinks(d){
  const key=d.id?String(d.id):"new";
  if(state.editorLinksDraftId===key&&Array.isArray(state.editorLinks))return;
  const all=Array.isArray(d.links)?d.links:[];
  const primary=String(d.primary_url||all[0]?.url||"").trim();
  state.editorLinks=all.filter(link=>link&&String(link.url||"").trim()&&String(link.url).trim()!==primary)
    .map(link=>({type:link.type||"other",label:link.label||"",url:link.url||""})).slice(0,7);
  state.editorLinksDraftId=key;
}
function renderEditorLinkRows(){
  const rows=Array.isArray(state.editorLinks)?state.editorLinks:[];
  return rows.map((link,index)=>{
    const options=EDITOR_LINK_TYPES.map(([value,label])=>'<option value="'+value+'" '+(link.type===value?"selected":"")+'>'+label+'</option>').join("");
    return '<article class="editor-link-row" data-editor-link-row data-editor-index="'+index+'">'+
      '<div class="editor-link-kind"><label>Tipo de destino</label><select class="editor-link-type" aria-label="Tipo do link '+(index+2)+'">'+options+'</select></div>'+
      '<div class="editor-link-name"><label>Texto do botão</label><input class="editor-link-label" maxlength="80" value="'+esc(link.label||"")+'" placeholder="Ex.: Ver na Google Play"></div>'+
      '<div class="editor-link-url"><label>URL HTTPS</label><input class="editor-link-url-input" type="url" inputmode="url" value="'+esc(link.url||"")+'" placeholder="https://..."></div>'+
      '<button class="editor-link-remove" type="button" data-action="editor-remove-link" data-index="'+index+'" aria-label="Remover ligação">×</button>'+
    '</article>';
  }).join("");
}
function readEditorLinks(form){
  const rows=Array.from(form.querySelectorAll("[data-editor-link-row]"));
  const links=rows.map(row=>({
    type:row.querySelector(".editor-link-type")?.value||"other",
    label:(row.querySelector(".editor-link-label")?.value||"").trim(),
    url:(row.querySelector(".editor-link-url-input")?.value||"").trim()
  })).filter(link=>link.label||link.url);
  for(const link of links){
    if(!link.url)throw new Error("Completa o endereço de cada ligação adicionada.");
    if(!/^https:\/\//i.test(link.url))throw new Error("Todas as ligações devem começar por https://.");
    if(!link.label)link.label=editorDefaultAction(link.type,document.getElementById("draft-type")?.value||"other");
  }
  if(links.length>8)throw new Error("Podes adicionar no máximo 8 ligações.");
  return links;
}
function editorSourceLocale(value){
  return normalizeDiscoveryLocale(value,"en");
}
function renderEditorTranslationCard(locale,version={}){
  const fields=[
    ["title","Título da descoberta",80],
    ["tagline","Frase de apresentação",100],
    ["short_description","Descrição curta",280],
    ["description_markdown","Descrição completa",8000],
    ["seo_title","SEO title",90],
    ["seo_description","SEO description",200],
    ["seo_keywords","SEO keywords",500],
    ["social_image_alt","Image description",160]
  ];
  const inputs=fields.map(([key,label,max])=>{
    const multi=key==="short_description"||key==="description_markdown"||key==="seo_description";
    return '<div class="field"><label>'+label+'</label>'+
      (multi?'<textarea data-translation-field="'+key+'" maxlength="'+max+'" rows="'+(key==="description_markdown"?6:3)+'">'+esc(Array.isArray(version[key])?version[key].join(", "):(version[key]||""))+'</textarea>':
      '<input data-translation-field="'+key+'" maxlength="'+max+'" value="'+esc(Array.isArray(version[key])?version[key].join(", "):(version[key]||""))+'">')+
      '<small class="field-help">'+(key==="description_markdown"?"Mínimo de 80 caracteres para publicar esta versão.":"Conteúdo independente nesta língua.")+'</small></div>';
  }).join("");
  const label=DISCOVERY_LOCALES.find(item=>item.code===locale)?.label||locale;
  return '<article class="editor-translation-card" data-translation-card="'+esc(locale)+'">'+
    '<div class="editor-translation-card-head"><div><strong>'+esc(label)+'</strong><small>'+esc(locale)+'</small></div>'+
    '<button type="button" class="editor-translation-remove" data-action="translation-remove" data-locale="'+esc(locale)+'">Remover versão</button></div>'+
    '<div class="editor-form-grid">'+inputs+'</div></article>';
}
function renderEditorTranslations(translations,baseLocale,activeStep=0){
  const entries=Object.entries(translations&&typeof translations==="object"?translations:{})
    .filter(([locale])=>DISCOVERY_LOCALES.some(item=>item.code===locale)&&locale!==baseLocale);
  const options=availableDiscoveryLocales(baseLocale,entries.map(([locale])=>locale))
    .map(item=>'<option value="'+esc(item.code)+'">'+esc(item.label)+'</option>').join("");
  const baseLabel=DISCOVERY_LOCALES.find(item=>item.code===baseLocale)?.label||baseLocale;
  const previewOptions='<option value="source">Versão principal · '+esc(baseLabel)+'</option>'+
    entries.map(([locale])=>'<option value="'+esc(locale)+'">'+esc(DISCOVERY_LOCALES.find(item=>item.code===locale)?.label||locale)+'</option>').join("");
  return '<section class="editor-panel editor-translations-panel" id="editor-translations" data-editor-step="1" style="'+(activeStep===1?'':'display:none')+'">'+
    '<div class="editor-panel-heading"><span class="editor-panel-number">02</span><div><h2>Versões independentes por idioma</h2><p>O idioma principal já conta como uma versão. Adiciona aqui apenas outros idiomas; cada versão é escrita separadamente.</p></div></div>'+
    '<div class="editor-translation-add-row"><div class="field"><label for="draft-translation-language">Adicionar idioma</label><select id="draft-translation-language">'+options+'</select></div>'+
    '<button type="button" class="outline-button" data-action="translation-add" '+(!options?"disabled":"")+'>Adicionar versão</button></div>'+
    '<div class="field editor-translation-preview-select"><label for="draft-preview-language">Pré-visualizar a versão no cartão lateral</label><select id="draft-preview-language">'+previewOptions+'</select></div>'+
    '<div id="editor-translation-list">'+(entries.length?entries.map(([locale,version])=>renderEditorTranslationCard(locale,version)).join(""):'<p class="editor-translation-empty">Ainda não adicionaste outras línguas. A versão principal usa o idioma selecionado na apresentação.</p>')+'</div>'+
    '<small class="field-help">Uma versão só aparece aos visitantes e aos motores de pesquisa quando título, frase, descrição curta e descrição completa estiverem preenchidos.</small></section>';
}
function readEditorTranslations(form){
  const translations={};
  const baseLocale=editorSourceLocale(form.querySelector('[name="language_code"]')?.value||state.editingDraft?.language_code||"en");
  for(const card of form.querySelectorAll("[data-translation-card]")){
    const locale=card.dataset.translationCard;
    if(locale===baseLocale||!DISCOVERY_LOCALES.some(item=>item.code===locale))continue;
    const version={};
    for(const field of card.querySelectorAll("[data-translation-field]")){
      version[field.dataset.translationField]=String(field.value||"").trim();
    }
    translations[locale]=version;
  }
  return translations;
}
function validateEditorTranslations(translations){
  const incomplete=getIncompleteTranslationVersions(translations);
  if(!incomplete.length)return;
  const first=incomplete[0];
  const label=DISCOVERY_LOCALES.find(item=>item.code===first.locale)?.label||first.locale;
  const labels={title:"título",tagline:"frase de apresentação",short_description:"descrição curta",description_markdown:"descrição completa (mínimo de 80 caracteres)"};
  const missing=first.missing.map(key=>labels[key]||key);
  throw new Error("A versão "+label+" está incompleta. Preenche: "+missing.join(", ")+".");
}
function applyEditorDescriptionFormat(event){
  const button=event.target.closest("[data-editor-format]");
  if(!button)return;
  event.preventDefault();
  const field=document.getElementById("draft-description");
  if(!field)return;
  const start=field.selectionStart??field.value.length,end=field.selectionEnd??start;
  const selected=field.value.slice(start,end),mode=button.dataset.editorFormat;
  let insertion="";
  if(mode==="bold")insertion="**"+(selected||"texto")+"**";
  else if(mode==="italic")insertion="*"+(selected||"texto")+"*";
  else if(mode==="heading")insertion="## "+(selected||"Título da secção");
  else if(mode==="list")insertion=(selected||"Primeiro ponto").split("\n").map(line=>"- "+line).join("\n");
  else if(mode==="quote")insertion=(selected||"Uma citação").split("\n").map(line=>"> "+line).join("\n");
  else if(mode==="link")insertion="["+(selected||"texto do link")+"](https://)";
  if(!insertion)return;
  field.focus({preventScroll:true});
  field.setRangeText(insertion,start,end,"end");
  field.dispatchEvent(new Event("input",{bubbles:true}));
}
function updateEditorLocalePreview(){
  const form=root.querySelector('form[data-form="draft"]');
  if(!form)return;
  const locale=document.getElementById("draft-preview-language")?.value||"source";
  let content={
    title:form.elements.namedItem("title")?.value||"",
    tagline:form.elements.namedItem("tagline")?.value||"",
    short_description:form.elements.namedItem("short_description")?.value||"",
    seo_title:form.elements.namedItem("seo_title_en")?.value||"",
    seo_description:form.elements.namedItem("seo_description_en")?.value||""
  };
  if(locale!=="source"){
    const card=form.querySelector('[data-translation-card="'+CSS.escape(locale)+'"]');
    if(card){
      for(const field of card.querySelectorAll("[data-translation-field]")){
        content[field.dataset.translationField]=field.value||"";
      }
    }
  }
  const setText=(id,value)=>{const element=document.getElementById(id);if(element)element.textContent=value;};
  const title=content.title||"Nome da tua descoberta";
  const tagline=content.tagline||"A tua frase de apresentação";
  const seoTitle=content.seo_title||title||"Título da tua descoberta";
  const seoDescription=content.seo_description||content.short_description||"A descrição da tua descoberta aparecerá aqui.";
  setText("editor-preview-name",title);
  setText("editor-preview-tagline",tagline);
  setText("editor-preview-seo-title",seoTitle);
  setText("editor-preview-social-title",seoTitle);
  setText("editor-preview-seo-description",seoDescription);
  setText("editor-preview-social-description",seoDescription);
}
function updateEditorLivePreview(event){
  if(state.page!=="editor")return;
  const target=event.target;
  const value=target?.value||"";
  const setText=(id,text)=>{const element=document.getElementById(id);if(element)element.textContent=text;};
  if(target?.id==="draft-title"){
    setText("editor-preview-name",value||"Nome da tua descoberta");
    const seo=document.getElementById("editor-preview-seo-title");if(seo&& !document.getElementById("draft-seo-title")?.value.trim())seo.textContent=value||"Título da tua descoberta";
    const social=document.getElementById("editor-preview-social-title");if(social&& !document.getElementById("draft-seo-title")?.value.trim())social.textContent=value||"O tua descoberta";
  }
  if(target?.id==="draft-tagline")setText("editor-preview-tagline",value||"A tua frase de apresentação");
  if(target?.id==="draft-public-slug"||target?.id==="draft-title"){
    const custom=document.getElementById("draft-public-slug")?.value.trim();
    const title=document.getElementById("draft-seo-title")?.value.trim()||document.getElementById("draft-title")?.value.trim()||"discovery";
    const slug=custom?slugify(custom).slice(0,48):"automatico";
    setText("editor-public-url-preview","discover.nexaurenstory.com/discovery/"+slug);
  }
  if(target?.id==="draft-seo-title"){
    const custom=document.getElementById("draft-public-slug")?.value.trim();
    const title=document.getElementById("draft-seo-title")?.value.trim()||document.getElementById("draft-title")?.value.trim()||"discovery";
    setText("editor-public-url-preview","discover.nexaurenstory.com/discovery/"+(custom?slugify(custom).slice(0,48):"automatico"));
  }
  if(target?.id==="draft-short")setText("editor-short-count",String(value.length));
  if(target?.id==="draft-description")setText("editor-description-count",String(value.length));
  if(target?.id==="draft-action-label")setText("editor-preview-action",value||editorDefaultAction(document.getElementById("draft-action-type")?.value||"website",state.editorType||"other"));
  if(target?.id==="draft-action-type"){
    const custom=document.getElementById("draft-action-label")?.value.trim();
    setText("editor-preview-action",custom||editorDefaultAction(value,state.editorType||"other"));
  }
  if(target?.id==="draft-seo-title"){
    setText("editor-seo-title-count",String(value.length));
    setText("editor-preview-seo-title",value||document.getElementById("draft-title")?.value||"Título da tua descoberta");
    setText("editor-preview-social-title",value||document.getElementById("draft-title")?.value||"O tua descoberta");
  }
  if(target?.id==="draft-action-label"||target?.id==="draft-action-type"){
    const actionType=document.getElementById("draft-action-type")?.value||"website";
    const actionLabel=document.getElementById("draft-action-label")?.value.trim()||editorDefaultAction(actionType,document.getElementById("draft-type")?.value||state.editorType||"software");
    setText("editor-preview-action",actionLabel+" ↗");
  }
  if(target?.id==="draft-seo-description"){
    setText("editor-seo-description-count",String(value.length));
    setText("editor-preview-seo-description",value||document.getElementById("draft-short")?.value||"A descrição do tua descoberta aparecerá aqui.");
    setText("editor-preview-social-description",value||document.getElementById("draft-short")?.value||"Descrição da descoberta");
  }
  if(target?.id==="draft-cover-url"){
    const cover=document.getElementById("draft-cover-url")?.value.trim()||"";
    const previewArt=document.querySelector(".editor-preview-art");
    if(previewArt)previewArt.innerHTML=cover?'<img id="editor-preview-cover" src="'+esc(cover)+'" alt="">':'<span>✦</span>';
    const socialElement=document.getElementById("editor-social-image");
    const placeholder=document.getElementById("editor-social-placeholder");
    if(socialElement){socialElement.src=cover;socialElement.style.display=cover?"block":"none";}
    if(placeholder)placeholder.style.display=cover?"none":"grid";
  }
}
function setEditorStep(step){
  const next=Math.max(0,Math.min(4,Number(step)||0));
  state.editorStep=next;
  root.querySelectorAll("[data-editor-step]").forEach(panel=>{
    panel.style.display=Number(panel.dataset.editorStep)===next?"":"none";
  });
  root.querySelectorAll(".editor-stepper-item").forEach(button=>{
    const index=Number(button.dataset.step);
    button.classList.toggle("is-active",index===next);
    button.classList.toggle("is-complete",index<next);
    if(index===next)button.setAttribute("aria-current","step");else button.removeAttribute("aria-current");
  });
  const current=document.getElementById("editor-step-current");
  const name=document.getElementById("editor-step-name");
  const progress=document.getElementById("editor-step-progress");
  const labels=["Apresentação","Idiomas","Imagens","Ligações","Revisão"];
  if(current)current.textContent=String(next+1);
  if(name)name.textContent=labels[next];
  if(progress)progress.style.width=((next+1)/5*100)+"%";
  const previous=root.querySelector('[data-action="editor-previous"]');
  const forward=root.querySelector('[data-action="editor-next"]');
  if(previous)previous.disabled=next===0;
  if(forward)forward.hidden=next===4;
  window.scrollTo({top:0,behavior:"smooth"});
}
function renderEditor(){
  const activeStep=Math.max(0,Math.min(4,Number(state.editorStep)||0));
  const d=state.editingDraft||{},details=d.details||{};
  ensureEditorLinks(d);
  const storedType=state.editorType||d.item_type||"software";
  const selectedType=["physical_product","digital_product"].includes(storedType)?"other":storedType;
  const selectedCategory=d.category_id||d.categories?.find(item=>item.is_primary)?.id||"";
  const opts=state.categories.map(category=>'<option value="'+esc(category.id)+'" '+(selectedCategory===category.id?"selected":"")+'>'+esc(category.name)+'</option>').join("");
  const oldMedia=Array.isArray(d.media)?d.media:[];
  const oldCover=oldMedia.find(item=>["cover","logo"].includes(item.role||item.media_role)&&item.moderation_status==="pending")||oldMedia.find(item=>["cover","logo"].includes(item.role||item.media_role))||null;
  const coverUrl=oldCover?.url||oldCover?.asset_url||details.cover_image_url||d.cover_url||"";
  const selectedLanguage=d.language_code||"pt";
  const primaryLanguageOptions=DISCOVERY_LOCALES.map(item=>'<option value="'+esc(item.code)+'" '+(selectedLanguage===item.code?"selected":"")+'>'+esc(item.label)+'</option>').join("")+
    ['multi','other'].map(code=>'<option value="'+code+'" '+(selectedLanguage===code?"selected":"")+ '>'+ (code==="multi"?"Multilingue (legado)":"Outro (legado)")+'</option>').join("");
  const baseContentLocale=editorSourceLocale(selectedLanguage);
  const translationMarkup=renderEditorTranslations(details.translations,baseContentLocale,activeStep);
  const tagText=(d.tags||[]).map(tag=>typeof tag==="string"?tag:(document.documentElement.lang==="en"?(tag.name_en||tag.name_pt||tag.slug||""):(tag.name_pt||tag.name_en||tag.slug||""))).join(", ");
  const typeLabels={software:t("projectTypesoftware"),website:t("projectTypewebsite"),game:t("projectTypegame"),education_project:t("projectTypeeducation_project"),music_audio:t("projectTypemusic_audio"),art_design:t("projectTypeart_design"),business_service:t("projectTypebusiness_service"),book_writing:t("projectTypebook_writing"),video_film:t("projectTypevideo_film"),other:t("projectTypeother")};
  const primaryUrl=d.primary_url||(d.links||[])[0]?.url||"";
  const primaryType=details.primary_action_type||(d.links||[])[0]?.type||(
    selectedType==="music_audio"?"stream":selectedType==="video_film"?"watch":selectedType==="book_writing"?"read":
    selectedType==="software"?"install":selectedType==="game"?"install":"website");
  const primaryLabel=details.primary_action_label||(d.links||[])[0]?.label||editorDefaultAction(primaryType,selectedType);
  const seoTitle=details.seo_title_en||"";
  const seoDescription=details.seo_description_en||"";
  const socialImageAlt=details.social_image_alt_en||"";
  const googleAnalyticsId=details.google_analytics_id||"";
  const seoKeywords=Array.isArray(details.seo_keywords_en)?details.seo_keywords_en.join(", "):(details.seo_keywords_en||"");
  const uploadControls='<div class="editor-upload-grid editor-upload-single">'+
    '<label class="editor-upload-card editor-upload-cover" data-editor-drop="cover"><span class="editor-upload-symbol">▧</span><strong>Imagem de capa</strong><small>Uma única imagem por descoberta. JPEG, PNG, WebP ou AVIF; original até 2 MB, otimizada para WebP com alvo de 420 KB.</small><span class="editor-upload-cta">'+(coverUrl?"Substituir capa":"Carregar capa")+' ↗</span><input id="draft-cover-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label></div>';
  const coverBlock=coverUrl?'<figure class="editor-media-preview editor-cover-preview"><img src="'+esc(coverUrl)+'" alt="'+esc(d.title||"Capa da descoberta")+'"><figcaption>Capa atual · pré-visualização da descoberta</figcaption></figure>':'<div class="editor-media-empty editor-cover-empty"><span>▧</span><strong>A tua capa aparece aqui</strong><small>Carrega uma imagem ou cola um URL abaixo.</small></div>';

  const linkRows=renderEditorLinkRows();
  const linkCount=(primaryUrl?1:0)+state.editorLinks.length;
  const seoTitleCount=seoTitle.length,seoDescriptionCount=seoDescription.length;
  const seoCardImage=coverUrl;
  const typeSuggestions=EDITOR_LINK_TYPES.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join("");
  const requirements=[
    {ok:String(d.title||"").trim().length>=3,label:"Nome da descoberta"},
    {ok:String(d.short_description||"").trim().length>=20,label:"Descrição curta"},
    {ok:Boolean(coverUrl),label:"Imagem de capa"},
    {ok:Boolean(primaryUrl),label:"Ligação principal"},
    {ok:Array.isArray(d.tags)&&d.tags.length>0,label:"Etiquetas"}
  ];
  return '<section class="editor-page">'+
    '<div class="editor-hero editor-hero-premium"><div><span class="eyebrow">NEXAUREN CREATOR STUDIO · EDITOR</span><h1>'+(d.id?"Editar descoberta":"Criar descoberta")+'</h1><p>Cria uma página permanente para outras pessoas descobrirem, compreenderem e visitarem esta descoberta.</p><small>O teu rascunho fica privado até o enviares para revisão.</small></div><div class="editor-hero-orb">✦</div></div>'+
    '<nav class="editor-stepper" aria-label="Etapas de criação"><div class="editor-stepper-top"><span>ETAPA <strong id="editor-step-current">'+(activeStep+1)+'</strong> DE 5</span><span id="editor-step-name">'+['Apresentação','Idiomas','Imagens','Ligações','Revisão'][activeStep]+'</span></div><div class="editor-stepper-track"><span id="editor-step-progress" style="width:'+((activeStep+1)/5*100)+'%"></span></div><div class="editor-stepper-items">'+[['01','Apresentação'],['02','Idiomas'],['03','Imagens'],['04','Ligações'],['05','Revisão']].map((item,index)=>'<button type="button" class="editor-stepper-item '+(index===activeStep?'is-active':index<activeStep?'is-complete':'')+'" data-action="editor-step" data-step="'+index+'" '+(index===activeStep?'aria-current="step"':'')+'><span>'+item[0]+'</span><small>'+item[1]+'</small></button>').join("")+'</div></nav>'+
    '<form class="editor-form editor-workspace" data-form="draft" novalidate><main class="editor-main-column"><div class="editor-autosave-status" id="editor-autosave-status" role="status" aria-live="polite">As alterações ficam guardadas automaticamente.</div><div id="editor-recovery-banner" class="editor-recovery-banner" hidden></div>'+
      '<section class="editor-panel" id="editor-basics" data-editor-step="0" style="'+(activeStep===0?'':'display:none')+'"><div class="editor-panel-heading"><span class="editor-panel-number">01</span><div><h2>Apresentação da descoberta</h2><p>Primeiro, ajuda as pessoas a perceber o que estás a lançar.</p></div></div>'+
        '<div class="field"><label for="draft-title">Nome da descoberta</label><input id="draft-title" name="title" required minlength="3" maxlength="80" autocomplete="off" value="'+esc(d.title||"")+'" placeholder="Ex.: Image Tools"></div>'+
        '<div class="field"><label for="draft-tagline">Frase de apresentação</label><input id="draft-tagline" name="tagline" required minlength="5" maxlength="100" value="'+esc(d.tagline||"")+'" placeholder="O que faz o tua descoberta, numa frase?"></div>'+
        '<div class="editor-form-grid"><div class="field"><label for="draft-public-slug">Endereço curto personalizado (opcional)</label><input id="draft-public-slug" name="public_slug" maxlength="48" value="'+esc(details.public_slug||"")+'" placeholder="ex.: image-tools"><small class="field-help">Personaliza o link público com um nome curto. Letras, números e hífen; até 48 caracteres. Deixa vazio para gerar automaticamente.</small><small class="field-help">Pré-visualização: <span id="editor-public-url-preview">'+esc("discover.nexaurenstory.com/discovery/"+(details.public_slug||"o-teu-link"))+'</span></small></div><div class="field"><label for="draft-created-by-name">Nome apresentado em “Criado por” (opcional)</label><input id="draft-created-by-name" name="created_by_name" maxlength="80" value="'+esc(details.created_by_name||"")+'" placeholder="Ex.: Nexauren Studio"><small class="field-help">Podes usar o teu nome artístico, o nome de uma equipa ou de uma marca. Se deixares vazio, usamos o nome público do teu perfil de criador.</small></div></div>'+
        '<div class="editor-form-grid"><div class="field"><label for="draft-short">Descrição curta</label><textarea id="draft-short" name="short_description" required minlength="20" maxlength="280" rows="4" placeholder="Uma apresentação clara para cartões e resultados de pesquisa.">'+esc(d.short_description||"")+'</textarea><small class="field-help"><span id="editor-short-count">'+String(d.short_description||"").length+'</span>/280 · Aparece nos cartões.</small></div>'+
        '<div class="field editor-description-field"><label for="draft-description">Descrição completa</label>'+
          '<div class="editor-rich-toolbar" role="toolbar" aria-label="Formatação da descrição">'+
            '<button type="button" data-editor-format="bold" title="Negrito"><strong>B</strong></button>'+
            '<button type="button" data-editor-format="italic" title="Itálico"><em>I</em></button>'+
            '<button type="button" data-editor-format="heading" title="Título de secção">H2</button>'+
            '<button type="button" data-editor-format="list" title="Lista">☷</button>'+
            '<button type="button" data-editor-format="quote" title="Citação">❝</button>'+
            '<button type="button" data-editor-format="link" title="Ligação">↗</button>'+
            '<span>MARKDOWN</span></div>'+
          '<textarea id="draft-description" name="description_markdown" required minlength="80" maxlength="8000" rows="7" placeholder="Explica o que é, para quem serve, como funciona e o que o torna útil.">'+esc(d.description_markdown||"")+'</textarea>'+
          '<small class="field-help"><span id="editor-description-count">'+String(d.description_markdown||"").length+'</span>/8000 · '+t("fullHint")+'</small></div></div>'+
        '<div class="form-grid"><div class="field"><label for="draft-type">Tipo da descoberta</label><select id="draft-type" name="item_type">'+Object.entries(typeLabels).map(([key,label])=>'<option value="'+key+'" '+(selectedType===key?"selected":"")+'>'+esc(label)+'</option>').join("")+'</select></div><div class="field"><label for="draft-category">Categoria principal</label><select id="draft-category" name="category_id" required><option value="">Escolher categoria</option>'+opts+'</select></div></div>'+
        '<div class="editor-form-grid"><div class="field"><label for="draft-tags">Etiquetas da descoberta</label><input id="draft-tags" name="tags" value="'+esc(tagText)+'" placeholder="Android, Produtividade, Educação"><small class="field-help">Até 5 etiquetas relevantes para descoberta interna.</small></div><div class="field"><label for="draft-language">Idioma principal do conteúdo</label><select id="draft-language" name="language_code" data-previous-value="'+esc(selectedLanguage)+'">'+primaryLanguageOptions+'</select><small class="field-help">É independente do idioma dos menus. Se estiveres a usar o Creator Studio em inglês, podes manter português como principal e adicionar inglês na etapa seguinte.</small></div></div>'+
      '</section>'+
      translationMarkup+
            '<section class="editor-panel editor-media-panel" id="editor-media" data-editor-step="2" style="'+(activeStep===2?'':'display:none')+'"><div class="editor-panel-heading"><span class="editor-panel-number">03</span><div><h2>Imagem da descoberta</h2><p>Uma única capa será usada na página, nos cartões e nas partilhas.</p></div></div>'+
        '<div class="editor-media-policy"><span class="editor-policy-icon">✧</span><div><strong>Uma capa otimizada</strong><small>Original até 2 MB · WebP · alvo 420 KB. Não são carregadas galerias nem capturas adicionais.</small></div></div>'+
        uploadControls+'<div class="editor-upload-status" id="editor-upload-status" aria-live="polite" hidden></div>'+coverBlock+'<div class="field editor-url-field"><label for="draft-cover-url">Ou cola o URL HTTPS da imagem de capa</label><input id="draft-cover-url" name="cover_image_url" type="url" inputmode="url" value="'+esc(coverUrl)+'" placeholder="https://exemplo.com/imagem.webp"><small class="field-help">Usa um link direto e público. Esta mesma imagem será usada na pré-visualização e na partilha social.</small></div>'+
      '</section>'+
      '<section class="editor-panel" id="editor-links" data-editor-step="3" style="'+(activeStep===3?'':'display:none')+'"><div class="editor-panel-heading"><span class="editor-panel-number">04</span><div><h2>Ligações e botões</h2><p>Personaliza o que acontece quando alguém carrega no botão principal.</p></div><span class="editor-image-count">'+linkCount+'/8</span></div>'+
        '<div class="editor-primary-link-card"><div class="editor-primary-link-heading"><span>✦</span><div><strong>Destino principal</strong><small>A ligação mais importante do tua descoberta.</small></div></div>'+
          '<div class="field"><label for="draft-url">URL principal</label><input id="draft-url" name="primary_url" type="url" inputmode="url" autocomplete="url" placeholder="https://..." value="'+esc(primaryUrl)+'"><small class="field-help">Ligação oficial para explorar, experimentar, ouvir, assistir, ler ou instalar.</small></div>'+
          '<div class="editor-form-grid"><div class="field"><label for="draft-action-type">O que o visitante vai fazer?</label><select id="draft-action-type" name="primary_action_type">'+EDITOR_LINK_TYPES.map(([value,label])=>'<option value="'+value+'" '+(primaryType===value?"selected":"")+'>'+label+'</option>').join("")+'</select></div><div class="field"><label for="draft-action-label">Texto personalizado do botão</label><input id="draft-action-label" name="primary_action_label" maxlength="40" data-auto-label="'+esc(editorDefaultAction(primaryType,selectedType))+'" value="'+esc(primaryLabel)+'" placeholder="Ex.: Instalar aplicação"></div></div>'+
          '<small class="field-help">Sugestões: Instalar aplicação · Ouvir agora · Ver vídeo · Ler livro · Visitar site · Jogar agora.</small></div>'+
        '<div class="editor-links-heading"><div><strong>Outras ligações</strong><small>Até 8 ligações no total, incluindo a principal.</small></div><button type="button" class="editor-add-link" data-action="editor-add-link" '+(linkCount>=8?"disabled":"")+'>＋ Adicionar ligação</button></div>'+
        '<div id="editor-link-list" class="editor-link-list">'+(linkRows||'<div class="editor-links-empty">Podes adicionar páginas de demonstração, lojas de aplicações, redes sociais, documentação, vídeos e muito mais.</div>')+'</div>'+
        '<div class="editor-bulk-links"><div><strong>Adicionar vários links de uma vez</strong><small>Cola um URL HTTPS por linha. Podes inserir até oito ligações no total.</small></div>'+
          '<textarea id="editor-bulk-urls" rows="3" placeholder="https://play.google.com/store/apps/...&#10;https://youtube.com/...&#10;https://example.com"></textarea>'+
          '<button class="editor-bulk-add" type="button" data-action="editor-import-links">Adicionar links colados ↗</button></div>'+
      '</section>'+
      '<section class="editor-panel" id="editor-seo" data-editor-step="4" style="'+(activeStep===4?'':'display:none')+'"><div class="editor-panel-heading"><span class="editor-panel-number">05</span><div><h2>Search Engine & Social SEO</h2><p>These fields are always published in English, regardless of the visitor interface language.</p></div></div>'+
        '<div class="editor-seo-note"><span>⌕</span><p>Search engines may generate their own snippets. Write accurate, useful English metadata that matches the discovery. Rankings are not guaranteed.</p></div>'+
        '<div class="field"><label for="draft-seo-title">SEO title (English)</label><input id="draft-seo-title" name="seo_title_en" maxlength="90" value="'+esc(seoTitle)+'" placeholder="Discovery name | Main benefit"><small class="field-help"><span id="editor-seo-title-count">'+seoTitleCount+'</span>/90 · Use a clear, unique title.</small></div>'+
        '<div class="field"><label for="draft-seo-description">SEO description (English)</label><textarea id="draft-seo-description" name="seo_description_en" maxlength="200" rows="3" placeholder="Explain the value of this discovery in clear English.">'+esc(seoDescription)+'</textarea><small class="field-help"><span id="editor-seo-description-count">'+seoDescriptionCount+'</span>/200 · Keep it specific and natural.</small></div>'+
        '<div class="field"><label for="draft-seo-keywords">Search topics (English)</label><input id="draft-seo-keywords" name="seo_keywords_en" maxlength="500" value="'+esc(seoKeywords)+'" placeholder="PDF editor, productivity, Android"><small class="field-help">Up to 10 relevant English topics. These are structured context, not Google meta keywords.</small></div>'+
        '<div class="field"><label for="draft-social-image-alt">Cover image description (English)</label><input id="draft-social-image-alt" name="social_image_alt_en" maxlength="160" value="'+esc(socialImageAlt)+'" placeholder="Describe the image in English"><small class="field-help">English alternative text for accessibility and sharing platforms.</small></div>'+
        '<div class="editor-google-preview"><span class="eyebrow">PRÉ-VISUALIZAÇÃO DE PESQUISA</span><div class="editor-google-result"><small>discover.nexaurenstory.com › discovery › '+esc(d.slug||"a-tua-descoberta")+'</small><strong id="editor-preview-seo-title">'+esc(seoTitle||d.title||"Título da tua descoberta")+'</strong><p id="editor-preview-seo-description">'+esc(seoDescription||d.short_description||"A descrição do tua descoberta aparecerá aqui.")+'</p></div></div>'+
        '<div class="editor-social-preview"><span class="eyebrow">PRÉ-VISUALIZAÇÃO DE PARTILHA</span><div class="editor-social-card">'+'<img id="editor-social-image" src="'+esc(seoCardImage)+'" alt="" style="display:'+(seoCardImage?"block":"none")+'"><div id="editor-social-placeholder" style="display:'+(seoCardImage?"none":"grid")+'">Imagem de partilha</div>'+'<div><strong id="editor-preview-social-title">'+esc(seoTitle||d.title||"O tua descoberta")+'</strong><small id="editor-preview-social-description">'+esc(seoDescription||d.short_description||"Descrição da descoberta")+'</small></div></div></div>'+
      '</section>'+
      '<section class="editor-panel" id="editor-details" data-editor-step="4" style="'+(activeStep===4?'':'display:none')+'"><div class="editor-panel-heading"><span class="editor-panel-number">05</span><div><h2>Detalhes específicos</h2><p>Campos adicionais consoante o tipo da descoberta selecionado.</p></div></div><div id="type-fields-container">'+renderTypeFields(selectedType,details)+'</div></section>'+
      translationMarkup+
      '<section class="editor-panel editor-rights-panel" data-editor-step="4" style="'+(activeStep===4?'':'display:none')+'"><label for="draft-rights"><input id="draft-rights" type="checkbox" name="rights_confirmed"> '+t("rightsConfirmation")+'</label><small>'+t("rightsRequired")+'</small></section>'+
    '<div class="editor-step-navigation"><button type="button" class="outline-button" data-action="editor-previous" '+(activeStep===0?'disabled':'')+'>← Anterior</button><span>As alterações são guardadas automaticamente.</span><button type="button" class="primary-button" data-action="editor-next" '+(activeStep===4?'hidden':'')+'>Continuar →</button></div>'+
    '</main><aside class="editor-side-column"><section class="editor-preview-card"><span class="eyebrow">PRÉ-VISUALIZAÇÃO NO DISCOVER</span><div class="editor-preview-art">'+(coverUrl?'<img src="'+esc(coverUrl)+'" alt="">':'<span>✦</span>')+'</div><h3 id="editor-preview-name">'+esc(d.title||"Nome da tua descoberta")+'</h3><p id="editor-preview-tagline">'+esc(d.tagline||"A tua frase de apresentação")+'</p><div class="editor-preview-meta"><span>'+esc(state.categories.find(category=>category.id===selectedCategory)?.name||"Categoria")+'</span><span>'+linkCount+'/8 links</span></div><div class="editor-preview-action" id="editor-preview-action">'+esc(primaryLabel||"Abrir descoberta")+' ↗</div></section>'+
      '<section class="editor-checklist-card"><span class="eyebrow">ANTES DE PUBLICAR</span>'+requirements.map(item=>'<div class="editor-checklist-item '+(item.ok?"is-done":"")+'"><span>'+(item.ok?"✓":"○")+'</span>'+item.label+'</div>').join("")+'</section>'+
      '<section class="editor-actions-card"><span class="eyebrow">A TUA DESCOBERTA</span><p>'+(d.status==="published"?"As alterações ficam numa proposta privada até serem aprovadas. A versão pública atual mantém-se ativa.":"Guarda primeiro como rascunho privado. Quando estiver completo, envia-o para revisão.")+'</p><button class="primary-button editor-save-button" type="submit">'+(d.status==="published"?"Guardar alterações":"Guardar rascunho")+'</button><button class="outline-button" type="button" data-action="studio">'+t("cancel")+'</button>'+(d.id?'<button class="editor-submit-button" type="button" data-action="submit-draft" data-id="'+esc(d.id)+'">'+t("submitReview")+' ↗</button>':"")+'</section></aside></form></section>';
}

function pageContent(){switch(state.page){case"category":return renderCategory();case"detail":return renderDetail();case"following":return renderFollowing();case"creator-public":return renderPublicCreator();case"info":return renderInfo();case"privacy":case"terms":case"community-guidelines":case"copyright":return renderLegalPage(state.page);case"creator-setup":return renderCreatorSetup();case"studio":return renderStudio();case"editor":return renderEditor();case"categories":return renderCategories();case"create":return renderCreate();case"saved":return renderSaved();case"profile":return renderProfile();default:return renderDiscover();}}
function renderAuthModal(){
  const reg=state.authMode==="register";
  const passType=state.showPassword?"text":"password";
  return '<div class="modal-backdrop" data-action="close-modal"><section class="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><div class="auth-hero"><span class="auth-spark">✦</span><h2 id="auth-title">'+(reg?"Cria a tua conta":"Encontra o teu próximo favorito.")+'</h2><p>Uma conta para explorar. Um perfil de criador quando estiveres pronto.</p><button type="button" class="modal-close auth-close" data-action="close-modal" aria-label="Fechar">×</button></div><div class="modal-content"><button type="button" class="google-button" data-action="google"><span class="google-mark">G</span>Continuar com Google</button><div class="auth-divider"><span></span><small>OU COM EMAIL</small><span></span></div><form data-form="auth">'+(reg?'<div class="field"><label for="auth-name">Nome de apresentação</label><input id="auth-name" name="name" type="text" required minlength="2" maxlength="80" autocomplete="name" placeholder="O teu nome"></div>':"")+'<div class="field"><label for="auth-email">Email</label><input id="auth-email" name="email" type="email" required autocomplete="email" inputmode="email" placeholder="nome@exemplo.com"></div><div class="field"><label for="auth-password">Palavra-passe</label><div class="password-wrap"><input id="auth-password" name="password" type="'+passType+'" minlength="6" required autocomplete="'+(reg?"new-password":"current-password")+'" placeholder="Pelo menos 6 caracteres"><button type="button" class="password-toggle" data-action="toggle-password" aria-label="'+(state.showPassword?"Ocultar palavra-passe":"Mostrar palavra-passe")+'">'+(state.showPassword?"◉":"◎")+'</button></div></div><div id="auth-message" aria-live="polite"></div><button class="primary-button auth-submit" type="submit">'+(reg?"Criar conta":"Entrar")+'</button></form><div class="auth-links">'+(reg?'<button type="button" class="text-button" data-action="auth-mode" data-mode="login">Já tenho conta — iniciar sessão</button>':'<button type="button" class="text-button" data-action="reset-password">Esqueci-me da palavra-passe</button><button type="button" class="text-button" data-action="auth-mode" data-mode="register">Ainda não tens conta? Criar conta</button>')+'</div><p class="auth-legal">Ao continuar, aceitas os <a href="/terms" data-action="legal-page" data-doc="terms">Termos de Serviço</a> e a <a href="/privacy" data-action="legal-page" data-doc="privacy">Política de Privacidade</a> do Nexauren Discover.</p></div></section></div>';
}
function modalContent(){
  if(state.modal==="auth")return renderAuthModal();
  if(state.modal==="notifications"){
    const english=document.documentElement.lang==="en";
    const title=english?"Discover notifications":"Notificações do Discover";
    const description=state.pushEnabled
      ?(english?"This browser is subscribed to Nexauren Discover updates.":"Este navegador está inscrito para receber novidades do Nexauren Discover.")
      :(english?"Enable notifications to hear when creators you follow publish new discoveries.":"Ativa as notificações para receber um aviso quando os criadores que segues publicarem novas descobertas.");
    const action=!state.user
      ?'<button class="primary-button" data-action="auth">'+(english?"Sign in":"Iniciar sessão")+'</button>'
      :!state.user.emailVerified
        ?'<button class="primary-button" data-action="notifications-profile">'+(english?"Verify your email":"Confirmar email")+'</button>'
        :messagingVapidKey
          ?'<button class="primary-button" data-action="enable-push">'+(state.pushEnabled?(english?"Refresh subscription":"Atualizar inscrição"):(english?"Enable notifications":"Ativar notificações"))+'</button>'
          :'<p class="note">'+(english?"Browser notifications are not configured yet.":"As notificações do navegador ainda não estão configuradas.")+'</p>';
    return '<div class="modal-backdrop" data-action="close-modal"><section class="modal nd-notifications-modal" role="dialog" aria-modal="true" aria-labelledby="nd-notifications-title"><div class="modal-head"><h2 id="nd-notifications-title">'+title+'</h2><button class="modal-close" data-action="close-modal" aria-label="'+(english?"Close":"Fechar")+'">×</button></div><div class="nd-notifications-body"><span class="nd-notifications-icon">'+ndIcon("bell")+'</span><strong>'+(english?"Stay in the loop":"Fica a par das novidades")+'</strong><p>'+description+'</p>'+action+'</div></section></div>';
  }
  if(state.modal==="search"){
    const en=document.documentElement.lang!=="pt";
    return '<div class="modal-backdrop" data-action="close-modal"><section class="modal search-modal" role="dialog" aria-modal="true" aria-labelledby="discover-search-title"><div class="modal-head"><h2 id="discover-search-title">'+(en?"Search Discover":"Pesquisar no Discover")+'</h2><button class="modal-close" data-action="close-modal" aria-label="'+(en?"Close":"Fechar")+'">×</button></div>'+smartSearchPrompts()+'<input id="search-input" class="search-input" type="search" autofocus autocomplete="off" placeholder="'+(en?"What are you looking for? Describe what you need…":"O que procuras? Descreve o que precisas...")+'"><div id="search-results" class="search-results"><p class="page-subtitle">'+(en?"Tell us what you would like to find.":"Diz-nos o que gostarias de encontrar.")+'</p></div></section></div>';
  }
  return "";
}
function legalFooter(){
  const en=document.documentElement.lang==="en";
  const links=[["privacy",en?"Privacy":"Privacidade"],["terms",en?"Terms":"Termos"],["community-guidelines",en?"Guidelines":"Comunidade"],["copyright",en?"Copyright":"Direitos"]];
  return '<footer class="site-legal-footer"><span>© 2026 Nexauren Discover</span><nav aria-label="Legal documents">'+links.map(([page,label])=>'<a href="/'+page+'" data-action="legal-page" data-doc="'+page+'">'+label+'</a>').join("")+'</nav></footer>';
}
let pendingRender=false;
let pendingFormKind=null;
let renderResumeTimer=null;
let formSubmitting=false;
function editableFieldFocused(){
  const active=document.activeElement;
  return !!(active&&root.contains(active)&&active.matches("input,textarea,select"));
}
function render(force=false){
  if(!force&&editableFieldFocused()){
    pendingRender=true;
    const form=document.activeElement.closest("form[data-form]");
    if(form)pendingFormKind=form.dataset.form;
    return;
  }
  const oldForm=pendingFormKind?root.querySelector('form[data-form="'+pendingFormKind+'"]'):null;
  const savedFields=oldForm?Array.from(oldForm.querySelectorAll("input,textarea,select")).map(element=>({
    id:element.id||"",name:element.name||"",type:element.type||"",value:element.value,checked:!!element.checked,
    selected:element.multiple?Array.from(element.selectedOptions).map(option=>option.value):null
  })): [];
  const oldAuthMessage=oldForm?.querySelector("#auth-message")?.innerHTML||"";
  const modal=root.querySelector(".modal"),modalScroll=modal?modal.scrollTop:0;
  document.documentElement.dataset.theme=state.theme;
  const wide=innerWidth>=860;
  const pageMarkup=pageContent();syncRouteSeo();
  const nextTopbar=topbar();
  const nextNav=renderNav(wide);
  const nextModalMarkup=modalContent();
  const nextFooter=legalFooter();
  const shell=root.querySelector(".app-shell");
  if(!shell){
    root.innerHTML='<div class="app-shell">'+(wide?nextNav:"")+'<div class="main-area">'+nextTopbar+'<div class="main-wrap">'+pageMarkup+'</div></div>'+(wide?"":nextNav)+'</div>'+nextModalMarkup+nextFooter;
  }else{
    const mainArea=shell.querySelector(".main-area");
    const mainWrap=mainArea?.querySelector(".main-wrap");
    if(mainWrap&&mainWrap.innerHTML!==pageMarkup)mainWrap.innerHTML=pageMarkup;
    const currentTopbar=mainArea?.querySelector(".nd-topbar");
    if(currentTopbar&&currentTopbar.outerHTML!==nextTopbar)currentTopbar.outerHTML=nextTopbar;
    else if(mainArea&&!currentTopbar)mainArea.insertAdjacentHTML("afterbegin",nextTopbar);
    const navSelector=wide?".nd-sidebar":".nd-bottom-nav";
    const currentNav=shell.querySelector(navSelector);
    if(wide){
      if(currentNav&&currentNav.outerHTML!==nextNav)currentNav.outerHTML=nextNav;
      else if(!currentNav)shell.insertAdjacentHTML("afterbegin",nextNav);
    }else{
      if(currentNav&&currentNav.outerHTML!==nextNav)currentNav.outerHTML=nextNav;
      else if(!currentNav)shell.insertAdjacentHTML("beforeend",nextNav);
    }
    const currentModal=root.querySelector(".modal-backdrop");
    const currentModalMarkup=currentModal?.outerHTML||"";
    if(currentModalMarkup!==nextModalMarkup){
      currentModal?.remove();
      if(nextModalMarkup)root.insertAdjacentHTML("beforeend",nextModalMarkup);
    }
    const footer=root.querySelector(".site-legal-footer");
    if(footer&&footer.outerHTML!==nextFooter)footer.outerHTML=nextFooter;
    else if(!footer)root.insertAdjacentHTML("beforeend",nextFooter);
  }
  const nextModal=root.querySelector(".modal");if(nextModal)nextModal.scrollTop=modalScroll;
  if(pendingFormKind){
    const nextForm=root.querySelector('form[data-form="'+pendingFormKind+'"]');
    if(nextForm){
      for(const saved of savedFields){
        const field=saved.id?nextForm.querySelector("#"+CSS.escape(saved.id)):Array.from(nextForm.elements).find(element=>element.name===saved.name&&element.type===saved.type);
        if(!field)continue;
        if(field.type==="checkbox"||field.type==="radio")field.checked=saved.checked;
        else if(field.tagName==="SELECT"&&field.multiple&&Array.isArray(saved.selected)){for(const option of field.options)option.selected=saved.selected.includes(option.value);}
        else if(typeof saved.value==="string")field.value=saved.value;
      }
      const message=nextForm.querySelector("#auth-message");if(message&&oldAuthMessage)message.innerHTML=oldAuthMessage;
    }
  }
  pendingRender=false;pendingFormKind=null;renderToast();
}
function scheduleDeferredRender(){
  clearTimeout(renderResumeTimer);
  renderResumeTimer=setTimeout(()=>{
    if(pendingRender&&!formSubmitting&&!editableFieldFocused())render(true);
  },320);
}
function showPage(page){
  const previous=navigationSnapshot();
  if(page!=="detail")state.detailRequestId+=1;
  if(page==="editor"&&state.page!=="editor")state.editorStep=0;
  state.page=page;

  if(page==="discover"){
    state.category="Todos";
    state.itemType="";
    state.feedSort="newest";
    state.detail=null;
    state.detailLoading=false;
    state.detailError="";
    state.publicCreator=null;
    state.publicCreatorLoading=false;
  }
  let target=null;
  if(["studio","editor","creator-setup"].includes(page))target="/creator";
  else if(page==="admin")target="/admin";
  else if(page==="categories"||page==="info")target="/"+page;
  else if(["privacy","terms","community-guidelines","copyright"].includes(page))target="/"+page;
  else if(page!=="detail"&&page!=="creator-public")target="/";

  const next=navigationSnapshot();
  if(target&&location.pathname!==target){
    history.replaceState({...history.state,...previous},"",location.href);
    history.pushState({...next,ndPage:page,ndFrom:null,ndScrollY:0},"",target);
  }else if(target){
    history.replaceState({...history.state,...next,ndPage:page},"",location.href);
  }

  if(page==="saved")loadSaved();
  if(page==="profile")loadAccount();
  if(page==="following")loadFollowing(true);
  if(page==="studio"&&state.creator)loadDrafts();
  render();
  if(page==="discover"){
    loadDiscoveries(true,{preserve:state.items.length>0});
    if(!state.popularItems.length)loadPopularDiscoveries();
  }
  window.scrollTo({top:0,behavior:"smooth"});
  if(page==="editor")setTimeout(offerEditorRecovery,80);
}
async function loadCategories(){
  try{
    const payload=await apiRequest("/public/categories");
    const english=document.documentElement.lang==="en";
    state.categories=(payload.categories||[]).map(c=>({id:c.id,slug:c.slug||c.id,name:english?(c.name_en||c.name_pt||c.id):(c.name_pt||c.name_en||c.id),name_en:c.name_en||c.name_pt||c.id,name_pt:c.name_pt||c.name_en||c.id,description:english?(c.description_en||c.description_pt||""):(c.description_pt||c.description_en||"")}));
    if(!state.categories.length)state.categories=fallbackCategories;
  }catch(error){console.warn("D1 categories unavailable",error);state.categories=fallbackCategories;}
}
async function loadCreators(){
  try{
    const payload=await apiRequest("/public/creators?limit=5");
    state.creators=payload.creators||[];
  }catch(error){state.creators=[];console.warn("Creators unavailable",error);}
}
async function loadFormSchemas(){
  try{
    const response=await fetch("/data/discover/form-schemas.json",{cache:"no-cache"});
    if(!response.ok)throw new Error("schema_not_found");
    state.formSchemas=await response.json();
  }catch(error){
    state.formSchemas=null;
    console.warn("Project form schemas unavailable",error);
  }
}
async function loadDiscoveries(reset,options={}){
  const append=reset===false;
  const preserveExisting=!append&&options.preserve===true;
  if(append&&(state.loadingMore||!state.hasMore))return;
  const requestId=++state.feedRequestId;
  const requestedCategory=state.category;
  const requestedSort=state.feedSort||"newest";
  const requestedType=state.itemType||"";
  const requestedPage=append?state.pageNumber+1:1;

  if(!append){
    state.loading=(!preserveExisting||!state.items.length);
    state.loadingMore=false;
    state.error="";
    if(!preserveExisting)state.items=[];
    state.pageNumber=preserveExisting?state.pageNumber:1;
    state.hasMore=preserveExisting?state.hasMore:false;
    render();
  }else{
    state.loadingMore=true;
    render();
  }

  try{
    const params=new URLSearchParams();
    if(requestedCategory!=="Todos"){
      const category=state.categories.find(item=>item.name===requestedCategory);
      if(category)params.set("category",category.slug);
    }
    if(requestedType)params.set("type",requestedType);
    params.set("page",String(requestedPage));
    params.set("limit","20");
    params.set("sort",requestedSort);
    const result=await apiRequest("/public/discoveries?"+params.toString());
    if(requestId!==state.feedRequestId)return;
    const rows=(result.items||[]).map(item=>mapCreation({id:item.id,data:()=>item}));
    state.pageNumber=result.page||requestedPage;
    state.hasMore=result.hasMore===true;
    state.items=append?state.items.concat(rows):rows;
    state.error="";
  }catch(error){
    if(requestId!==state.feedRequestId)return;
    state.error=error.details?.error||error.message||"Não foi possível carregar as descobertas da base de dados.";
  }finally{
    if(requestId===state.feedRequestId){
      state.loading=false;
      state.loadingMore=false;

      render();
      const pendingScrollY=state.page==="discover"?state.pendingScrollRestoreY:null;
      if(Number.isFinite(pendingScrollY)){
        state.pendingScrollRestoreY=null;
        requestAnimationFrame(()=>window.scrollTo({top:pendingScrollY,behavior:"auto"}));
      }
    }
  }
}
async function loadPopularDiscoveries(){
  const requestId=++state.popularRequestId;
  const requestedCategory=state.category;
  const params=new URLSearchParams({sort:"popular",page:"1",limit:"8"});
  if(requestedCategory!=="Todos"){
    const category=state.categories.find(item=>item.name===requestedCategory);
    if(category)params.set("category",category.slug);
  }
  if(state.itemType)params.set("type",state.itemType);
  try{
    const result=await apiRequest("/public/discoveries?"+params.toString());
    if(requestId!==state.popularRequestId)return;
    state.popularItems=(result.items||[]).map(item=>mapCreation({id:item.id,data:()=>item}));
  }catch(error){
    if(requestId!==state.popularRequestId)return;
    state.popularItems=[];
    console.warn("Popular discoveries unavailable",error);
  }
  if(requestId===state.popularRequestId&&state.page==="discover")render();
}
async function searchDiscoveries(term){
  if(norm(term).length<2)return[];
  const result=await apiRequest("/public/discoveries?q="+encodeURIComponent(term)+"&limit=20");
  return(result.items||[]).map(item=>mapCreation({id:item.id,data:()=>item}));
}
function loadDiscoveryGoogleAnalytics(measurementId,title){
  const id=String(measurementId||"").trim().toUpperCase();
  // Multiple creator measurement IDs can coexist in one SPA session.
  if(!id||!/^G-[A-Z0-9]{6,20}$/.test(id))return;
  window.dataLayer=window.dataLayer||[];
  window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};
  if(!window.__ndGtagInitialized){window.gtag("js",new Date());window.__ndGtagInitialized=true;}
  if(!window.__ndGoogleTagScriptLoaded){
    const script=document.createElement("script");script.async=true;
    script.src="https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(id);
    document.head.appendChild(script);window.__ndGoogleTagScriptLoaded=true;
  }
  window.__ndConfiguredGaIds=window.__ndConfiguredGaIds||new Set();
  if(!window.__ndConfiguredGaIds.has(id)){window.gtag("config",id,{send_page_view:false});window.__ndConfiguredGaIds.add(id);}
  window.gtag("event","page_view",{send_to:id,page_title:title||document.title,page_location:location.href,page_path:location.pathname+location.search});
}
function discoveryVisitorId(){
  try{
    let id=localStorage.getItem("nd-visitor-id");
    if(!id){
      id=crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
      localStorage.setItem("nd-visitor-id",id);
    }
    return id;
  }catch{return crypto.randomUUID?crypto.randomUUID():String(Date.now())+"-"+Math.random().toString(36).slice(2);}
}
function trackDiscoveryMetric(slug,event){
  if(!slug)return;
  const visitor=event==="view"?discoveryVisitorId():"";
  apiRequest("/public/discoveries/"+encodeURIComponent(slug)+"/track",{method:"POST",body:{event,visitor_id:visitor}})
    .catch(()=>{});
}
function trackCreatorMetric(handle,event="view"){
  if(!handle)return;
  const visitor=event==="view"?discoveryVisitorId():"";
  apiRequest("/public/creators/"+encodeURIComponent(handle)+"/track",{method:"POST",body:{event,visitor_id:visitor}})
    .catch(()=>{});
}
function navigationSnapshot(){
  const category=state.categories.find(item=>item.name===state.category);
  return {
    ndPage:state.page,
    ndCategory:state.category,
    ndCategorySlug:category?.slug||"",
    ndItemType:state.itemType||"",
    ndFeedSort:state.feedSort,
    ndScrollY:Math.max(0,Number(window.scrollY)||0),
    ndSlug:state.page==="detail"?state.detailSlug:"",
    ndFrom:history.state?.ndFrom||null
  };
}
async function loadDetail(id,seed=null,options={}){
  const previous=navigationSnapshot();
  const from=seed||state.items.concat(state.saved).find(x=>x.id===id||x.slug===id);
  const slug=from?.slug||id;
  const source=sourceDiscoveryLocale(from?.raw||from||{});
  const preferred=resolveDiscoveryVersion(from?.raw||from||{},document.documentElement.lang||source);
  const destination=localizedDiscoveryPath(slug,preferred.locale,source);

  // Keep discovery navigation inside the app. The current feed state remains alive.
  if(options.history!==false){
    if(destination!==location.pathname){
      history.replaceState({...history.state,...previous},"",location.href);
      history.pushState({ndPage:"detail",ndSlug:String(slug||""),ndFrom:previous,ndScrollY:0},"",destination);
    }else{
      history.replaceState({...history.state,ndPage:"detail",ndSlug:String(slug||"")},"",location.href);
    }
  }

  const requestId=++state.detailRequestId;
  state.detailSlug=String(slug||"");
  state.detailError="";
  state.detail=from||null;
  state.detailLoading=true;
  state.page="detail";
  render();
  if(options.history!==false)window.scrollTo({top:0,behavior:"smooth"});

  try{
    const result=await apiRequest("/public/discoveries/"+encodeURIComponent(slug));
    if(requestId!==state.detailRequestId)return;
    const d=result.discovery;
    if(!d)throw new Error("Esta descoberta não existe ou ainda não está publicada.");
    const route=parseLocalizedDiscoveryPath(location.pathname);
    const sourceLocale=sourceDiscoveryLocale(d);
    const requestedLocale=route?.prefixed?route.locale:(document.documentElement.lang||sourceLocale);
    const resolved=resolveDiscoveryVersion(d,requestedLocale);

    // Correct language URLs with replaceState instead of triggering a second document load.
    if(route?.prefixed&&(!resolved.available||resolved.locale!==route.locale)){
      const canonical=localizedDiscoveryPath(slug,sourceLocale,sourceLocale);
      history.replaceState({...history.state,ndPage:"detail",ndSlug:String(slug||"")},"",canonical);
    }else if(!route?.prefixed&&resolved.available&&resolved.locale!==sourceLocale){
      const localized=localizedDiscoveryPath(slug,resolved.locale,sourceLocale);
      history.replaceState({...history.state,ndPage:"detail",ndSlug:String(slug||"")},"",localized);
    }

    const version=resolved.content||d;
    const displayItem={
      ...d,
      title:version.title||d.title,
      tagline:version.tagline||d.tagline,
      short_description:version.short_description||d.short_description,
      description_markdown:version.description_markdown||d.description_markdown
    };
    state.detail=mapCreation({id:d.id,data:()=>displayItem});
    state.detail.originalContent=d;
    state.detail.sourceLocale=sourceLocale;
    state.detail.contentLocale=resolved.locale;
    state.detail.translationAvailable=resolved.available;
    state.detail.longDescription=displayItem.description_markdown||displayItem.short_description||"";
    state.detail.tags=Array.isArray(d.tags)?d.tags.map(tag=>typeof tag==="string"?tag:(document.documentElement.lang==="en"?(tag.name_en||tag.name_pt||tag.slug||""):(tag.name_pt||tag.name_en||tag.slug||""))):[];
    state.detail.coverUrl=d.cover_url||(d.media||[]).find(m=>m&&((m.media_role||m.role)==="cover"))?.asset_url||state.detail.coverUrl;
    state.detail.primaryUrl=d.primary_url||((d.links||[])[0]||{}).url||"";
    state.detail.media=Array.isArray(d.media)?d.media:[];
    state.detail.ratings=d.ratings||{count:0,average:null,distribution:[]};
    state.detail.reviews=Array.isArray(d.reviews)?d.reviews:[];
    state.detail.details=d.details||{};
    state.detail.seo={
      ...(d.seo||{}),
      title:version.seo_title||((resolved.translated)?(version.title||d.title)+" | Nexauren Discover":(d.seo?.title||"")),
      description:version.seo_description||((resolved.translated)?(version.short_description||d.short_description):(d.seo?.description||""))
    };
    state.detail.creatorAnalyticsId=d.creator_google_analytics_id||"";
    loadDiscoveryGoogleAnalytics(state.detail.creatorAnalyticsId,state.detail.name);
    trackDiscoveryMetric(slug,"view");
    state.detail.is_liked=d.is_liked===true;
    state.detail.is_favorited=d.is_favorited===true;
    state.detail.likes=Number(d.likes_count||0);
    state.detail.favorites=Number(d.favorites_count||0);
  }catch(error){
    if(requestId!==state.detailRequestId)return;
    state.detail=null;
    state.detailError=error.message||"Não foi possível abrir esta descoberta.";
    toast(state.detailError,"error");
  }finally{
    if(requestId===state.detailRequestId){
      state.detailLoading=false;

      render();
    }
  }
}
async function loadFollowing(reset=true){
  if(!state.user||!state.user.emailVerified){state.followingCreators=[];state.followingLoading=false;render();return;}
  if(reset){state.followingLoading=true;state.followingPage=1;state.followingCreators=[];render();}
  try{
    const page=reset?1:state.followingPage+1;
    const result=await apiRequest("/public/following?page="+page+"&limit=20");
    state.followingCreators=reset?(result.creators||[]):state.followingCreators.concat(result.creators||[]);
    state.followingPage=result.page||page;
    state.followingHasMore=result.hasMore===true;
  }catch(error){toast(error.message||"Não foi possível carregar os criadores que segues.","error");}
  state.followingLoading=false;render();
}
async function loadSaved(){
  if(!state.user||!state.user.emailVerified){state.saved=[];state.savedLoading=false;render();return;}
  state.savedLoading=true;render();
  try{const result=await apiRequest("/me/favorites");state.saved=(result.items||[]).map(item=>mapCreation({id:item.id,data:()=>item}));}
  catch(error){state.saved=[];toast(error.message||"Não foi possível carregar os guardados.","error");}
  state.savedLoading=false;render();
}
async function toggleSaved(id){
  const item=state.detail||state.items.concat(state.saved).find(x=>x.id===id);if(!item)return;
  if(!state.user||!state.user.emailVerified){state.modal="auth";render();toast("Inicia sessão e confirma o email para guardar descobertas.","notice");return;}
  const already=item.is_favorited||state.saved.some(saved=>saved.id===item.id);
  try{
    const result=await apiRequest("/public/discoveries/"+encodeURIComponent(item.slug)+"/favorite",{method:already?"DELETE":"POST",body:{}});
    item.is_favorited=result.favorited===true;item.favorites=Number(result.favorites_count||0);
    state.saved=already?state.saved.filter(saved=>saved.id!==item.id):[item,...state.saved];
    toast(already?"Removido dos guardados.":"Projecto guardado.","success");render();
  }catch(error){toast(error.message||"Não foi possível actualizar os guardados.","error");}
}
async function toggleLike(id){
  const item=state.detail||state.items.concat(state.saved).find(x=>x.id===id);if(!item)return;
  if(!state.user||!state.user.emailVerified){state.modal="auth";render();toast("Inicia sessão e confirma o email para gostar de um projecto.","notice");return;}
  const already=item.is_liked===true;
  try{
    const result=await apiRequest("/public/discoveries/"+encodeURIComponent(item.slug)+"/like",{method:already?"DELETE":"POST",body:{}});
    item.is_liked=result.liked===true;item.likes=Number(result.likes_count||0);render();
  }catch(error){toast(error.message||"Não foi possível registar o gosto.","error");}
}
async function toggleFollow(handle){
  const clean=String(handle||"").trim().toLowerCase();
  const creator=state.creators.find(item=>item.handle===clean)||
    (state.publicCreator?.handle===clean?state.publicCreator:null);
  if(!creator)return null;
  if(!state.user||!state.user.emailVerified){
    state.modal="auth";render();
    toast("Inicia sessão e confirma o email para seguir criadores.","notice");
    return null;
  }
  try{
    const result=await apiRequest("/public/creators/"+encodeURIComponent(clean)+"/follow",{
      method:creator.is_following?"DELETE":"POST",
      body:{}
    });
    creator.is_following=result.following===true;
    creator.follower_count=Number(result.follower_count||0);
    render();
    return creator.is_following;
  }catch(error){
    toast(error.message||"Não foi possível actualizar o seguimento.","error");
    return null;
  }
}
async function syncAccount(user){
  if(!user||!configured||!user.emailVerified)return null;
  const data=await apiRequest("/me",{},user);
  state.creator=data.creator_profile||null;
  return data;
}
async function loadAccount(){
  if(!state.user){state.creator=null;state.accountLoading=false;render();return;}
  state.accountLoading=true;render();
  try{
    const [data,summary]=await Promise.all([apiRequest("/me"),apiRequest("/me/summary").catch(()=>({summary:null}))]);
    state.creator=data.creator_profile||null;state.userSummary=summary.summary||null;
  }catch(error){state.creator=null;state.userSummary=null;toast(error.message||"Could not load account.","error");}
  state.accountLoading=false;render();
}
async function loadCreatorProfile(handle,options={}){
  const clean=String(handle||"").trim().toLowerCase();
  if(!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(clean))throw new Error("Identificador de criador inválido.");
  state.publicCreatorLoading=true;state.page="creator-public";render();
  if(options.history!==false)history.pushState({page:"creator-public",handle:clean},"","/creator/"+encodeURIComponent(clean));
  try{
    const result=await apiRequest("/public/creators/"+encodeURIComponent(clean));
    state.publicCreator=result.creator||null;
    if(state.publicCreator){
      loadDiscoveryGoogleAnalytics(state.publicCreator.google_analytics_id,state.publicCreator.public_name);
      trackCreatorMetric(state.publicCreator.handle,"view");
    }
    if(!state.publicCreator)throw new Error("Perfil de criador não encontrado.");
  }catch(error){state.publicCreator=null;toast(error.message||"Não foi possível abrir o perfil do criador.","error");}
  state.publicCreatorLoading=false;render();window.scrollTo({top:0,behavior:"smooth"});
}
async function loadDrafts(){
  if(!state.user||!state.user.emailVerified||!state.creator){state.drafts=[];state.creatorAnalytics=null;state.draftsLoading=false;return;}
  state.draftsLoading=true;render();
  try{
    const [result,analytics]=await Promise.all([
      apiRequest("/me/discoveries"),
      apiRequest("/me/creator-analytics?days=30").catch(()=>({analytics:null}))
    ]);
    state.drafts=result.discoveries||[];
    state.creatorAnalytics=analytics.analytics||null;
  }catch(error){state.drafts=[];state.creatorAnalytics=null;toast(error.message||"Não foi possível carregar os teus projectos.","error");}
  state.draftsLoading=false;render();
}
async function createCreator(d){
  const result=await apiRequest("/me/creator-profile",{method:"POST",body:d});
  state.creator=result.creator_profile||null;showPage("studio");
}
function slugify(v){return norm(v).replace(/\s+/g,"-").slice(0,48)||"discovery";}


async function uploadCreatorAvatar(input){
  const file=input.files?.[0];
  if(!file)return;
  if(!["image/jpeg","image/png","image/webp","image/avif"].includes(String(file.type||"").toLowerCase()))throw new Error("Usa uma imagem JPEG, PNG, WebP ou AVIF.");
  if(file.size>2*1024*1024)throw new Error("A fotografia de perfil deve ter no máximo 2 MB.");
  input.disabled=true;
  try{
    toast("A preparar a fotografia de perfil…","notice");
    const authData=await apiRequest("/me/uploads/auth",{method:"POST",body:{purpose:"avatar",role:"avatar",mime_type:file.type,size:file.size,file_name:file.name}});
    const form=new FormData();
    form.append("file",file);form.append("fileName",authData.fileName||file.name);
    form.append("token",authData.token);form.append("expire",String(authData.expire));
    form.append("signature",authData.signature);form.append("publicKey",authData.publicKey);
    form.append("folder",authData.folder);form.append("useUniqueFileName","true");
    const response=await fetch("https://upload.imagekit.io/api/v1/files/upload",{method:"POST",body:form});
    const uploaded=await response.json().catch(()=>({}));
    if(!response.ok||!uploaded.fileId)throw new Error(uploaded.message||"O ImageKit não conseguiu receber a fotografia.");
    await apiRequest("/me/uploads/complete",{method:"POST",body:{purpose:"avatar",role:"avatar",file_id:uploaded.fileId}});
    await loadAccount();
    if(state.page==="studio")await loadDrafts();
    toast("Fotografia de perfil atualizada.","success");
  }finally{
    if(input&&document.body.contains(input))input.disabled=false;
  }
}

async function compressImageForImageKit(file){
  const allowed=["image/jpeg","image/png","image/webp","image/avif"];
  if(!allowed.includes(String(file.type||"").toLowerCase()))throw new Error(t("imageTypes"));
  if(file.size>2*1024*1024)throw new Error("A imagem original deve ter no máximo 2 MB.");
  const maxBytes=420*1024;
  let bitmap=null,objectUrl="";
  try{
    if(typeof createImageBitmap==="function"){
      bitmap=await createImageBitmap(file);
    }else{
      objectUrl=URL.createObjectURL(file);
      bitmap=await new Promise((resolve,reject)=>{
        const image=new Image();
        image.onload=()=>resolve(image);
        image.onerror=()=>reject(new Error(t("imageCompressionFailed")));
        image.src=objectUrl;
      });
    }
    const sourceWidth=bitmap.width||bitmap.naturalWidth;
    const sourceHeight=bitmap.height||bitmap.naturalHeight;
    if(!sourceWidth||!sourceHeight)throw new Error(t("imageCompressionFailed"));
    let scale=Math.min(1,1600/Math.max(sourceWidth,sourceHeight));
    const qualities=[0.84,0.78,0.72,0.66,0.60,0.54,0.48,0.42,0.36];
    let best=null;
    for(let attempt=0;attempt<qualities.length;attempt++){
      const width=Math.max(1,Math.round(sourceWidth*scale));
      const height=Math.max(1,Math.round(sourceHeight*scale));
      const canvas=document.createElement("canvas");
      canvas.width=width;canvas.height=height;
      const context=canvas.getContext("2d",{alpha:true});
      if(!context)throw new Error(t("imageCompressionFailed"));
      context.imageSmoothingEnabled=true;
      context.imageSmoothingQuality="high";
      context.drawImage(bitmap,0,0,width,height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",qualities[attempt]));
      if(!blob)throw new Error(t("imageCompressionFailed"));
      if(!best||blob.size<best.size)best=blob;
      if(blob.size<=maxBytes){best=blob;break;}
      if(attempt===2||attempt===4||attempt===6)scale*=0.82;
    }
    if(!best)throw new Error(t("imageCompressionFailed"));
    let finalBlob=best;
    let extension=finalBlob.type==="image/webp"?"webp":finalBlob.type==="image/jpeg"?"jpg":"png";
    let name=String(file.name||"discovery-image").replace(/\.[^.]+$/,"");
    let compressed=new File([finalBlob],name+"."+extension,{type:finalBlob.type||"image/webp",lastModified:Date.now()});
    if(compressed.size>maxBytes&&file.size<=maxBytes)return file;
    if(compressed.size>maxBytes)throw new Error(t("imageUnderLimit"));
    if(file.size<compressed.size&&file.size<=maxBytes)return file;
    return compressed;
  }catch(error){
    if(file.size<=maxBytes)return file;
    throw error;
  }finally{
    if(bitmap&&typeof bitmap.close==="function")bitmap.close();
    if(objectUrl)URL.revokeObjectURL(objectUrl);
  }
}

async function uploadDiscoveryMedia(file,role,discoveryId,altText=""){
  const compressed=await compressImageForImageKit(file);
  if(compressed.size>480*1024)throw new Error(t("imageUnderLimit"));
  const auth=await apiRequest("/me/uploads/auth",{method:"POST",body:{
    purpose:"discovery_media",role,discovery_id:discoveryId,
    mime_type:compressed.type,size:compressed.size,file_name:compressed.name
  }});
  const form=new FormData();
  form.append("file",compressed);
  form.append("fileName",auth.fileName||compressed.name);
  form.append("token",auth.token);
  form.append("expire",String(auth.expire));
  form.append("signature",auth.signature);
  form.append("publicKey",auth.publicKey);
  form.append("folder",auth.folder);
  form.append("useUniqueFileName","true");
  const response=await fetch("https://upload.imagekit.io/api/v1/files/upload",{method:"POST",body:form});
  const uploaded=await response.json().catch(()=>({}));
  if(!response.ok||!uploaded.fileId)throw new Error(uploaded.message||uploaded.help||"ImageKit upload failed.");
  const result=await apiRequest("/me/uploads/complete",{method:"POST",body:{
    purpose:"discovery_media",role,discovery_id:discoveryId,
    file_id:uploaded.fileId,alt_text:altText||compressed.name
  }});
  return {...result.media,source_bytes:file.size,stored_bytes:compressed.size};
}
function setEditorUploadStatus(message,kind="working"){
  const status=document.getElementById("editor-upload-status");
  if(!status)return;
  status.hidden=!message;
  status.dataset.state=kind;
  status.textContent=message||"";
}
async function uploadEditorFiles(input,role){
  return uploadEditorFileList(Array.from(input?.files||[]),role,input);
}
async function uploadEditorFileList(files,role,input=null){
  if(!files.length)return;
  const allowed=["image/jpeg","image/png","image/webp","image/avif"];
  const invalid=files.find(file=>!allowed.includes(String(file.type||"").toLowerCase()));
  if(invalid)throw new Error("A imagem "+invalid.name+" não é JPEG, PNG, WebP ou AVIF.");
  const oversized=files.find(file=>file.size>2*1024*1024);
  if(oversized)throw new Error("Cada imagem original deve ter no máximo 2 MB antes da compressão.");
  let discoveryId=state.editingDraft?.id;
  if(!discoveryId){
    const form=root.querySelector('form[data-form="draft"]');
    if(!form)throw new Error("Abre o editor e preenche primeiro o nome, a frase e a descrição curta.");
    const values=Object.fromEntries(new FormData(form).entries());
    toast("A guardar o rascunho antes de carregar as imagens…","notice");
    await saveDraft(values);
    discoveryId=state.editingDraft?.id;
  }
  if(!discoveryId)throw new Error("Não foi possível preparar o rascunho para receber imagens.");
  if(role!=="cover"||files.length!==1)throw new Error("Cada descoberta aceita apenas uma imagem de capa.");
  if(input)input.disabled=true;
  const zones=Array.from(root.querySelectorAll('[data-editor-drop="'+role+'"]'));
  zones.forEach(zone=>zone.classList.add("is-uploading"));
  try{
    for(let i=0;i<files.length;i++){
      setEditorUploadStatus("A otimizar e enviar imagem "+(i+1)+"/"+files.length+"…","working");
      toast("A otimizar imagem "+(i+1)+"/"+files.length+"…","notice");
      const mediaDescription="Imagem de capa de "+(state.editingDraft.title||"projeto");
      const uploaded=await uploadDiscoveryMedia(files[i],role,discoveryId,mediaDescription);
      const savedKb=Math.max(1,Math.round(uploaded.stored_bytes/1024));
      setEditorUploadStatus("Capa carregada · "+savedKb+" KB após compressão.","success");
      toast("Capa otimizada · "+savedKb+" KB","notice");
    }
    const refreshed=await apiRequest("/me/discoveries/"+encodeURIComponent(discoveryId));
    state.editingDraft=refreshed.discovery||state.editingDraft;
    state.editingDraft.category_id=state.editingDraft.categories?.find(item=>item.is_primary)?.id||state.editingDraft.category_id||"";
    state.editorType=state.editingDraft.item_type||"software";
    state.editorLinksDraftId=null;
    const cover=state.editingDraft.media?.find(item=>["cover","logo"].includes(item.role||item.media_role)&&item.moderation_status==="pending")||state.editingDraft.media?.find(item=>["cover","logo"].includes(item.role||item.media_role));
    const coverUrl=cover?.url||cover?.asset_url||"";
    const coverField=document.getElementById("draft-cover-url");
    if(coverField&&coverUrl)coverField.value=coverUrl;
    const altField=document.getElementById("draft-social-image-alt");
    if(altField&&!altField.value.trim())altField.value="Imagem de capa da descoberta";
    const form=root.querySelector('form[data-form="draft"]');
    if(form)await saveDraft(Object.fromEntries(new FormData(form).entries()));
    updateEditorLivePreview({target:coverField});
    setEditorUploadStatus("Capa guardada e definida para a página e para as partilhas.","success");
    render(true);
    toast("Capa carregada e otimizada.","success");
  }finally{
    if(input&&document.body.contains(input))input.disabled=false;
    zones.forEach(zone=>zone.classList.remove("is-uploading"));
  }
}
let editorAutosaveTimer=null;
let editorAutosaveBusy=false;
let editorAutosaveQueued=false;
let editorAutosaveRetryAttempt=0;
function editorRecoveryKey(id=state.editingDraft?.id||"new"){
  const owner=state.user?.uid||"anonymous";
  return "nd-editor-recovery:"+owner+":"+String(id||"new");
}
function createEditorClientDraftId(){
  if(window.crypto?.randomUUID)return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,character=>{
    const value=Math.random()*16|0;
    return (character==="x"?value:(value&3|8)).toString(16);
  });
}
function ensureEditorClientDraftId(previous={}){
  if(state.editingDraft?.id)return null;
  if(isValidClientDraftId(state.editorClientDraftId))return state.editorClientDraftId;
  const recovered=previous.clientDraftId;
  state.editorClientDraftId=isValidClientDraftId(recovered)?recovered:createEditorClientDraftId();
  return state.editorClientDraftId;
}
async function waitForEditorAutosave(){
  clearTimeout(editorAutosaveTimer);
  editorAutosaveTimer=null;
  editorAutosaveQueued=false;
  const deadline=Date.now()+30000;
  while(editorAutosaveBusy&&Date.now()<deadline){
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  clearTimeout(editorAutosaveTimer);
  editorAutosaveTimer=null;
  if(editorAutosaveBusy)throw new Error("A sincronização anterior ainda está em curso. A tua cópia local foi preservada; tenta novamente.");
}
function editorSnapshot(form){
  const fields={};
  for(const element of form.querySelectorAll("input[name],textarea[name],select[name]")){
    if(element.type==="file"||element.type==="password")continue;
    if(element.type==="checkbox")fields[element.name]=Boolean(element.checked);
    else fields[element.name]=String(element.value||"");
  }
  return {fields,translations:readEditorTranslations(form)};
}
function saveEditorRecovery(){
  const form=root.querySelector('form[data-form="draft"]');
  if(state.page!=="editor"||!form)return null;
  const savedAt=Date.now();
  const key=editorRecoveryKey();
  let previous={};
  try{previous=JSON.parse(localStorage.getItem(key)||"{}")||{};}catch(_){}
  const clientDraftId=state.editingDraft?.id?null:ensureEditorClientDraftId(previous);
  const record={
    version:1,
    discoveryId:state.editingDraft?.id||null,
    clientDraftId,
    savedAt,
    serverSavedAt:Number(previous.serverSavedAt||0),
    fields:editorSnapshot(form).fields,
    translations:readEditorTranslations(form)
  };
  try{localStorage.setItem(key,JSON.stringify(record));}catch(error){
    setEditorAutosaveStatus("Não foi possível guardar a cópia neste dispositivo. Verifica o espaço disponível.","error");
    return null;
  }
  return record;
}
function setEditorAutosaveStatus(message,kind="notice"){
  const element=document.getElementById("editor-autosave-status");
  if(!element)return;
  element.textContent=message;
  element.dataset.state=kind;
}
function refreshEditorTranslationPicker(){
  const select=document.getElementById("draft-translation-language");
  const preview=document.getElementById("draft-preview-language");
  const form=root.querySelector('form[data-form="draft"]');
  if(!form)return;
  const base=editorSourceLocale(document.getElementById("draft-language")?.value||state.editingDraft?.language_code||"en");
  const baseLabel=DISCOVERY_LOCALES.find(item=>item.code===base)?.label||base;
  const used=new Set(Array.from(form.querySelectorAll("[data-translation-card]")).map(card=>card.dataset.translationCard));
  if(select){
    select.innerHTML=availableDiscoveryLocales(base,[...used])
      .map(item=>'<option value="'+esc(item.code)+'">'+esc(item.label)+'</option>').join("");
  }
  if(preview){
    const previous=preview.value||"source";
    preview.innerHTML='<option value="source">Versão principal · '+esc(baseLabel)+'</option>'+
      [...used].map(locale=>'<option value="'+esc(locale)+'">'+esc(DISCOVERY_LOCALES.find(item=>item.code===locale)?.label||locale)+'</option>').join("");
    preview.value=used.has(previous)?previous:"source";
  }
  const button=root.querySelector('[data-action="translation-add"]');
  if(button)button.disabled=!select?.options.length;
  updateEditorLocalePreview();
}
function addEditorTranslationCard(locale,version={}){
  const form=root.querySelector('form[data-form="draft"]');
  const list=document.getElementById("editor-translation-list");
  if(!form||!list||!DISCOVERY_LOCALES.some(item=>item.code===locale))return;
  const base=editorSourceLocale(document.getElementById("draft-language")?.value||"en");
  if(locale===base||form.querySelector('[data-translation-card="'+CSS.escape(locale)+'"]'))return;
  list.querySelector(".editor-translation-empty")?.remove();
  list.insertAdjacentHTML("beforeend",renderEditorTranslationCard(locale,version));
  refreshEditorTranslationPicker();
}
function offerEditorRecovery(){
  const form=root.querySelector('form[data-form="draft"]');
  const banner=document.getElementById("editor-recovery-banner");
  if(!form||!banner)return;
  const key=editorRecoveryKey();
  let recovery=null;
  try{recovery=JSON.parse(localStorage.getItem(key)||"null");}catch(_){}
  if(!recovery||!recovery.fields||Number(recovery.savedAt||0)<=Number(recovery.serverSavedAt||0)){
    banner.hidden=true;banner.innerHTML="";return;
  }
  const date=new Date(Number(recovery.savedAt)).toLocaleString(document.documentElement.lang||"pt");
  banner.hidden=false;
  banner.innerHTML='<span>Existe uma cópia de recuperação deste rascunho, guardada em '+esc(date)+'.</span> <button type="button" class="outline-button" data-action="restore-editor-recovery">Recuperar alterações</button>';
}
function restoreEditorRecovery(){
  const form=root.querySelector('form[data-form="draft"]');
  if(!form)return;
  let recovery=null;
  try{recovery=JSON.parse(localStorage.getItem(editorRecoveryKey())||"null");}catch(_){}
  if(!recovery?.fields)throw new Error("Não foi encontrada uma cópia de recuperação.");
  state.editorClientDraftId=recovery.discoveryId?null:(isValidClientDraftId(recovery.clientDraftId)?recovery.clientDraftId:null);
  for(const [name,value] of Object.entries(recovery.fields)){
    const field=form.elements.namedItem(name);
    if(!field)continue;
    if(field.type==="checkbox")field.checked=Boolean(value);
    else field.value=String(value??"");
  }
  for(const [locale,version] of Object.entries(recovery.translations||{})){
    addEditorTranslationCard(locale,version);
    const card=form.querySelector('[data-translation-card="'+CSS.escape(locale)+'"]');
    if(!card)continue;
    for(const [key,value] of Object.entries(version||{})){
      const field=card.querySelector('[data-translation-field="'+CSS.escape(key)+'"]');
      if(field)field.value=String(value??"");
    }
  }
  updateEditorLivePreview({target:document.getElementById("draft-title")});
  scheduleEditorAutosave();
  const banner=document.getElementById("editor-recovery-banner");
  if(banner){banner.hidden=true;banner.innerHTML="";}
  setEditorAutosaveStatus("Cópia recuperada neste dispositivo. A sincronizar…");
}
function buildEditorAutosavePayload(form){
  const fields=Object.fromEntries(new FormData(form).entries());
  const language=DISCOVERY_LOCALES.some(item=>item.code===fields.language_code)?fields.language_code:(["multi","other"].includes(fields.language_code)?fields.language_code:"en");
  const details={
    ...(state.editingDraft?.details||{}),
    ...readSchemaDetails(form),
    translations:readEditorTranslations(form),
    seo_title_en:String(fields.seo_title_en||"").trim(),
    seo_description_en:String(fields.seo_description_en||"").trim(),
    seo_keywords_en:String(fields.seo_keywords_en||"").split(/[,\n]/).map(value=>value.trim()).filter(Boolean).slice(0,10),
    google_analytics_id:String(fields.google_analytics_id||"").trim().toUpperCase(),
    social_image_url:String(fields.social_image_url||"").trim(),
    social_image_alt_en:String(fields.social_image_alt_en||"").trim(),
    primary_action_type:fields.primary_action_type||"website",
    primary_action_label:String(fields.primary_action_label||"").trim()
  };
  const coverUrl=String(fields.cover_image_url||"").trim();
  if(coverUrl)details.cover_image_url=coverUrl;
  else delete details.cover_image_url;
  let extraLinks=[];
  let linksComplete=true;
  try{extraLinks=readEditorLinks(form);}catch(_){linksComplete=false;}
  const typedPrimary=String(fields.primary_url||"").trim();
  const firstExtra=!typedPrimary?extraLinks[0]:null;
  const primaryUrl=typedPrimary||(firstExtra?.url||"");
  const primaryType=typedPrimary?(fields.primary_action_type||"website"):(firstExtra?.type||"website");
  const primaryLabel=typedPrimary
    ? (String(fields.primary_action_label||"").trim()||editorDefaultAction(primaryType,fields.item_type||"other"))
    : (firstExtra?.label||editorDefaultAction(primaryType,fields.item_type||"other"));
  const links=[];
  if(primaryUrl&&/^https:\/\//i.test(primaryUrl))links.push({type:primaryType,label:primaryLabel,url:primaryUrl});
  for(const link of extraLinks){
    if(firstExtra===link||links.some(existing=>existing.url===link.url))continue;
    links.push({type:link.type||"other",label:link.label||editorDefaultAction(link.type,fields.item_type||"other"),url:link.url});
  }
  const tags=String(fields.tags||"").split(",").map(value=>value.trim()).filter(Boolean).slice(0,5);
  const payload={
    ...(state.editingDraft?.id?{}:{draft_id:ensureEditorClientDraftId()}),
    title:String(fields.title||"").trim(),
    tagline:String(fields.tagline||"").trim()||"Draft in progress",
    short_description:String(fields.short_description||"").trim()||"Draft in progress",
    description_markdown:String(fields.description_markdown||"").trim(),
    item_type:fields.item_type||"other",
    primary_url:primaryUrl,
    language_code:language,
    details,
    ...(fields.category_id?{categories:[{id:fields.category_id,is_primary:true}]}:{}),
    tags,
    ...(linksComplete?{links}:{})
  };
  return payload;
}
function scheduleEditorAutosave(){
  if(state.page!=="editor")return;
  const form=root.querySelector('form[data-form="draft"]');
  if(!form)return;
  saveEditorRecovery();
  editorAutosaveRetryAttempt=0;
  setEditorAutosaveStatus("Cópia local guardada · a preparar sincronização…");
  clearTimeout(editorAutosaveTimer);
  editorAutosaveTimer=setTimeout(()=>flushEditorAutosave(),1100);
}
async function flushEditorAutosave(){
  if(state.page!=="editor"||formSubmitting)return;
  const form=root.querySelector('form[data-form="draft"]');
  if(!form)return;
  if(editorAutosaveBusy){editorAutosaveQueued=true;return;}
  const payload=buildEditorAutosavePayload(form);
  if(payload.title.length<3){
    setEditorAutosaveStatus("A cópia local está guardada. O servidor começa a guardar quando o título tiver pelo menos 3 caracteres.");
    return;
  }
  if(!state.user?.emailVerified){
    setEditorAutosaveStatus("Cópia guardada neste dispositivo. Inicia sessão e confirma o email para sincronizar no servidor.");
    return;
  }
  if(state.editingDraft?.status==="published"){
    setEditorAutosaveStatus("Cópia local guardada. As alterações de uma publicação são enviadas para revisão quando escolheres Guardar alterações.");
    return;
  }
  editorAutosaveBusy=true;
  const backup=saveEditorRecovery();
  try{
    const editingId=state.editingDraft?.id||"";
    const endpoint=editingId?"/me/discoveries/"+encodeURIComponent(editingId):"/me/discoveries";
    const result=await apiRequest(endpoint,{method:editingId?"PATCH":"POST",body:payload});
    const serverItem=result.discovery||{};
    state.editingDraft=editingId
      ? {...(state.editingDraft||{}),...serverItem,details:payload.details,status:state.editingDraft?.status||serverItem.status}
      : serverItem;
    if(state.editingDraft?.id)state.editorClientDraftId=null;
    editorAutosaveRetryAttempt=0;
    if(state.editingDraft?.id)state.editingDraft.category_id=state.editingDraft.categories?.find(item=>item.is_primary)?.id||state.editingDraft.category_id||"";
    state.editorLinksDraftId=String(state.editingDraft?.id||"new");
    const newKey=editorRecoveryKey();
    if(backup){
      try{
        const latest=JSON.parse(localStorage.getItem(newKey)||"null")||backup;
        latest.serverSavedAt=Math.max(Number(latest.serverSavedAt||0),Number(backup.savedAt||0));
        latest.discoveryId=state.editingDraft?.id||null;
        localStorage.setItem(newKey,JSON.stringify(latest));
      }catch(_){}
      if(editingId!==""){
        const oldKey=editorRecoveryKey(editingId);
        if(oldKey!==newKey)try{localStorage.removeItem(oldKey);}catch(_){}
      }else if(state.editingDraft?.id){
        try{localStorage.removeItem(editorRecoveryKey("new"));}catch(_){}
      }
    }
    setEditorAutosaveStatus("Guardado automaticamente no servidor · "+new Date().toLocaleTimeString(document.documentElement.lang||"pt",{hour:"2-digit",minute:"2-digit"}),"success");
  }catch(error){
    const retryable=isRetryableDraftSaveFailure(error);
    const message="Sem sincronização com o servidor. "+friendly(error)+" A cópia local foi preservada.";
    if(retryable){
      editorAutosaveRetryAttempt+=1;
      const delay=getDraftAutosaveRetryDelay(editorAutosaveRetryAttempt);
      setEditorAutosaveStatus(message+" Nova tentativa automática em "+Math.round(delay/1000)+" s.","error");
      clearTimeout(editorAutosaveTimer);
      editorAutosaveTimer=setTimeout(()=>{editorAutosaveTimer=null;flushEditorAutosave();},delay);
    }else{
      setEditorAutosaveStatus(message+" Corrige o problema indicado e continua a editar para tentar novamente.","error");
    }
    console.warn("Creator draft autosave failed",{code:error?.code||"unknown",status:error?.status||0,requestId:error?.requestId||null});
  }finally{
    editorAutosaveBusy=false;
    if(editorAutosaveQueued){
      editorAutosaveQueued=false;
      clearTimeout(editorAutosaveTimer);
      editorAutosaveTimer=setTimeout(()=>flushEditorAutosave(),250);
    }else offerEditorRecovery();
  }
}
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="hidden"){
    saveEditorRecovery();
    if(state.page==="editor")flushEditorAutosave();
  }
});
window.addEventListener("pagehide",saveEditorRecovery);

function editorSchemaPrimaryUrl(details={},itemType="other"){
  const fields={
    software:["store_links"],
    music_audio:["listening_links"],
    book_writing:["reading_url","sample_url"],
    video_film:["video_url"],
    business_service:["contact_url"],
    education_project:["resource_url"],
    game:["play_url"],
    art_design:["portfolio_url"]
  }[itemType]||[];
  for(const key of fields){
    const value=details?.[key];
    const entries=Array.isArray(value)?value:[value];
    for(const entry of entries){
      const candidate=typeof entry==="string"?entry:String(entry?.url||"");
      if(/^https:\/\//i.test(candidate.trim()))return candidate.trim();
    }
  }
  return "";
}
async function saveDraft(f,{silent=false}={}){
  const previousSubmitting=formSubmitting;
  let savedToServer=false;
  formSubmitting=true;
  try{
  await waitForEditorAutosave();
  const form=root.querySelector('form[data-form="draft"]');
  const data={
    title:(f.title||"").trim(),
    tagline:(f.tagline||"").trim(),
    short_description:(f.short_description||"").trim(),
    description_markdown:(f.description_markdown||"").trim(),
    item_type:f.item_type||"other",
    primary_url:(f.primary_url||"").trim(),
    cover_image_url:(f.cover_image_url||"").trim(),
    category_id:f.category_id||"",
    language_code:f.language_code||"pt",
    tags:(f.tags||"").split(",").map(x=>x.trim()).filter(Boolean).slice(0,5),
    details:form?readSchemaDetails(form):{}
  };
  if(data.title.length<3||data.tagline.length<5||data.short_description.length<20)
    throw new Error("Preenche o nome, a frase de apresentação e uma descrição curta com pelo menos 20 caracteres.");
  if(data.primary_url&&!/^https:\/\//i.test(data.primary_url))
    throw new Error("A ligação principal deve começar por https://.");
  if(data.cover_image_url&&!/^https:\/\//i.test(data.cover_image_url))
    throw new Error("O URL da capa deve começar por https://.");
  const seoTitle=(f.seo_title_en||"").trim();
  const seoDescription=(f.seo_description_en||"").trim();
  const socialImageAlt=(f.social_image_alt_en||"").trim();
  const seoKeywords=(f.seo_keywords_en||"").split(/[,\n]/).map(value=>value.trim()).filter(Boolean).slice(0,10);
  const details={
    ...data.details,
    translations:readEditorTranslations(form),
    seo_title_en:seoTitle,
    seo_description_en:seoDescription,
    seo_keywords_en:seoKeywords,
    google_analytics_id:String(f.google_analytics_id||"").trim().toUpperCase(),
    social_image_alt_en:socialImageAlt,
    primary_action_type:f.primary_action_type||"website",
    primary_action_label:(f.primary_action_label||"").trim()
  };
  const publicSlug=String(f.public_slug||"").trim();
  if(publicSlug)details.public_slug=publicSlug;
  else delete details.public_slug;
  const createdByName=String(f.created_by_name||"").trim();
  if(createdByName)details.created_by_name=createdByName;
  else delete details.created_by_name;
  delete details.social_image_url;
  if(data.cover_image_url)details.cover_image_url=data.cover_image_url;
  else delete details.cover_image_url;

  const existingMedia=Array.isArray(state.editingDraft?.media)?state.editingDraft.media:[];
  const currentCover=existingMedia.find(media=>["cover","logo"].includes(media.role||media.media_role)&&media.moderation_status==="pending")||existingMedia.find(media=>["cover","logo"].includes(media.role||media.media_role))||null;
  const sameImageKitCover=currentCover?.source_type==="imagekit"&&
    data.cover_image_url===String(currentCover.url||currentCover.asset_url||"");
  const externalCover=existingMedia.find(media=>media&&media.source_type!=="imagekit"&&["cover","logo"].includes(media.role||media.media_role));
  const media=data.cover_image_url&&!sameImageKitCover
    ? [{role:"cover",url:data.cover_image_url,alt_text:data.title}]
    : (externalCover?[{role:"cover",url:externalCover.url||externalCover.asset_url,alt_text:externalCover.alt_text||data.title}].filter(item=>item.url):[]);
  const replaceCover=Boolean(data.cover_image_url&&!sameImageKitCover);

  const extraLinks=form?readEditorLinks(form):(Array.isArray(state.editorLinks)?state.editorLinks:[]);
  const firstExtra=!data.primary_url?extraLinks[0]:null;
  const schemaPrimary=editorSchemaPrimaryUrl(data.details,data.item_type);
  const primaryUrl=data.primary_url||(firstExtra?.url||schemaPrimary||"");
  const primaryType=data.primary_url?(f.primary_action_type||"website"):(firstExtra?.type||(schemaPrimary?(f.primary_action_type||"website"):"website"));
  const primaryLabel=data.primary_url
    ? (String(f.primary_action_label||"").trim()||editorDefaultAction(primaryType,data.item_type))
    : (firstExtra?.label||(schemaPrimary?(String(f.primary_action_label||"").trim()||editorDefaultAction(primaryType,data.item_type)):editorDefaultAction(primaryType,data.item_type)));
  const links=[];
  if(primaryUrl)links.push({type:primaryType,label:primaryLabel,url:primaryUrl});
  for(const link of extraLinks){
    if(firstExtra===link||links.some(existing=>existing.url===link.url))continue;
    links.push({type:link.type||"other",label:link.label||editorDefaultAction(link.type,data.item_type),url:link.url});
  }
  if(links.length>8)throw new Error("Podes guardar no máximo 8 ligações.");
  if(primaryUrl&&!/^https:\/\//i.test(primaryUrl))throw new Error("A ligação principal deve começar por https://.");

  const body={
    ...(state.editingDraft?.id?{}:{draft_id:ensureEditorClientDraftId()}),
    title:data.title,
    tagline:data.tagline,
    short_description:data.short_description,
    description_markdown:data.description_markdown,
    item_type:data.item_type,
    primary_url:primaryUrl,
    language_code:data.language_code,
    details,
    ...(data.category_id?{categories:[{id:data.category_id,is_primary:true}]}:{}),
    ...(data.tags.length?{tags:data.tags}:{}),
    media,
    replace_cover:replaceCover,
    links
  };
  const editing=state.editingDraft&&state.editingDraft.id;
  const endpoint=editing?"/me/discoveries/"+encodeURIComponent(state.editingDraft.id):"/me/discoveries";
  const saved=await apiRequest(endpoint,{method:editing?"PATCH":"POST",body});
  state.editingDraft=saved.discovery||state.editingDraft;
  if(state.editingDraft?.id)state.editorClientDraftId=null;
  if(!state.editingDraft?.id)throw new Error("O rascunho foi guardado, mas não foi possível abrir o editor.");
  state.editingDraft.category_id=state.editingDraft.categories?.find(item=>item.is_primary)?.id||data.category_id||"";
  state.editorType=state.editingDraft.item_type||data.item_type;
  state.editorLinks=links.filter(link=>link.url!==primaryUrl).map(link=>({...link}));
  state.editorLinksDraftId=String(state.editingDraft.id);
  if(form){
    state.editingDraft.details=details;
    state.editingDraft.links=links;
    state.editingDraft.primary_url=primaryUrl;
  }
  const recovered=saveEditorRecovery();
  if(recovered){
    recovered.discoveryId=state.editingDraft.id;
    recovered.serverSavedAt=recovered.savedAt;
    try{localStorage.setItem(editorRecoveryKey(),JSON.stringify(recovered));}catch(_){}
    try{localStorage.removeItem(editorRecoveryKey("new"));}catch(_){}
  }
  setEditorAutosaveStatus("Guardado no servidor · "+new Date().toLocaleTimeString(document.documentElement.lang||"pt",{hour:"2-digit",minute:"2-digit"}),"success");
  if(!silent)toast("Rascunho guardado com sucesso.","success");
  savedToServer=true;
  }finally{
    formSubmitting=previousSubmitting;
    if(!savedToServer&&state.page==="editor")scheduleEditorAutosave();
  }
}
async function submitDraft(id){
  const rights=document.getElementById("draft-rights");
  if(!rights?.checked)throw new Error("Confirma os direitos de publicação antes de enviar.");
  const previousSubmitting=formSubmitting;
  formSubmitting=true;
  try{
    await waitForEditorAutosave();
    const form=root.querySelector('form[data-form="draft"]');
    if(form){
      const f=Object.fromEntries(new FormData(form).entries());
      const missing=getMissingPrimaryDraftFields(f);
      if(missing.length){
        const language=editorSourceLocale(f.language_code||"en");
        const languageLabel=DISCOVERY_LOCALES.find(item=>item.code===language)?.label||language;
        throw new Error("A versão principal ("+languageLabel+") ainda está incompleta. Preenche: "+
          missing.map(item=>item.label+(item.key==="description_markdown"?" (mínimo de 80 caracteres)":"")).join(", ")+".");
      }
      if(!(f.category_id||"").trim())throw new Error("Escolhe pelo menos uma categoria.");
      const tags=(f.tags||"").split(",").map(value=>value.trim()).filter(Boolean);
      if(!tags.length)throw new Error("Adiciona pelo menos uma etiqueta.");
      const cover=(f.cover_image_url||"").trim();
      const hasStoredCover=(state.editingDraft?.media||[]).some(media=>
        ["cover","logo"].includes(media.role||media.media_role)&&Boolean(media.url||media.asset_url));
      if(!cover&&!hasStoredCover)throw new Error("Carrega uma imagem de capa ou cola um URL HTTPS.");
      const schemaDetails=readSchemaDetails(form);
      const primary=(f.primary_url||"").trim()||readEditorLinks(form)[0]?.url||editorSchemaPrimaryUrl(schemaDetails,f.item_type);
      if(!/^https:\/\//i.test(primary))throw new Error("Adiciona uma ligação principal HTTPS.");
      validateEditorTranslations(readEditorTranslations(form));
      await saveDraft(f,{silent:true});
    }
    const discoveryId=state.editingDraft?.id||id;
    if(!discoveryId)throw new Error("Guarda primeiro o rascunho.");
    const publishedEdit=state.editingDraft?.status==="published";
    await apiRequest("/me/discoveries/"+encodeURIComponent(discoveryId)+(publishedEdit?"/submit-edit":"/submit"),{method:"POST",body:{rights_confirmed:true}});
    await loadDrafts();
    showPage("studio");
    toast(document.documentElement.lang==="en"?"Project submitted for review. Its public link will appear in Creator Studio after approval.":"Projeto enviado para revisão. A ligação pública aparecerá no Creator Studio após a aprovação.","success");
  }finally{
    formSubmitting=previousSubmitting;
    if(state.page==="editor"&&!previousSubmitting)scheduleEditorAutosave();
  }
}
function friendly(e){
  const code=e?.code||"";
  const raw=String(e?.message||"");
  const fieldLabels={title:"nome da descoberta",tagline:"frase de apresentação",short_description:"descrição curta",description_markdown:"descrição completa",primary_url:"ligação principal",store_links:"URLs oficiais de instalação ou origem",listening_links:"URLs para ouvir",categories:"categoria",tags:"etiquetas",cover:"imagem de capa",creator_rights_confirmation:"confirmação de direitos"};
  if(code==="submission_incomplete"&&Array.isArray(e.details?.errors)){
    const missing=[...new Set(e.details.errors.map(item=>{
      const field=String(item.field||"");
      if(field.startsWith("translation:")){
        const locale=field.slice("translation:".length);
        const localeLabel=DISCOVERY_LOCALES.find(entry=>entry.code===locale)?.label||locale;
        const labels={title:"título",tagline:"frase",short_description:"descrição curta",description_markdown:"descrição completa"};
        const parts=(item.missing||[]).map(key=>labels[key]||key);
        return "versão "+localeLabel+(parts.length?" ("+parts.join(", ")+")":"");
      }
      return fieldLabels[field]||field;
    }).filter(Boolean))];
    if(missing.length)return "Ainda faltam estes requisitos para revisão: "+missing.join(", ")+".";
  }
  if(code==="rate_limit_exceeded")return "Recebeste demasiados pedidos em pouco tempo. A submissão não foi duplicada; aguarda alguns minutos antes de tentar novamente.";
  if(code==="creator_daily_submission_limit")return "Atingiste o limite diário de submissões. Os rascunhos continuam guardados e podes enviá-los quando o limite for renovado.";
  if(code==="rate_limit_exceeded")return "Recebeste demasiados pedidos em pouco tempo. A submissão não foi duplicada; aguarda alguns minutos antes de tentar novamente.";
  if(code==="creator_daily_submission_limit")return "Atingiste o limite diário de submissões. Os rascunhos continuam guardados e podes enviá-los quando o limite for renovado.";
  if(code==="discover_api_unavailable")return "O serviço do Discover encontrou uma falha temporária. A tua cópia local continua protegida."+(e.requestId?" Referência técnica: "+e.requestId+".":"");
  if(code==="network_error"||code==="request_timeout")return raw;
  const messages={
    "auth/invalid-email":"O endereço de email não é válido.","auth/user-not-found":"Email ou palavra-passe incorretos.","auth/wrong-password":"Email ou palavra-passe incorretos.","auth/invalid-credential":"Email ou palavra-passe incorretos.","auth/email-already-in-use":"Este email já tem uma conta. Experimenta iniciar sessão.","auth/weak-password":"Escolhe uma palavra-passe mais forte.","auth/too-many-requests":"Muitas tentativas. Aguarda um pouco e tenta novamente.","auth/network-request-failed":"Sem ligação à internet. Verifica os dados móveis ou Wi-Fi.","auth/popup-closed-by-user":"O início de sessão Google foi cancelado.",
    "image_upload_not_configured":"O serviço de imagens não está configurado no Worker.","imagekit_endpoint_invalid":"O endereço do armazenamento de imagens está mal configurado.","imagekit_verification_failed":"A imagem chegou ao ImageKit, mas não foi possível confirmá-la. Atualiza o editor antes de repetir.","unsupported_image_type":"Este formato de imagem não é aceite.","unsupported_uploaded_image_type":"Formato de imagem não aceite pelo armazenamento.","uploaded_file_is_not_an_image":"O ficheiro enviado não foi reconhecido como imagem.","uploaded_image_exceeds_limit":"A imagem ultrapassa o limite permitido depois do envio.","image_too_large":"A imagem ultrapassa o limite permitido pelo servidor.","one_cover_only":"Cada descoberta aceita apenas uma imagem de capa.","too_many_gallery_images":"A galeria já atingiu o limite de imagens.","push_sender_not_configured":"O envio push ainda não está configurado no Worker Cloudflare.","no_push_subscribers":"Ainda não há utilizadores que tenham autorizado notificações.","creator_profile_required":"Cria primeiro o teu perfil de criador.","verified_email_required":"Confirma o teu endereço de email para guardar e publicar descobertas.","database_unavailable":"A base de dados do Discover está temporariamente indisponível.","submissions_closed":"O envio de descobertas está temporariamente fechado."
  };
  if(/invalid signature parameter/i.test(raw)||code==="imagekit_invalid_signature_parameter")return "O ImageKit rejeitou a assinatura. Confirma no Cloudflare Worker se IMAGEKIT_PRIVATE_KEY e IMAGEKIT_PUBLIC_KEY pertencem à mesma conta ImageKit e não incluem espaços ou aspas extras.";
  return messages[code]||raw||"Não foi possível concluir a operação. Tenta novamente.";
}

async function submitReview(data){
  const item=state.detail;
  if(!item?.slug)throw new Error("Abre primeiro um projeto.");
  if(!state.user||!state.user.emailVerified)throw new Error("Inicia sessão e confirma o teu email para avaliar.");
  const rating=Number(data.rating);
  if(!Number.isInteger(rating)||rating<1||rating>5)throw new Error("Escolhe uma classificação entre 1 e 5 estrelas.");
  const reviewText=String(data.review_text||"").trim();
  if(reviewText&&reviewText.length<8)throw new Error("Uma crítica escrita deve ter pelo menos 8 caracteres.");
  await apiRequest("/public/discoveries/"+encodeURIComponent(item.slug)+"/reviews",{method:"POST",body:{rating,review_text:reviewText}});
  await loadDetail(item.slug,item,{history:false});
  toast("A tua avaliação foi publicada.","success");
}

async function submitForm(e){
  const form=e.target.closest("form[data-form]");
  if(!form)return;
  e.preventDefault();
  if(formSubmitting)return;
  formSubmitting=true;
  const kind=form.dataset.form;
  const data=Object.fromEntries(new FormData(form).entries());
  const button=form.querySelector('button[type="submit"]');
  const originalMarkup=button?.innerHTML||"";
  if(button){
    button.disabled=true;
    button.classList.add("is-loading");
    button.innerHTML='<span class="button-spinner" aria-hidden="true"></span><span> '+(document.documentElement.lang==="en"?"Processing…":"A processar…")+'</span>';
  }
  try{
    if(kind==="auth"){
      if(!configured)throw new Error("O Firebase ainda não está configurado.");
      if(state.authMode==="register"){
        const credential=await createUserWithEmailAndPassword(auth,data.email.trim(),data.password);
        if(data.name)await updateProfile(credential.user,{displayName:data.name.trim()});
        await sendEmailVerification(credential.user);
        const target=document.getElementById("auth-message");
        if(target)target.innerHTML='<div class="success">Conta criada. Enviámos um link de confirmação para '+esc(credential.user.email)+'. Confirma o email antes de utilizar as funcionalidades da conta.</div>';
      }else{
        const credential=await signInWithEmailAndPassword(auth,data.email.trim(),data.password);
        if(!credential.user.emailVerified){
          await sendEmailVerification(credential.user);
          const target=document.getElementById("auth-message");
          if(target)target.innerHTML='<div class="notice">Enviámos uma ligação de confirmação para '+esc(credential.user.email)+'.</div>';
        }else{
          await syncAccount(credential.user);
          state.modal="";
          toast("Sessão iniciada.","success");
          render();
        }
      }
    }else if(kind==="creator"){
      if(!state.user||!state.user.emailVerified)throw new Error("Confirma primeiro o teu email.");
      await createCreator(data);
    }else if(kind==="draft"){
      await saveDraft(data);
    }else if(kind==="review"){
      await submitReview(data);
    }else if(kind==="admin-notification"){
      await sendAdminNotification(data);
    }
  }catch(error){
    const target=kind==="auth"?document.getElementById("auth-message"):null;
    if(target)target.innerHTML='<div class="error">'+esc(friendly(error))+'</div>';
    else toast(friendly(error),"error");
  }finally{
    if(button&&document.body.contains(button)){
      button.disabled=false;
      button.classList.remove("is-loading");
      button.innerHTML=originalMarkup;
    }
    formSubmitting=false;
    if(pendingRender&&!editableFieldFocused())render(true);
  }
}
async function copyTextValue(value){
  const textValue=String(value||"");
  try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(textValue);return;}}catch(_){}
  const field=document.createElement("textarea");
  field.value=textValue;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";
  document.body.appendChild(field);field.select();
  const copied=document.execCommand("copy");field.remove();
  if(!copied)throw new Error("Não foi possível copiar a ligação neste navegador.");
}
async function clickAction(e){const b=e.target.closest("[data-action]");if(!b)return;const a=b.dataset.action;if(b.tagName==="A"&&a!=="track-outbound")e.preventDefault();try{
 if(a==="editor-step"){setEditorStep(Number(b.dataset.step));}
 else if(a==="editor-next"){setEditorStep(Math.min(4,(state.editorStep||0)+1));scheduleEditorAutosave();}
 else if(a==="editor-previous"){setEditorStep(Math.max(0,(state.editorStep||0)-1));}
 else if(a==="translation-add"){
   const locale=document.getElementById("draft-translation-language")?.value||"";
   if(!locale)throw new Error("Escolhe primeiro um idioma.");
   addEditorTranslationCard(locale,{});
   scheduleEditorAutosave();
 }else if(a==="translation-remove"){
   const form=root.querySelector('form[data-form="draft"]');
   form?.querySelector('[data-translation-card="'+CSS.escape(b.dataset.locale||"")+'"]')?.remove();
   const list=document.getElementById("editor-translation-list");
   if(list&&!list.querySelector("[data-translation-card]"))list.innerHTML='<p class="editor-translation-empty">Ainda não adicionaste outras línguas. A versão principal usa o idioma selecionado na apresentação.</p>';
   refreshEditorTranslationPicker();
   scheduleEditorAutosave();
 }else if(a==="restore-editor-recovery"){
   restoreEditorRecovery();
 }
 if(a==="legal-page"){e.preventDefault();showPage(b.dataset.doc||"privacy");}
  else if(a==="search-prompt"){const field=document.getElementById("search-input");if(field){field.value=b.dataset.query||"";await searchInput({target:field});}}else if(a==="home-scroll"){document.getElementById(b.dataset.target||"nd-featured")?.scrollIntoView({behavior:"smooth",block:"start"});}
 else if(a==="tab")showPage(["discover","categories","create","saved","profile"][Number(b.dataset.tab)]||"discover");else if(a==="category"){
  state.category=b.dataset.category||"Todos";
  state.itemType=String(b.dataset.itemType||"");
  state.feedSort="newest";
  const category=state.categories.find(item=>item.name===state.category);
  const url=new URL(b.getAttribute("href")||"/",location.origin);
  const routeSlug=url.pathname.split("/").filter(Boolean)[1]||"";
  const slug=category?.slug||routeSlug;
  state.page=slug?"category":"discover";
  state.pendingScrollRestoreY=null;
  history.pushState({ndPage:state.page,ndCategory:state.category,ndCategorySlug:slug,ndItemType:state.itemType,ndFeedSort:state.feedSort,ndScrollY:0},"",url.pathname+url.search);
  window.scrollTo({top:0,behavior:"auto"});
  await loadDiscoveries(true);
}else if(a==="feed-mode"){state.feedSort=["popular","featured"].includes(b.dataset.mode)?b.dataset.mode:"newest";state.category="Todos";state.itemType="";state.page="discover";await loadDiscoveries(true);}else if(a==="theme"){state.theme=state.theme==="dark"?"light":"dark";localStorage.setItem("nd-theme",state.theme);render();}else if(a==="saver"){state.dataSaver=!state.dataSaver;localStorage.setItem("nd-saver",String(state.dataSaver));render();}else if(a==="notifications"){state.modal="notifications";render();}else if(a==="notifications-profile"){state.modal="";showPage("profile");}else if(a==="search"){state.modal="search";state.searchResults=[];render();setTimeout(()=>document.getElementById("search-input")?.focus(),50);}else if(a==="close-modal"){if(e.target===b||b.classList.contains("modal-close")){state.modal="";render();}}else if(a==="auth"){state.modal="auth";state.authMode="login";state.showPassword=false;render();}else if(a==="auth-mode"){state.authMode=b.dataset.mode;state.showPassword=false;render();}else if(a==="toggle-password"){
  state.showPassword=!state.showPassword;
  const field=document.getElementById("auth-password");
  const toggle=root.querySelector(".password-toggle");
  if(field){
    const start=field.selectionStart,end=field.selectionEnd;
    field.type=state.showPassword?"text":"password";
    field.focus({preventScroll:true});
    if(start!==null&&end!==null)try{field.setSelectionRange(start,end);}catch(_){}
  }
  if(toggle){
    toggle.textContent=state.showPassword?"◉":"◎";
    toggle.setAttribute("aria-label",state.showPassword?"Ocultar palavra-passe":"Mostrar palavra-passe");
  }
}else if(a==="google"){if(!configured)throw new Error("O Firebase ainda não está configurado.");const r=await signInWithPopup(auth,new GoogleAuthProvider());await syncAccount(r.user);state.modal="";await loadAccount();toast("Sessão iniciada com Google.","success");}else if(a==="reset-password"){const email=document.querySelector('form[data-form="auth"] input[name="email"]')?.value||"";if(!email.includes("@"))throw new Error("Escreve primeiro o teu endereço de email.");await sendPasswordResetEmail(auth,email.trim());document.getElementById("auth-message").innerHTML='<div class="success">Enviámos uma ligação para redefinir a palavra-passe.</div>';}else if(a==="logout"){await signOut(auth);state.creator=null;state.saved=[];showPage("discover");toast("Sessão terminada.","success"); }else if(a==="copy-discovery-link"){
   const slug=String(b.dataset.slug||"").trim();
   if(!slug)throw new Error("Esta descoberta ainda não tem uma ligação pública.");
   const publicUrl=new URL("/discovery/"+encodeURIComponent(slug),location.origin).toString();
   await copyTextValue(publicUrl);
   toast(document.documentElement.lang==="en"?"Public discovery link copied.":"Ligação pública copiada.","success");
  }else if(a==="copy-creator-profile"){
   const handle=String(b.dataset.handle||state.creator?.handle||"").trim().toLowerCase();
   if(!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(handle))throw new Error("Este perfil ainda não tem uma ligação pública válida.");
   const profileUrl=new URL("/creator/"+encodeURIComponent(handle),location.origin).toString();
   await copyTextValue(profileUrl);
   toast(document.documentElement.lang==="en"?"Public creator profile link copied.":"Ligação do perfil público copiada.","success");
  }else if(a==="save-creator-analytics"){
   const field=document.getElementById("creator-ga4-id");
   const measurementId=String(field?.value||"").trim().toUpperCase();
   if(measurementId&&!/^G-[A-Z0-9]{6,20}$/.test(measurementId))throw new Error("O Measurement ID deve ter o formato G-XXXXXXXXXX.");
   b.disabled=true;
   const result=await apiRequest("/me/creator-profile/analytics",{method:"PATCH",body:{measurement_id:measurementId}});
   state.creator={...(state.creator||{}),google_analytics_id:result.measurement_id||""};
   render();
   toast(measurementId?"Google Analytics ligado ao teu perfil de criador.":"Google Analytics removido do teu perfil.","success");
  }else if(a==="share-discovery"){
   const slug=String(b.dataset.slug||"").trim();
   if(!slug)throw new Error("Esta descoberta não tem uma ligação pública.");
   const url=location.origin+location.pathname;
   if(navigator.share){
     try{
       await navigator.share({title:state.detail?.name||"Nexauren Discover",text:state.detail?.description||"",url});
       trackDiscoveryMetric(slug,"share");
     }catch(error){if(error?.name!=="AbortError")throw error;}
   }else{
     await copyTextValue(url);
     trackDiscoveryMetric(slug,"share");
     toast(document.documentElement.lang==="en"?"Discovery link copied.":"Ligação da descoberta copiada.","success");
   }
  }else if(a==="track-outbound"){
   trackDiscoveryMetric(String(b.dataset.slug||""),String(b.dataset.event||"outbound_click"));
  }else if(a==="save-discovery-analytics"){
  const id=b.dataset.id;
  const field=document.getElementById("ga4-"+String(id||"").replace(/[^a-z0-9-]/gi,""));
  if(!id||!field)throw new Error("Não foi possível encontrar o campo Google Analytics desta descoberta.");
  const measurementId=String(field.value||"").trim().toUpperCase();
  if(measurementId&&!/^G-[A-Z0-9]{6,20}$/.test(measurementId))throw new Error("O Measurement ID deve ter o formato G-XXXXXXXXXX.");
  b.disabled=true;
  const result=await apiRequest("/me/discoveries/"+encodeURIComponent(id)+"/analytics",{method:"PATCH",body:{measurement_id:measurementId}});
  const row=state.drafts.find(item=>item.id===id);
  if(row)row.details={...(row.details||{}),google_analytics_id:result.measurement_id||""};
  render();
  toast(measurementId?"Measurement ID guardado.":"Medição Google removida desta descoberta.","success");
 }else if(a==="reload-account"){
  state.creatorLoading=true;state.creatorLoadError="";render();
  try{await syncAccount(state.user);if(state.page==="studio"&&state.creator)await loadDrafts();}
  catch(error){state.creatorLoadError=friendly(error);}
  finally{state.creatorLoading=false;render();}
 }else if(a==="creator-profile"){const handle=b.dataset.handle;if(handle)await loadCreatorProfile(handle);}else if(a==="open-item")await loadDetail(b.dataset.slug||b.dataset.id);else if(a==="toggle-save")await toggleSaved(b.dataset.id);else if(a==="toggle-like")await toggleLike(b.dataset.id);else if(a==="follow-creator"){
  const handle=b.dataset.handle||"";
  const profile=state.publicCreator?.handle===handle?state.publicCreator:state.creators.find(item=>item.handle===handle);
  const wasFollowing=profile?.is_following===true;
  const followed=await toggleFollow(handle);
  if(state.page==="creator-public"&&state.publicCreator)await loadCreatorProfile(state.publicCreator.handle,{history:false});
  if(followed===true&&!wasFollowing&&state.user?.emailVerified){
    if(typeof Notification!=="undefined"&&Notification.permission==="granted"&&messagingVapidKey){
      try{await enablePushNotifications();}
      catch(error){toast(error.message||"Não foi possível activar as notificações.","notice");}
    }else if(typeof Notification!=="undefined"&&Notification.permission==="default"){
      state.modal="notifications";render();
    }
  }
}else if(a==="refresh-creators"){await loadCreators();render();}else if(a==="back"){if(state.page==="detail"&&history.state?.ndFrom)history.back();else showPage("discover");}else if(a==="more")await loadDiscoveries(false);else if(a==="retry-detail")await loadDetail(b.dataset.slug||state.detailSlug,null,{history:false});else if(a==="retry")await loadDiscoveries(true);else if(a==="saved")showPage("saved");else if(a==="creator-start"){if(!state.user){state.modal="auth";render();return;}if(!state.user.emailVerified)throw new Error("Confirma o teu email para ativar um perfil de criador.");if(state.creator)showPage("studio");else showPage("creator-setup");}else if(a==="studio")showPage("studio");else if(a==="enable-push")await enablePushNotifications();else if(a==="refresh-account")await loadAccount();else if(a==="discover-following")showPage("following");else if(a==="following-more")await loadFollowing(false);else if(a==="new-draft"){state.editingDraft=null;state.editorType="software";state.editorLinks=[];state.editorLinksDraftId="new";showPage("editor");}else if(a==="delete-discovery"){
  const id=b.dataset.id;
  if(!id)throw new Error("Não foi possível identificar a descoberta.");
  if(!confirm("Eliminar definitivamente esta descoberta e os seus ficheiros? Esta ação não pode ser desfeita."))return;
  await apiRequest("/me/discoveries/"+encodeURIComponent(id)+"/permanent",{method:"DELETE"});
  await loadDrafts();toast("Descoberta eliminada definitivamente.","success");
}else if(a==="edit-draft"){const row=state.drafts.find(x=>x.id===b.dataset.id);if(!row)throw new Error("Rascunho não encontrado.");if(!["draft","changes_requested","published"].includes(row.status))throw new Error("Este projecto não está editável.");const result=await apiRequest("/me/discoveries/"+encodeURIComponent(row.id));state.editingDraft=result.discovery||row;state.editingDraft.category_id=state.editingDraft.categories?.find(x=>x.is_primary)?.id||"";state.editorType=state.editingDraft.item_type||"software";state.editorLinksDraftId=null;showPage("editor");}else if(a==="editor-add-link"){
  const form=root.querySelector('form[data-form="draft"]');
  if(!form)throw new Error("Abre o editor antes de adicionar ligações.");
  const rows=Array.from(form.querySelectorAll("[data-editor-link-row]"));
  const current=rows.map(row=>({
    type:row.querySelector(".editor-link-type")?.value||"other",
    label:row.querySelector(".editor-link-label")?.value||"",
    url:row.querySelector(".editor-link-url-input")?.value||""
  }));
  const primary=document.getElementById("draft-url")?.value.trim()||"";
  if(current.length+(primary?1:0)>=8)throw new Error("O limite é de 8 ligações no total.");
  state.editorLinks=current.concat([{type:"website",label:"",url:""}]);
  state.editorLinksDraftId=state.editingDraft?.id?String(state.editingDraft.id):"new";
  pendingFormKind="draft";
  render(true);
}else if(a==="editor-remove-link"){
  const form=root.querySelector('form[data-form="draft"]');
  const index=Number(b.dataset.index);
  const rows=Array.from(form?.querySelectorAll("[data-editor-link-row]")||[]);
  state.editorLinks=rows.filter((row,i)=>i!==index).map(row=>({
    type:row.querySelector(".editor-link-type")?.value||"other",
    label:row.querySelector(".editor-link-label")?.value||"",
    url:row.querySelector(".editor-link-url-input")?.value||""
  }));
  state.editorLinksDraftId=state.editingDraft?.id?String(state.editingDraft.id):"new";
  pendingFormKind="draft";
  render(true);
}else if(a==="editor-import-links"){
  const form=root.querySelector('form[data-form="draft"]');
  if(!form)throw new Error("Abre o editor antes de adicionar ligações.");
  const pasted=document.getElementById("editor-bulk-urls")?.value||"";
  const urls=pasted.split(/[\r\n;]+/).map(value=>value.trim()).filter(Boolean);
  if(!urls.length)throw new Error("Cola pelo menos um URL, um por linha.");
  const rows=Array.from(form.querySelectorAll("[data-editor-link-row]"));
  const current=rows.map(row=>({
    type:row.querySelector(".editor-link-type")?.value||"other",
    label:row.querySelector(".editor-link-label")?.value||"",
    url:row.querySelector(".editor-link-url-input")?.value||""
  }));
  const primary=document.getElementById("draft-url")?.value.trim()||"";
  const seen=new Set([primary,...current.map(link=>link.url.trim())].filter(Boolean));
  const newUrls=[...new Set(urls)].filter(url=>!seen.has(url));
  if(urls.some(url=>!/^https:\/\//i.test(url)))throw new Error("Todos os links devem começar por https://.");
  if(!newUrls.length)throw new Error("Esses links já estão adicionados.");
  const available=8-(primary?1:0)-current.length;
  if(newUrls.length>available)throw new Error("Só podes adicionar mais "+Math.max(0,available)+" ligação(ões). O limite é 8.");
  state.editorLinks=current.concat(newUrls.map(url=>({type:"website",label:"",url})));
  state.editorLinksDraftId=state.editingDraft?.id?String(state.editingDraft.id):"new";
  pendingFormKind="draft";
  render(true);
  toast(newUrls.length+" ligação(ões) adicionada(s).","success");

}else if(a==="submit-draft"){if(formSubmitting)return;b.disabled=true;try{await submitDraft(b.dataset.id);}finally{if(document.body.contains(b))b.disabled=false;}}else if(a==="info")showPage("info");else if(a==="resend-verification"){await sendEmailVerification(state.user);toast("Enviámos outra ligação de confirmação.","success");}else if(a==="refresh-verification"){await reload(state.user);state.user=auth.currentUser;if(state.user.emailVerified)await syncAccount(state.user);await loadAccount();toast(state.user.emailVerified?"Email confirmado.":"O email ainda não aparece como confirmado.","notice");}}catch(err){toast(friendly(err),"error");}}
async function searchInput(event){
  if(event.target.id!=="search-input")return;
  const field=event.target;
  const term=field.value.trim();
  const serial=++state.searchSerial;
  const en=document.documentElement.lang!=="pt";
  clearTimeout(state.searchTimer);
  const box=document.getElementById("search-results");
  if(term.length<2){
    if(box)box.innerHTML='<p class="page-subtitle">'+(en?"Enter at least two characters to search.":"Escreve pelo menos duas letras para pesquisar.")+'</p>';
    return;
  }
  if(box)box.innerHTML=loading(en?"Searching the catalogue…":"A pesquisar no catálogo…");
  state.searchTimer=setTimeout(async()=>{
    try{
      const results=await searchDiscoveries(term);
      if(serial!==state.searchSerial)return;
      state.searchResults=results;
      const target=document.getElementById("search-results");
      if(!target)return;
      const rows=results.length
        ? results.map(item=>'<button class="search-result" data-action="search-open" data-id="'+esc(item.id)+'" style="--card-gradient:'+gradient(item)+'"><span class="list-icon">'+icon(item)+'</span><span><strong>'+esc(item.name)+'</strong><small>'+esc(item.category)+' · '+esc(item.creator)+'</small></span></button>').join("")
        : panel(en?"No results found":"Não encontrámos resultados",en?"Try a different name, category or keyword.":"Experimenta outro nome, categoria ou palavra-chave.");
      target.innerHTML=rows+searchFollowup(term,results);
    }catch(error){
      const target=document.getElementById("search-results");
      if(target)target.innerHTML=panel(
        en?"Search is temporarily unavailable":"Pesquisa temporariamente indisponível",
        en?"Check your connection and try again.":"Verifica a ligação à internet e tenta novamente."
      );
      console.warn("Discover search failed",{code:error?.code||"unknown",status:error?.status||0});
    }
  },300);
}
root.addEventListener("focusin",()=>clearTimeout(renderResumeTimer));
root.addEventListener("focusout",e=>{
  if(e.target&&e.target.matches("input,textarea,select"))scheduleDeferredRender();
});
root.addEventListener("dragover",e=>{
  const zone=e.target.closest("[data-editor-drop]");
  if(!zone)return;
  e.preventDefault();
  zone.classList.add("is-dragging");
});
root.addEventListener("dragleave",e=>{
  const zone=e.target.closest("[data-editor-drop]");
  if(zone&&!zone.contains(e.relatedTarget))zone.classList.remove("is-dragging");
});
root.addEventListener("drop",async e=>{
  const zone=e.target.closest("[data-editor-drop]");
  if(!zone)return;
  e.preventDefault();
  zone.classList.remove("is-dragging");
  const role=zone.dataset.editorDrop;
  const files=Array.from(e.dataTransfer?.files||[]);
  const input=zone.querySelector('input[type="file"]');
  try{await uploadEditorFileList(files,role,input);}
  catch(error){setEditorUploadStatus(error.message||"Não foi possível carregar as imagens.","error");toast(friendly(error),"error");}
});
root.addEventListener("submit",submitForm);
root.addEventListener("click",applyEditorDescriptionFormat);
root.addEventListener("click",async e=>{const b=e.target.closest('[data-action="search-open"]');if(b){const item=state.searchResults.find(x=>x.id===b.dataset.id);state.modal="";render();if(item)await loadDetail(item.id,item);return;}await clickAction(e);});
root.addEventListener("input",searchInput);
root.addEventListener("keydown",e=>{if(e.target.id==="search-input"&&e.key==="Enter")e.preventDefault();});
root.addEventListener("input",updateEditorLivePreview);
root.addEventListener("input",e=>{if(e.target.closest('form[data-form="draft"]')){updateEditorLocalePreview();scheduleEditorAutosave();}});
root.addEventListener("change",async e=>{
  if(e.target.id==="draft-preview-language"){updateEditorLocalePreview();return;}
  if(e.target.id==="draft-language"){
    const previous=editorSourceLocale(e.target.dataset.previousValue||"en");
    const next=editorSourceLocale(e.target.value);
    const occupied=root.querySelector('[data-translation-card="'+CSS.escape(next)+'"]');
    if(next!==previous&&occupied){
      e.target.value=e.target.dataset.previousValue||"en";
      toast("Já existe uma versão em "+(DISCOVERY_LOCALES.find(item=>item.code===next)?.label||next)+". Copia o conteúdo dessa versão para o idioma principal ou remove-a antes de mudar o idioma principal.","error");
      return;
    }
    e.target.dataset.previousValue=e.target.value;
    refreshEditorTranslationPicker();updateEditorLocalePreview();
  }
  if(e.target.id==="creator-avatar-file"){try{await uploadCreatorAvatar(e.target);}catch(error){toast(friendly(error),"error");}return;}
  if(e.target.id==="draft-cover-file"){try{await uploadEditorFiles(e.target,"cover");}catch(error){toast(friendly(error),"error");}return;}
  if(e.target.matches('select[data-action="language"]')){
    if(state.page==="detail"&&state.detail?.originalContent){
      setLocale(e.target.value,{userChoice:true});
      const item=state.detail.originalContent;
      const source=sourceDiscoveryLocale(item);
      const resolved=resolveDiscoveryVersion(item,e.target.value);
      const nextPath=localizedDiscoveryPath(item.slug,resolved.locale,source);
      if(nextPath!==location.pathname)history.pushState({...history.state,ndPage:"detail",ndSlug:item.slug},"",nextPath);
      await loadDetail(item.slug,item,{history:false});
      return;
    }
    const prior=state.categories.find(category=>category.name===state.category);
    const priorSlug=prior?.slug||directCategorySlug();
    const form=root.querySelector("form[data-form]");
    pendingFormKind=form?.dataset.form||null;
    e.target.blur();
    setLocale(e.target.value,{userChoice:true});
    await loadCategories();
    if(priorSlug){const selected=state.categories.find(category=>category.slug===priorSlug);state.category=selected?.name||"Todos";}
    render(true);
    return;
  }
  if(e.target.id==="draft-action-type"){
    const label=document.getElementById("draft-action-label");
    const previousAuto=label?.dataset.autoLabel||"";
    if(label&&(!label.value.trim()||label.value===previousAuto)){
      const next=editorDefaultAction(e.target.value,document.getElementById("draft-type")?.value||state.editorType||"software");
      label.value=next;
      label.dataset.autoLabel=next;
    }
    updateEditorLivePreview({target:label||e.target});
  }
  if(e.target.id==="draft-type"){
    state.editorType=e.target.value;
    const actionLabel=document.getElementById("draft-action-label");
    const previousAuto=actionLabel?.dataset.autoLabel||"";
    if(actionLabel&&(!actionLabel.value.trim()||actionLabel.value===previousAuto)){
      const next=editorDefaultAction(document.getElementById("draft-action-type")?.value||"website",state.editorType);
      actionLabel.value=next;
      actionLabel.dataset.autoLabel=next;
    }
    updateEditorLivePreview({target:actionLabel||e.target});
    const form=root.querySelector('form[data-form="draft"]');
    const fields=root.querySelector("#type-fields-container");
    if(form&&fields)fields.innerHTML=renderTypeFields(state.editorType,readSchemaDetails(form));
  }
  if(e.target.closest('form[data-form="draft"]')&&e.target.type!=="file")scheduleEditorAutosave();
});
window.addEventListener("online",()=>{if(state.page==="editor")scheduleEditorAutosave();});
let renderedLayoutSignature="";
function currentLayoutSignature(){return [innerWidth>760,innerWidth>=860,innerWidth>=1120].join(":");}
renderedLayoutSignature=currentLayoutSignature();
window.addEventListener("resize",()=>{
  const next=currentLayoutSignature();
  if(next===renderedLayoutSignature)return;
  renderedLayoutSignature=next;
  clearTimeout(render.resizeTimer);
  render.resizeTimer=setTimeout(render,120);
});

async function checkAdminAccess(){state.adminRole=null;}
async function enablePushNotifications(){
  if(!state.user?.emailVerified)throw new Error("Inicia sessão e confirma o email antes de ativar notificações.");
  if(!messagingVapidKey)throw new Error("A chave pública VAPID ainda não foi configurada no GitHub Actions.");
  if(!("Notification" in window)||!("serviceWorker" in navigator))throw new Error("Este navegador não suporta notificações push.");
  const permissionRequest=Notification.permission==="granted"?Promise.resolve("granted"):Notification.requestPermission();
  const [permission,supported]=await Promise.all([permissionRequest,isMessagingSupported()]);
  if(!supported)throw new Error("As notificações push não são suportadas neste navegador.");
  if(permission!=="granted")throw new Error("Não autorizaste as notificações do navegador.");
  const registration=await navigator.serviceWorker.register("/firebase-messaging-sw.js",{scope:"/"});
  const messaging=messagingFactory(auth.app);
  const installationId=await new Promise((resolve,reject)=>{
    let unsubscribe=()=>{};
    const timeout=setTimeout(()=>{
      unsubscribe();
      reject(new Error("O Firebase não confirmou a inscrição push. Verifica a configuração do Cloud Messaging."));
    },20000);
    unsubscribe=messagingOnRegistered(messaging,id=>{
      clearTimeout(timeout);
      unsubscribe();
      resolve(id);
    });
    messagingRegister(messaging,{vapidKey:messagingVapidKey,serviceWorkerRegistration:registration})
      .catch(error=>{
        clearTimeout(timeout);
        unsubscribe();
        reject(error);
      });
  });
  if(!installationId)throw new Error("O Firebase não devolveu um identificador de instalação.");
  await apiRequest("/me/push/register",{method:"POST",body:{installation_id:installationId,user_agent:navigator.userAgent}});
  if(!foregroundMessageListenerAttached){
    onForegroundMessage(messaging,payload=>{
      const data=payload?.data||{};
      const title=String(data.title||"Nexauren Discover").slice(0,80);
      const body=String(data.body||"Nova notificação").slice(0,240);
      if(typeof Notification!=="undefined"&&Notification.permission==="granted"&&"serviceWorker" in navigator){
        navigator.serviceWorker.ready.then(registration=>registration.showNotification(title,{
          body,
          icon:"/icons/Icon-192.png",
          badge:"/icons/Icon-192.png",
          tag:String(data.notificationId||"nexauren-discover"),
          data:{link:String(data.link||"/")}
        })).catch(()=>toast(title+" — "+body,"notice"));
      }else{
        toast(title+" — "+body,"notice");
      }
    });
    foregroundMessageListenerAttached=true;
  }
  state.pushEnabled=true;
  toast("Notificações do Discover ativadas neste navegador.","success");
  render();
}

let authListenerRevision=0;
function attachAuthListener(){
  onAuthStateChanged(auth,user=>{
    const revision=++authListenerRevision;
    state.user=user;
    state.authReady=true;
    state.authError="";
    state.creator=null;
    state.creatorLoading=Boolean(user?.emailVerified);
    state.creatorLoadError="";
    state.saved=[];
    state.adminRole=null;
    state.pushEnabled=false;
    if(!user){state.drafts=[];state.draftsLoading=false;}
    render();
    (async()=>{
      if(user?.emailVerified){
        try{await syncAccount(user);}
        catch(error){state.creatorLoadError=friendly(error);console.warn("D1 account sync unavailable",error);}
      }
      if(revision!==authListenerRevision)return;
      state.creatorLoading=false;
      await loadCreators();
      if(revision!==authListenerRevision)return;
      if(state.page==="studio"&&user?.emailVerified&&state.creator&&!state.creatorLoadError)await loadDrafts();
      if(state.page==="saved"&&user?.emailVerified)loadSaved();
      if(state.page==="profile"&&user?.emailVerified)loadAccount();
      if(state.page==="following"&&user?.emailVerified)loadFollowing(true);
      if(state.page==="creator-public"&&user?.emailVerified)loadAccount();
      render();
    })().catch(error=>{
      if(revision!==authListenerRevision)return;
      state.creatorLoading=false;state.creatorLoadError=friendly(error);
      console.error("Authentication state restoration failed",error);render();
    });
  });
}

async function initializeFirebase(){
  try{
    const firebase=await import("./firebase.js");
    auth=firebase.auth;
    configured=firebase.configured;
    onAuthStateChanged=firebase.onAuthStateChanged;
    createUserWithEmailAndPassword=firebase.createUserWithEmailAndPassword;
    signInWithEmailAndPassword=firebase.signInWithEmailAndPassword;
    GoogleAuthProvider=firebase.GoogleAuthProvider;
    signInWithPopup=firebase.signInWithPopup;
    signOut=firebase.signOut;
    sendEmailVerification=firebase.sendEmailVerification;
    sendPasswordResetEmail=firebase.sendPasswordResetEmail;
    updateProfile=firebase.updateProfile;
    reload=firebase.reload;
    try{
      await firebase.setPersistence(auth,firebase.browserLocalPersistence);
    }catch(localError){
      console.warn("Firebase localStorage persistence unavailable; trying IndexedDB persistence.",localError);
      await firebase.setPersistence(auth,firebase.indexedDBLocalPersistence);
    }
    await auth.authStateReady();
    state.user=auth.currentUser;
    state.authReady=true;
    state.creatorLoading=Boolean(state.user?.emailVerified);
    state.authError="";
    render();
    messagingVapidKey=firebase.messagingVapidKey||"";
    messagingFactory=firebase.getMessaging;
    messagingRegister=firebase.register;
    messagingOnRegistered=firebase.onRegistered;
    onForegroundMessage=firebase.onMessage;
    isMessagingSupported=firebase.isSupported;
    attachAuthListener();
  }catch(error){
    console.warn("Firebase authentication could not initialize; public Discover remains available.",error);
    state.user=null;state.authReady=true;state.authError="Não foi possível inicializar a autenticação neste navegador. Verifica a ligação e tenta novamente.";
    state.creatorLoading=false;render();
  }
}

function directDiscoverySlug(){
  const route=parseLocalizedDiscoveryPath(location.pathname);
  return route?.slug||"";
}
function directCategorySlug(){
  const match=location.pathname.match(/^\/category\/([a-z0-9-]+)\/?$/i);
  return match?match[1].toLowerCase():"";
}
function directCreatorHandle(){
  const match=location.pathname.match(/^\/creator\/([a-z0-9-]+)\/?$/i);
  return match?match[1].toLowerCase():"";
}
function directCreatorApp(){
  return location.pathname.replace(/\/+$/,"")==="/creator";
}
function directLegalPage(){const match=location.pathname.match(/^\/(info|categories|privacy|terms|community-guidelines|copyright)\/?$/i);return match?match[1].toLowerCase():"";}
function directAdminPage(){return false;}
function restoreNavigationState(navState={}){
  const page=navState.ndPage||"discover";
  state.detail=null;
  state.detailLoading=false;
  state.detailError="";
  state.publicCreator=null;
  state.publicCreatorLoading=false;
  const scrollY=Math.max(0,Number(navState.ndScrollY)||0);

  if(page==="discover"||page==="category"){
    const categorySlug=navState.ndCategorySlug||directCategorySlug();
    const category=state.categories.find(item=>item.slug===categorySlug);
    state.category=category?.name||(navState.ndCategory&&navState.ndCategory!=="Todos"?navState.ndCategory:"Todos");
    state.feedSort=["newest","featured","popular"].includes(navState.ndFeedSort)?navState.ndFeedSort:"newest";
    const restoredType=String(navState.ndItemType||new URLSearchParams(location.search).get("type")||"");
    state.itemType=["software","website","education_project","game","art_design","business_service"].includes(restoredType)?restoredType:"";
    state.page=page;
    state.pendingScrollRestoreY=state.items.length?null:scrollY;
    loadDiscoveries(true,{preserve:state.items.length>0});
    if(page==="discover"&&!state.popularItems.length)loadPopularDiscoveries();
    if(state.items.length)requestAnimationFrame(()=>window.scrollTo({top:scrollY,behavior:"auto"}));
  }else{
    state.pendingScrollRestoreY=null;
    state.page=page;
    render();
    if(page==="saved")loadSaved();
    if(page==="profile")loadAccount();
    if(page==="following")loadFollowing(true);
    if(page==="studio"&&state.creator)loadDrafts();
    requestAnimationFrame(()=>window.scrollTo({top:scrollY,behavior:"auto"}));
  }
}
window.addEventListener("popstate",event=>{
  const slug=directDiscoverySlug();
  const categorySlug=directCategorySlug();
  const creatorHandle=directCreatorHandle();
  const legalPage=directLegalPage();
  if(!slug)state.detailRequestId+=1;

  if(slug){
    loadDetail(slug,null,{history:false});
  }else if(legalPage){
    state.pendingScrollRestoreY=null;
    state.page=legalPage;
    state.detail=null;
    state.publicCreator=null;
    render();
  }else if(directCreatorApp()){
    state.pendingScrollRestoreY=null;
    state.page="studio";
    render();
    if(state.user?.emailVerified)loadDrafts();
  }else if(creatorHandle){
    state.pendingScrollRestoreY=null;
    loadCreatorProfile(creatorHandle,{history:false});
  }else{
    const navState={...(event.state||history.state||{})};
    if(!navState.ndCategorySlug&&categorySlug)navState.ndCategorySlug=categorySlug;
    restoreNavigationState(navState);
  }
});

function boot(){
  const localizedRoute=parseLocalizedDiscoveryPath(location.pathname);
  if(localizedRoute?.prefixed)setLocale(localizedRoute.locale,{userChoice:false});
  const direct=directDiscoverySlug();
  const categorySlug=directCategorySlug();
  const creatorHandle=directCreatorHandle();
  const legalPage=directLegalPage();
  const initialPage=direct?"detail":creatorHandle?"creator-public":directCreatorApp()?"studio":categorySlug?"category":legalPage||"discover";

  if(location.pathname.replace(/\/+$/,"")==="/admin")history.replaceState({page:"discover"},"","/");

  // A direct discovery URL starts on its own loading state, not on the homepage.
  state.page=initialPage;
  const initialType=new URLSearchParams(location.search).get("type")||"";
  state.itemType=["software","website","education_project","game","art_design","business_service"].includes(initialType)?initialType:"";
  if(direct){
    state.detailSlug=direct;
    state.detailLoading=true;
    state.loading=false;
  }
  if(creatorHandle)state.publicCreatorLoading=true;
  history.replaceState({
    ...(history.state||{}),
    ndPage:initialPage,
    ndSlug:direct||"",
    ndCategorySlug:categorySlug||"",
    ndCategory:"Todos",
    ndItemType:state.itemType||"",
    ndFeedSort:state.feedSort,
    ndScrollY:0,
    ndFrom:direct?(history.state?.ndFrom||null):null
  },"",location.href);

  render();
  Promise.all([loadCategories(),loadCreators(),loadFormSchemas()])
    .then(async()=>{
      if(categorySlug){
        const category=state.categories.find(item=>item.slug===categorySlug);
        state.category=category?.name||"Todos";
      }
      if(initialPage==="categories"||initialPage==="info"||initialPage==="category")
      render();
      if(direct)await loadDetail(direct,null,{history:false});
      else if(creatorHandle)await loadCreatorProfile(creatorHandle,{history:false});
      else if(directCreatorApp()){
        if(state.user?.emailVerified)await loadDrafts();
      }else if(legalPage){
        state.page=legalPage;
        render();
      }else if(initialPage==="category"){
        await loadDiscoveries(true);
      }else await Promise.all([loadDiscoveries(true),loadPopularDiscoveries()]);
    })
    .catch(error=>{
      console.error("Discover initialization failed",error);
      state.loading=false;
      state.detailLoading=false;
      render();
      toast("Alguns serviços não responderam. A plataforma continua disponível; tenta atualizar a página.","error");
    });
}
boot();
initializeFirebase();
