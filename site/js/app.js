// Firebase is intentionally loaded after the public interface starts.
// A slow or blocked Google SDK must never prevent the Discover shell from opening.
let auth = null;
let configured = false;
let onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword;
let GoogleAuthProvider, signInWithPopup, signOut, sendEmailVerification;
let sendPasswordResetEmail, updateProfile, reload;
import { SUPPORTED_LOCALES, initLocale, setLocale, localeText, t } from "./i18n.js";
initLocale();

const root=document.getElementById("app");
const state={page:"discover",theme:localStorage.getItem("nd-theme")||"dark",dataSaver:localStorage.getItem("nd-saver")==="true",category:"Todos",feedSort:"newest",categories:[],items:[],popularItems:[],saved:[],creators:[],formSchemas:null,editorType:null,user:null,creator:null,userSummary:null,followingCreators:[],followingLoading:false,followingHasMore:false,followingPage:1,publicCreator:null,publicCreatorLoading:false,creatorAnalytics:null,creatorAnalyticsLoading:false,loading:true,loadingMore:false,hasMore:false,pageNumber:1,detail:null,detailLoading:false,savedLoading:false,drafts:[],draftsLoading:false,adminItems:[],adminLoading:false,adminRole:null,adminTab:"overview",adminOverview:null,adminAnalytics:null,adminQueue:[],adminPublications:[],adminCategories:[],adminCreators:[],adminUsers:[],adminReports:[],adminRights:[],adminAudit:[],adminErrors:{},adminBusy:false,publicSummary:null,isAdmin:false,message:"",messageType:"notice",modal:"",editingDraft:null,searchResults:[],searchTimer:null,searchSerial:0,authMode:"login",accountLoading:false,showPassword:false};
const palette={software:["#20245C","#5742B8"],website:["#0D566B","#147FB2"],game:["#68265E","#B14483"],education_project:["#175F64","#179F9E"],digital_product:["#6B3BA7","#A64BBA"],physical_product:["#6B4B22","#B17B35"],music_audio:["#3F286D","#8952C9"],art_design:["#743B56","#C45A80"],business_service:["#174B65","#248EB0"],book_writing:["#4C4A30","#8E8A45"],video_film:["#3F365E","#7955A9"],other:["#263C69","#5376B8"]};
const typeIcons={software:"▣",website:"⌘",game:"◈",education_project:"✦",digital_product:"◇",physical_product:"⬡",music_audio:"♫",art_design:"✧",business_service:"▤",book_writing:"▧",video_film:"▶",other:"✦"};
const fallbackCategories=[{id:"software",slug:"software",name:"Aplicações e software",description:"Aplicações, programas e ferramentas"},{id:"website",slug:"website",name:"Websites",description:"Plataformas e experiências digitais"},{id:"game",slug:"game",name:"Jogos",description:"Jogos e entretenimento"},{id:"education",slug:"education",name:"Educação",description:"Projetos e conteúdos educativos"},{id:"digital",slug:"digital",name:"Produtos digitais",description:"Produtos e recursos digitais"},{id:"design",slug:"design",name:"Arte e design",description:"Criações visuais e artísticas"},{id:"music",slug:"music",name:"Música e áudio",description:"Música, som e áudio"},{id:"services",slug:"services",name:"Serviços",description:"Serviços e negócios"}];
const faqs=[["O que é o Nexauren Discover?","É uma plataforma para descobrir aplicações, ferramentas, websites, jogos, projetos educativos, arte, música, produtos e serviços, e conhecer as pessoas que os criaram."],["Preciso de uma conta para explorar?","Não. A experiência pública permite explorar sem iniciar sessão. Uma conta confirmada é necessária para guardar projetos e utilizar as ferramentas de criador."],["Qual é a diferença entre uma conta pessoal e uma conta de criador?","Uma conta pessoal permite participar na comunidade. Uma conta de criador acrescenta um perfil público e ferramentas para apresentar projetos. A mesma pessoa pode ativar um perfil de criador sem criar um segundo login."],["Que projetos podem ser apresentados?","Aplicações, software, ferramentas online, websites, jogos, conteúdos educativos, arte, música, livros, vídeo, produtos e serviços que respeitem as regras da comunidade."],["Todas as publicações são aprovadas automaticamente?","Não. As publicações passam por verificações de qualidade, segurança e direitos antes de ficarem públicas."],["O Nexauren Discover garante a segurança de aplicações externas?","Não. Antes de instalar, comprar ou partilhar dados, confirma sempre o destino, as permissões e as condições do serviço externo."]];
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function norm(v){return String(v??"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();}
function tokens(v){return [...new Set(norm(v).split(" ").filter(x=>x.length>1))].slice(0,8);}
async function apiRequest(path, options = {}, userOverride = null) {
  const identity = userOverride || state.user || auth?.currentUser;
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set("content-type", "application/json");
  if (identity) {
    const token = await identity.getIdToken();
    if (token) headers.set("authorization", "Bearer " + token);
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  let response;
  try {
    response = await fetch("/api/v1/discover" + path, {
      method: options.method || "GET", headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store", signal: controller.signal
    });
  } catch (error) {
    if (error.name === "AbortError") throw new Error("O servidor demorou demasiado a responder. Verifica a ligação e tenta novamente.");
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || "Não foi possível concluir o pedido.");
    error.status = response.status; error.code = payload.error || "api_error";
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
    name:d.title||"Untitled project",tagline:d.tagline||d.short_description||"",
    description:d.short_description||"",longDescription:d.description_markdown||"",
    category:english?(d.primary_category_en||c.name_en||d.primary_category||c.name_pt||"Other"):(d.primary_category_pt||c.name_pt||d.primary_category||c.name_en||"Outros"),
    categoryId:d.category_id||c.id||"",creator:d.creator_name||"Creator",
    creatorHandle:d.creator_handle?"@"+d.creator_handle:"",creatorAvatar:d.creator_avatar||"",
    popularityScore:Number(d.popularity_score||0),recentViews:Number(d.recent_views||0),publishedAt:d.published_at||"",
    coverUrl:d.cover_url||(()=>{const cover=media.find(item=>item&&(item.role==="cover"||item.media_role==="cover"||item.role==="logo"||item.media_role==="logo"));return cover?.url||cover?.asset_url||"";})(),
    primaryUrl:d.primary_url||(Array.isArray(d.links)&&d.links[0]?d.links[0].url:""),
    tags:Array.isArray(d.tags)?d.tags.map(tag=>typeof tag==="string"?tag:(english?(tag.name_en||tag.name_pt||tag.slug||""):(tag.name_pt||tag.name_en||tag.slug||""))).filter(Boolean):[],
    favorites:Number(d.favorites_count||0),likes:Number(d.likes_count||0),comments:Number(d.comments_count||0),
    is_favorited:d.is_favorited===true,is_liked:d.is_liked===true,featured:d.is_featured===true,raw:d
  };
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
function loading(label){return'<div class="state-panel"><div class="spinner"></div><strong>'+esc(label||"A carregar...")+'</strong><p>Estamos a preparar esta área.</p></div>';}
function navButton(index,label,glyph){const active=state.page===["discover","categories","create","saved","profile"][index]&&(index!==0||state.feedSort==="newest");return'<button class="nav-item '+(active?"active":"")+'" data-action="tab" data-tab="'+index+'"><span class="nav-icon">'+glyph+'</span><span>'+label+'</span></button>';}
function renderNav(wide){
  const links=navButton(0,t("discover"),"⌂")+navButton(1,t("categories"),"▦")+navButton(2,t("create"),"+")+navButton(3,t("saved"),"♡")+navButton(4,t("profile"),"◉");
  if(!wide)return '<nav class="bottom-nav">'+links+'</nav>';
  const feedButton=(mode,label,glyph)=>'<button class="nav-item '+(state.page==="discover"&&state.feedSort===mode?"active":"")+'" data-action="feed-mode" data-mode="'+mode+'"><span class="nav-icon">'+glyph+'</span><span>'+label+'</span></button>';
  return '<aside class="sidebar extended">'+
    '<div class="side-brand"><div class="side-mark">N</div><div>Nexauren<small>DISCOVER</small></div></div>'+
    '<span class="sidebar-menu-label">'+t("menuMain")+'</span>'+
    '<div class="side-nav">'+navButton(0,t("start"),"⌂")+
      '<button class="nav-item" data-action="search"><span class="nav-icon">⌕</span><span>'+t("searchNav")+'</span></button>'+navButton(2,t("createNav"),"+")+'</div>'+
    '<span class="sidebar-menu-label">'+t("exploreSection")+'</span>'+
    '<div class="side-nav">'+feedButton("popular",t("popularNav"),"🔥")+feedButton("newest",t("recentNav"),"◷")+
      '<button class="nav-item" data-action="feed-mode" data-mode="popular"><span class="nav-icon">↗</span><span>'+t("trendingNav")+'</span></button>'+navButton(1,t("categories"),"▦")+'</div>'+
    '<span class="sidebar-menu-label">'+t("librarySection")+'</span>'+
    '<div class="side-nav">'+navButton(3,t("favoritesNav"),"♧")+navButton(4,t("profile"),"◉")+'</div>'+
    '<div class="sidebar-bottom-panel"><span class="sidebar-crown">✦</span><strong>'+t("joinCommunity")+'</strong><p>'+t("followShareDiscover")+'</p><button class="sidebar-join-button" data-action="creator-start">'+t("signIn")+' <span>↗</span></button></div>'+
    '<div class="sidebar-theme-row"><span>'+t("appearance")+'</span><button class="theme-switch" data-action="theme" aria-label="'+t("theme")+'">'+(state.theme==="dark"?"☼":"☾")+'</button></div>'+
  '</aside>';
}

function topbar(){
  const wide=innerWidth>760,desktop=innerWidth>=1120;
  const standalone=["detail","info","creator-setup","studio","editor","admin"].includes(state.page);
  const localeOptions=SUPPORTED_LOCALES.map(locale=>'<option value="'+locale.code+'" '+(document.documentElement.lang===locale.code?"selected":"")+'>'+locale.label+'</option>').join("");
  const avatar=state.user?.photoURL||state.creator?.avatar_url||"";
  const initials=(state.user?.displayName||state.creator?.public_name||"N").trim().slice(0,1).toUpperCase();
  const appLabel=state.page==="studio"?"CREATOR":state.page==="admin"?"ADMIN":"DISCOVER";
  const brand='<div class="top-brand"><div class="brand-square">N</div><div><div class="brand-name">Nexauren</div><div class="brand-kicker">'+appLabel+'</div></div></div>';
  const search=state.page==="discover"||state.page==="categories"||state.page==="saved"||state.page==="profile"
    ? (wide?'<button class="search-trigger" data-action="search"><span class="search-trigger-icon">⌕</span><span>'+t("search")+'</span><kbd>Ctrl + K</kbd></button>':'<button class="icon-button" aria-label="'+t("search")+'" data-action="search">⌕</button>')
    : '<div class="topbar-context">'+(state.page==="studio"?"Creator Studio":state.page==="admin"?"Admin Console":state.page==="editor"?t("newProject"):state.detail?.name||"Nexauren Discover")+'</div>';
  const profile='<button class="top-profile" data-action="tab" data-tab="4" aria-label="'+t("profile")+'">'+(avatar?'<img src="'+esc(avatar)+'" alt="">':'<span>'+esc(initials)+'</span>')+'</button>';
  const backAction=state.page==="editor"?"studio":"back";
  const backLabel=state.page==="editor"?(document.documentElement.lang==="en"?"Back to Creator Studio":"Voltar ao Creator Studio"):t("backDiscover");
  return '<header class="topbar '+(desktop?"topbar-desktop":"")+(standalone?" topbar-standalone":"")+'">'+((desktop&&!standalone)?"":brand)+search+
    '<div class="topbar-actions"><select class="language-select" data-action="language" aria-label="Language">'+localeOptions+'</select>'+
    (state.page==="discover"||state.page==="categories"||state.page==="saved"||state.page==="profile"?'<button class="icon-button" title="'+t("dataSaver")+'" data-action="saver">'+(state.dataSaver?"◉":"◌")+'</button>':"")+
    '<button class="icon-button" title="'+t("theme")+'" data-action="theme">'+(state.theme==="dark"?"☼":"◐")+'</button>'+profile+
    (standalone?'<button class="outline-button topbar-back" data-action="'+backAction+'">'+backLabel+'</button>':"")+'</div></header>';
}
function card(x){const image=!state.dataSaver&&x.coverUrl?'<img class="creation-cover" src="'+esc(x.coverUrl)+'" alt="" loading="lazy" decoding="async">':"";const favored=x.is_favorited||state.saved.some(item=>item.id===x.id);return'<article class="creation-card" style="--card-gradient:'+gradient(x)+'">'+image+'<span class="creation-watermark">'+icon(x)+'</span><button class="card-open" data-action="open-item" data-id="'+esc(x.id)+'" data-slug="'+esc(x.slug)+'"><span class="card-top"><span class="glass-pill">'+esc(x.category)+'</span><span class="card-arrow">↗</span></span><span class="card-copy"><span class="card-icon">'+icon(x)+'</span><strong class="card-title">'+esc(x.name)+'</strong><span class="card-subtitle">'+esc(x.tagline)+'</span><span class="card-creator">por '+esc(x.creator)+'</span></span></button><div class="card-reactions"><button class="reaction-button '+(x.is_liked?"active":"")+'" data-action="toggle-like" data-id="'+esc(x.id)+'" aria-label="Gostar">♥ <span>'+Number(x.likes||0)+'</span></button><button class="reaction-button '+(favored?"active":"")+'" data-action="toggle-save" data-id="'+esc(x.id)+'" aria-label="'+t("saved")+'">♡</button></div></article>';}
function cards(rows){return'<div class="creation-grid">'+rows.map(card).join("")+'</div>';}

function discoveryCard(x){
  const image=!state.dataSaver&&x.coverUrl
    ? '<img class="discover-image" src="'+esc(x.coverUrl)+'" alt="" loading="lazy" decoding="async">'
    : '<span class="discover-artwork-fallback">'+icon(x)+'</span>';
  const favored=x.is_favorited||state.saved.some(item=>item.id===x.id);
  return '<article class="discover-card" style="--card-gradient:'+gradient(x)+'">'+
    '<button class="discover-card-open" data-action="open-item" data-id="'+esc(x.id)+'" data-slug="'+esc(x.slug)+'">'+
      '<span class="discover-media">'+image+
        '<span class="discover-category">'+esc(x.category)+'</span>'+
        '<span class="discover-open-glyph">↗</span>'+
      '</span>'+
      '<span class="discover-card-body">'+
        '<span class="discover-type">'+icon(x)+' <span>'+esc(x.item_type.replace(/_/g," "))+'</span></span>'+
        '<strong class="discover-title">'+esc(x.name)+'</strong>'+
        '<span class="discover-description">'+esc(x.tagline||x.description||t("recentSub"))+'</span>'+
        '<span class="discover-creator"><span class="discover-creator-avatar">'+(x.creatorAvatar?'<img src="'+esc(x.creatorAvatar)+'" alt="" loading="lazy">':esc((x.creator||"N").trim().slice(0,1).toUpperCase()))+'</span>'+t("by")+' '+esc(x.creator)+'</span>'+
      '</span>'+
    '</button>'+
    '<div class="discover-card-actions">'+
      '<button class="reaction-button '+(x.is_liked?"active":"")+'" data-action="toggle-like" data-id="'+esc(x.id)+'" aria-label="Gostar">♥ <span>'+Number(x.likes||0)+'</span></button>'+
      '<button class="reaction-button '+(favored?"active":"")+'" data-action="toggle-save" data-id="'+esc(x.id)+'" aria-label="'+t("saved")+'">♡</button>'+
    '</div>'+
  '</article>';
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
  const spotlight=state.popularItems[0]||state.items[0]||null;
  const creatorRows=state.creators.length?state.creators.map(creator=>{
    const avatar=creator.avatar_url?'<img src="'+esc(creator.avatar_url)+'" alt="" loading="lazy" decoding="async">':'<span>'+esc((creator.public_name||"N").trim().slice(0,1).toUpperCase())+'</span>';
    return '<article class="creator-mini"><span class="creator-avatar">'+avatar+'</span><span class="creator-mini-copy"><strong>'+esc(creator.public_name||"Creator")+'</strong><small>@'+esc(creator.handle||"creator")+' · '+Number(creator.follower_count||0).toLocaleString()+' '+t("followers").toLowerCase()+'</small></span><button class="follow-button '+(creator.is_following?"following":"")+'" data-action="follow-creator" data-handle="'+esc(creator.handle)+'">'+(creator.is_following?t("following"):t("follow"))+'</button></article>';
  }).join(""):panel(t("creators"),t("creatorsSub"),"✦");
  const spotlightMarkup=spotlight?'<section class="rail-spotlight"><div class="rail-spotlight-heading"><span>✦</span><strong>'+t("featured")+'</strong></div><button class="rail-spotlight-open" data-action="open-item" data-id="'+esc(spotlight.id)+'" data-slug="'+esc(spotlight.slug)+'">'+
    (spotlight.coverUrl&&!state.dataSaver?'<img src="'+esc(spotlight.coverUrl)+'" alt="" loading="lazy">':'<span class="rail-spotlight-fallback" style="--card-gradient:'+gradient(spotlight)+'">'+icon(spotlight)+'</span>')+
    '<span class="rail-spotlight-copy"><small>'+esc(spotlight.category)+'</small><strong>'+esc(spotlight.name)+'</strong><span>'+esc(spotlight.tagline||spotlight.description||t("featuredSub"))+'</span></span></button></section>':"";
  const summary=state.publicSummary||{};
  const stats='<section class="rail-stat"><span class="rail-stat-icon">↗</span><strong>'+Number(summary.page_views||0).toLocaleString()+'</strong><small>'+t("views")+" · "+Number(summary.published_projects||0).toLocaleString()+" "+t("published").toLowerCase()+'</small></section>';
  return '<aside class="home-rail"><section class="rail-panel"><div class="rail-heading"><strong>♟ '+t("creators")+'</strong><button class="rail-link" data-action="refresh-creators">'+t("viewAll")+' ↗</button></div>'+creatorRows+'</section>'+spotlightMarkup+stats+
    '<section class="rail-callout"><span>✦</span><strong>'+t("shareTalent")+'</strong><p>'+t("shareTalentSub")+'</p><button class="primary-button" data-action="creator-start">'+t("create")+' ↗</button></section></aside>';
}
function renderDiscover(){
  const categoryGlyphs={todos:"▦",software:"▣",website:"⌘",game:"◈",education:"✦",digital:"◇",design:"✧",music:"♫",services:"▤"};
  const cats=[t("all"),...state.categories.map(category=>category.name)].map(name=>{
    const key=norm(name).replace(/\s+/g,"");
    const matched=Object.keys(categoryGlyphs).find(item=>key.toLowerCase().includes(item));
    const glyph=categoryGlyphs[key]||categoryGlyphs[matched]||"✧";
    return '<button class="chip '+(state.category===name||((name===t("all"))&&state.category==="Todos")?"selected":"")+'" data-action="category" data-category="'+esc(name===t("all")?"Todos":name)+'"><span>'+glyph+'</span>'+esc(name)+'</button>';
  }).join("");
  const category=state.categories.find(item=>item.name===state.category);
  document.title=state.category==="Todos"?"Nexauren Discover — "+t("heroTitleA")+" "+t("heroTitleB")+" "+t("heroTitleC"):state.category+" | Nexauren Discover";
  const description=document.querySelector('meta[name="description"]');if(description)description.content=category?.description||t("heroText");
  const hero='<section class="hero"><div class="hero-content"><span class="hero-pill">'+t("heroPill")+'</span><h1>'+t("heroTitleA")+' <span class="pink">'+t("heroTitleB")+'</span> <span class="blue">'+t("heroTitleC")+'</span><br><span class="hero-title-line">'+t("heroTitleD")+'</span></h1><p>'+t("heroText")+'</p><button class="primary-button" data-action="category" data-category="Todos">✧ '+t("explore")+' <span>→</span></button><div class="hero-dots" aria-hidden="true"><i class="active"></i><i></i><i></i></div></div><div class="hero-art" aria-hidden="true"><img class="hero-creator-art" src="/images/discover-hero.webp" alt="" loading="eager" decoding="async"><div class="hero-art-glow"></div><span class="hero-art-orbit orbit-one"></span><span class="hero-art-orbit orbit-two"></span></div><span class="hero-arrow hero-arrow-left" aria-hidden="true">‹</span><span class="hero-arrow hero-arrow-right" aria-hidden="true">›</span></section>';
  let content="";
  if(state.loading&&!state.items.length){
    content=loading(t("loadingDiscoveries"));
  }else if(state.error&&!state.items.length){
    content=panel(t("discoverLoadFailed"),state.error,"☁")+'<button class="outline-button" data-action="retry">'+t("tryAgain")+'</button>';
  }else if(!state.items.length){
    content=panel(t("noDiscoveries"),t("categoryWaiting"),"✦");
  }else if(state.feedSort==="popular"){
    content+=discoverySection(t("popularProjects"),t("popularSub"),state.items.slice(0,12),"discover-rail-hot");
  }else{
    const popular=state.category==="Todos"?(state.popularItems.length?state.popularItems:state.items.slice().sort((a,b)=>b.popularityScore-a.popularityScore).slice(0,8)):state.items.slice().sort((a,b)=>b.popularityScore-a.popularityScore).slice(0,8);
    content+=discoverySection(t("popularProjects"),t("popularSub"),popular,"discover-rail-hot");
    const featured=state.items.filter(item=>item.featured);
    if(featured.length)content+=discoverySection(t("featured"),t("featuredSub"),featured.slice(0,8),"discover-rail-featured");
    content+=discoverySection(t("recentDiscoveries"),t("communityProjects"),state.items.slice(0,12),"discover-rail-recent");
    const groups=new Map();
    state.items.forEach(item=>{const key=item.category||"Other";if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);});
    let shownGroups=0;
    for(const [name,rows] of groups){
      if(rows.length<2||shownGroups>=3)continue;
      const action='<button class="discover-view-category" data-action="category" data-category="'+esc(name)+'">'+t("explore")+' ↗</button>';
      content+=discoverySection(name,t("moreInArea"),rows.slice(0,8),"",action);
      shownGroups++;
    }
  }
  if(state.hasMore)content+='<div class="discover-more-wrap"><button class="outline-button" data-action="more" '+(state.loadingMore?"disabled":"")+'>'+(state.loadingMore?t("loadingMore"):t("loadMoreDiscoveries"))+'</button></div>';
  return '<div class="home-layout"><main class="home-main">'+hero+
    '<section class="discover-intro-strip"><div class="category-strip">'+cats+'</div></section>'+content+
    '<footer class="app-footer">NEXAUREN DISCOVER &nbsp;•&nbsp; '+t("heroTitleA").toUpperCase()+' '+t("heroTitleB").toUpperCase()+' '+t("heroTitleC").toUpperCase()+'</footer></main>'+renderCreatorsRail()+'</div>';
}


function renderCategories(){
  const rows=(state.categories.length?state.categories:fallbackCategories).filter(category=>category.name!=="Todos");
  const glyphs={software:"▣",website:"⌘",game:"◈",education:"✦",digital:"◇",design:"✧",music:"♫",services:"▤",applications:"▣",tools:"⌁",books:"▤",video:"▶"};
  const colors=["#7545EA","#0B9EC9","#0D9188","#DB4DAD","#466DD4","#B56B2A"];
  return '<section class="page-intro"><span class="eyebrow">NEXAUREN DISCOVER</span><h1 class="page-title">'+t("categoriesTitle")+'</h1><p class="page-subtitle">'+t("categoriesSub")+'</p></section><div class="category-grid category-grid-premium">'+rows.map((category,index)=>{
    const key=String(category.slug||category.id||"").toLowerCase();
    return '<button class="category-card" data-action="category" data-category="'+esc(category.name)+'"><span class="category-icon" style="--category-color:'+colors[index%colors.length]+'">'+(glyphs[key]||"✧")+'</span><span class="category-card-title">'+esc(category.name)+'</span><span class="category-card-subtitle">'+t("exploreCreations")+' <span>↗</span></span></button>';
  }).join("")+'</div>';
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
  const content=creators.length?'<div class="following-grid">'+creators.map(creator=>'<article class="following-card"><div class="following-avatar">'+(creator.avatar_url?'<img src="'+esc(creator.avatar_url)+'" alt="">':esc((creator.public_name||"N").trim().slice(0,1).toUpperCase()))+'</div><div class="following-copy"><strong>'+esc(creator.public_name||"Creator")+'</strong><small>@'+esc(creator.handle||"")+'</small><span>'+esc(creator.headline||"Nexauren Creator")+'</span><small>'+Number(creator.published_count||0)+' '+t("projects").toLowerCase()+' · '+Number(creator.follower_count||0)+' '+t("followers").toLowerCase()+'</small></div><button class="outline-button" data-action="creator-profile" data-handle="'+esc(creator.handle||"")+'">'+t("viewCreatorProfile")+'</button></article>').join("")+'</div>':panel(t("noFollowing"),t("followingHint"),"♟");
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
  const stat=(value,label,glyph)=>'<div class="personal-stat"><span>'+glyph+'</span><strong>'+Number(value||0).toLocaleString()+'</strong><small>'+label+'</small></div>';
  return '<section class="account-shell"><div class="account-hero"><div class="avatar account-avatar">'+esc(name.charAt(0).toUpperCase())+'</div><div class="account-hero-copy"><span class="eyebrow">'+t("accountSpace")+'</span><h1>'+t("accountGreeting")+', '+esc(name)+'</h1><p>'+esc(user.email||"")+'</p></div><span class="verified-mark" title="✓">✓</span></div>'+
    '<div class="personal-dashboard-heading"><div><span class="eyebrow">'+t("accountActivity")+'</span><h2>'+t("accountActivityTitle")+'</h2><p>'+t("accountActivitySub")+'</p></div><button class="outline-button" data-action="refresh-account">↻ '+t("refresh")+'</button></div>'+
    '<div class="personal-stats-grid">'+stat(stats.saved,t("savedLabel"),"♡")+stat(stats.following,t("followingLabel"),"♟")+stat(stats.likes,t("likesLabel"),"♥")+stat(stats.comments,t("commentsLabel"),"▤")+stat(stats.reviews,t("reviewsLabel"),"★")+'</div>'+
    '<div class="personal-action-grid"><button class="personal-action-card" data-action="saved"><span>♡</span><strong>'+t("yourCollection")+'</strong><small>'+t("reviewSaved")+'</small><b>'+t("viewCollection")+' ↗</b></button><button class="personal-action-card" data-action="discover-following"><span>♟</span><strong>'+t("creatorsFollowed")+'</strong><small>'+t("discoverPeople")+'</small><b>'+t("viewCreators")+' ↗</b></button></div>'+
    '<div class="section-heading"><span class="section-accent"></span><div><h2>'+t("creatorSpace")+'</h2><p>'+t("creatorSpaceSub")+'</p></div></div>'+creatorCard+
    (state.isAdmin?'<button class="outline-button account-admin" data-action="admin">⚙ Admin Console</button>':"")+
    '<div class="account-bottom"><button class="outline-button" data-action="info">'+(document.documentElement.lang==="en"?"About and help":"Sobre e ajuda")+'</button><button class="outline-button" data-action="logout">'+t("accountSignOut")+'</button></div></section>';
}
function renderDetail(){
  if(state.detailLoading)return loading(document.documentElement.lang==="en"?"Opening discovery...":"A abrir descoberta...");
  const item=state.detail;
  if(!item)return panel(t("detailUnavailable"),t("detailUnavailableSub"))+'<button class="outline-button" data-action="back">'+t("detailBack")+'</button>';
  const media=(Array.isArray(item.media)?item.media:[]).filter(entry=>entry&&(entry.url||entry.asset_url)).sort((a,b)=>Number(a.position||0)-Number(b.position||0));
  const coverMedia=media.find(entry=>["cover","logo"].includes(entry.media_role||entry.role));
  const coverUrl=item.coverUrl||coverMedia?.asset_url||coverMedia?.url||"";
  const gallery=media.length?media:(coverUrl?[{url:coverUrl,alt_text:item.name,media_role:"cover"}]:[]);
  const tags=(item.tags||[]).map(tag=>'<span class="chip">'+esc(tag)+'</span>').join("");
  const description=esc(item.longDescription||item.description||item.tagline).replace(/\n/g,"<br>");
  const saved=item.is_favorited||state.saved.some(entry=>entry.id===item.id);
  const ratings=item.ratings||{count:0,average:null,distribution:[]};
  const average=ratings.average==null?"—":Number(ratings.average).toFixed(1).replace(".",",");
  const count=Number(ratings.count||0),distribution=Array.isArray(ratings.distribution)?ratings.distribution:[];
  const reviewCards=(item.reviews||[]).length?(item.reviews||[]).map(review=>{
    const date=review.created_at?new Date(review.created_at).toLocaleDateString(document.documentElement.lang||"pt",{day:"2-digit",month:"short",year:"numeric"}):"";
    return '<article class="detail-review-card"><div class="detail-review-head"><div class="review-avatar">'+esc((review.reviewer_name||"C").trim().slice(0,1).toUpperCase())+'</div><div><strong>'+esc(review.reviewer_name||"Creator")+'</strong><small>'+(review.reviewer_handle?"@"+esc(review.reviewer_handle)+" · ":"")+esc(date)+'</small></div><span class="review-stars" aria-label="'+Number(review.rating||0)+' / 5">★'.repeat(Math.max(0,Math.min(5,Number(review.rating||0))))+'</span></div><p>'+esc(review.review_text||"")+'</p></article>';
  }).join(""):panel(t("noWrittenReviews"),t("beFirstReview"),"✦");
  const reviewForm=!state.user||!state.user.emailVerified
    ? '<div class="review-signin"><p>'+t("signInToReview")+'</p><button class="outline-button" data-action="auth">'+t("signIn")+'</button></div>'
    : (state.creator?.handle&&item.creatorHandle==="@"+state.creator.handle
      ? '<div class="review-signin"><p>'+t("cannotReviewOwn")+'</p></div>'
      : '<form class="review-form" data-form="review"><label for="review-rating">'+t("yourRating")+'</label><select id="review-rating" name="rating" required><option value="5">★★★★★ · '+t("excellent")+'</option><option value="4">★★★★☆ · '+t("veryGood")+'</option><option value="3">★★★☆☆ · '+t("good")+'</option><option value="2">★★☆☆☆ · '+t("fair")+'</option><option value="1">★☆☆☆☆ · '+t("weak")+'</option></select><label for="review-text">'+t("writeReview")+'</label><textarea id="review-text" name="review_text" rows="3" maxlength="1600" placeholder="'+t("reviewPlaceholder")+'"></textarea><button class="primary-button" type="submit">'+t("publishReview")+'</button></form>');
  const details=Object.entries(item.details||{}).filter(([key,value])=>value!==null&&value!==undefined&&value!==""&&!(Array.isArray(value)&&!value.length));
  const detailInfo=details.length?'<section class="detail-info-panel"><div class="detail-section-heading"><div><span class="discover-eyebrow">'+t("details").toUpperCase()+'</span><h2>'+t("projectInformation")+'</h2></div></div><div class="detail-info-grid">'+details.map(([key,value])=>{
    const meta=schemaFieldMeta(key);
    const label=meta?localeText(meta.label,key.replace(/[_-]/g," ")):key.replace(/[_-]/g," ");
    return '<div><small>'+esc(label)+'</small><strong>'+esc(schemaValueLabel(key,value))+'</strong></div>';
  }).join("")+'</div></section>':"";
  const ratingPanel='<section class="detail-info-panel detail-ratings"><div class="detail-section-heading"><div><span class="discover-eyebrow">'+t("community")+'</span><h2>'+t("ratingsReviews")+'</h2></div></div><div class="rating-layout"><div class="rating-total"><strong>'+average+'</strong><span class="review-stars">★★★★★</span><small>'+count+' '+(count===1?t("rating"):t("ratings"))+'</small></div><div class="rating-bars">'+[5,4,3,2,1].map(star=>{const entry=distribution.find(row=>Number(row.rating)===star);const value=Number(entry?.count||0);const width=count?Math.round(value/count*100):0;return '<div class="rating-bar-row"><span>'+star+'</span><span class="rating-bar-track"><span style="width:'+width+'%"></span></span><small>'+value+'</small></div>';}).join("")+'</div></div><div class="detail-review-list">'+reviewCards+'</div><div class="detail-review-compose"><h3>'+t("yourRating")+'</h3>'+reviewForm+'</div></section>';
  const projectType=t("projectType"+item.item_type)||item.item_type.replace(/_/g," ");
  return '<button class="outline-button detail-back" data-action="back">← '+t("detailBack")+'</button>'+
    '<section class="detail-app-header"><div class="detail-app-icon" style="--card-gradient:'+gradient(item)+'">'+(coverUrl&&!state.dataSaver?'<img src="'+esc(coverUrl)+'" alt="">':'<span>'+icon(item)+'</span>')+'</div><div class="detail-app-copy"><span class="discover-eyebrow">'+esc(item.category||"NEXAUREN DISCOVER")+'</span><h1>'+esc(item.name)+'</h1><p>'+esc(item.creator)+(item.creatorHandle?" · "+esc(item.creatorHandle):"")+'</p><small>'+esc(projectType)+'</small></div></section>'+
    '<div class="detail-stat-strip"><div><strong>'+average+'</strong><span>★</span><small>'+count+' '+t("ratings")+'</small></div><i></i><div><strong>'+Number(item.likes||0)+'</strong><span>♥</span><small>'+t("likesMetric")+'</small></div><i></i><div><strong>'+esc(item.category||"—")+'</strong><span>▦</span><small>'+t("mainCategory")+'</small></div></div>'+
    '<div class="detail-actions">'+(item.primaryUrl?'<a class="primary-button" href="'+esc(item.primaryUrl)+'" target="_blank" rel="noopener noreferrer">'+t("openProject")+' ↗</a>':'<span class="outline-button" aria-disabled="true">'+t("unavailableLink")+'</span>')+'<button class="outline-button" data-action="toggle-save" data-id="'+esc(item.id)+'">'+(saved?"♥ "+t("removeSaved"):"♡ "+t("saveProject"))+'</button><button class="outline-button" data-action="toggle-like" data-id="'+esc(item.id)+'">'+(item.is_liked?"♥ "+t("liked"):"♡ "+t("like"))+'</button></div>'+
    '<section class="detail-gallery-section"><div class="detail-section-heading"><div><span class="discover-eyebrow">'+t("projectGallery")+'</span><h2>'+t("insideProject")+'</h2></div><small>'+gallery.length+' '+(gallery.length===1?t("image"):t("images"))+'</small></div><div class="detail-gallery">'+(state.dataSaver?'<div class="detail-gallery-placeholder">'+t("dataSaverImages")+'</div>':gallery.length?gallery.map((entry,index)=>'<figure class="detail-gallery-item"><img src="'+esc(entry.url||entry.asset_url||"")+'" alt="'+esc(entry.alt_text||item.name+" — "+t("image")+" "+(index+1))+'" loading="lazy" decoding="async"><figcaption>'+esc(entry.alt_text||item.name)+'</figcaption></figure>').join(""):'<div class="detail-gallery-placeholder">'+t("noProjectImages")+'</div>')+'</div></section>'+
    '<section class="detail-info-panel"><div class="detail-section-heading"><div><span class="discover-eyebrow">'+t("aboutCreator").toUpperCase()+'</span><h2>'+t("aboutProject")+'</h2></div></div><p class="detail-description">'+description+'</p><div class="detail-tags">'+tags+'</div></section>'+
    detailInfo+
    '<section class="detail-creator-panel"><div class="detail-creator-mark">N</div><div><small>'+t("createdBy")+'</small><strong>'+esc(item.creator)+'</strong><span>'+esc(item.creatorHandle||t("communityName"))+'</span></div></section>'+
    ratingPanel;
}

function renderInfo(){return'<section class="promo-panel"><div class="hero-pill">NEXAUREN DISCOVER</div><h2>Boas ideias merecem ser descobertas.</h2><p>Um espaço para encontrar criações, conhecer os seus autores e dar visibilidade a projetos de qualquer dimensão.</p></section><div class="section-heading"><span class="section-accent"></span><div><h2>A nossa missão</h2></div></div><p style="font-size:14px;line-height:1.7;max-width:900px">O Nexauren Discover quer tornar aplicações, ferramentas, websites e outras criações mais fáceis de encontrar. Queremos que estudantes, programadores, artistas, músicos, empreendedores e equipas independentes possam apresentar o seu trabalho num espaço organizado e útil.</p><div class="section-heading"><span class="section-accent"></span><div><h2>Perguntas frequentes</h2></div></div><div class="faq-list">'+faqs.map(f=>'<details class="faq-item"><summary>'+esc(f[0])+'</summary><p>'+esc(f[1])+'</p></details>').join("")+'</div><div class="section-heading"><span class="section-accent"></span><div><h2>Documentos</h2><p>Informação para utilizar a plataforma.</p></div></div><div class="list-stack"><div class="list-card"><div class="list-icon">⌑</div><div><strong>Privacidade</strong><small>Os dados de conta são geridos pelo Firebase.</small></div></div><div class="list-card"><div class="list-icon">§</div><div><strong>Termos e regras da comunidade</strong><small>As publicações passam por moderação.</small></div></div></div>';}
function renderCreatorSetup(){
  if(!state.user)return panel(t("signInFirst"),t("verifiedAccountRequired"));
  const typeOptions=[["person",t("person")],["team",t("team")],["business",t("business")],["studio",t("studio")],["organization",t("organization")]];
  return '<section class="setup-page"><div class="setup-hero"><span class="setup-hero-icon">✦</span><h1>'+t("setupTitle")+'</h1><p>'+t("setupSub")+'</p></div><h2 class="page-title">'+t("creatorProfile")+'</h2><p class="page-subtitle">'+t("setupSubTitle")+'</p><form class="form-card" data-form="creator"><div class="field"><label for="creator-name">'+t("publicName")+'</label><input id="creator-name" name="public_name" required minlength="2" maxlength="80" autocomplete="name" value="'+esc(state.user.displayName||"")+'" placeholder="'+t("yourNameOrTeam")+'"></div><div class="field"><label for="creator-handle">'+t("publicHandle")+'</label><input id="creator-handle" name="handle" required minlength="3" maxlength="30" pattern="[a-z0-9][a-z0-9-]{1,28}[a-z0-9]" autocapitalize="none" autocomplete="off" placeholder="your-name"><small class="field-help">'+t("handleHint")+'</small></div><div class="field"><label for="creator-kind">'+t("creatorKind")+'</label><select id="creator-kind" name="account_kind">'+typeOptions.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join("")+'</select></div><div class="field"><label for="creator-headline">'+t("headline")+'</label><input id="creator-headline" name="headline" maxlength="120" placeholder="'+t("whatYouDo")+'"></div><div class="field"><label for="creator-bio">'+t("biography")+'</label><textarea id="creator-bio" name="biography" maxlength="2400" rows="4" placeholder="'+t("bioPlaceholder")+'"></textarea></div><div class="field"><label for="creator-language">'+t("profileLanguage")+'</label><select id="creator-language" name="profile_language"><option value="pt">Português</option><option value="en">English</option></select></div><div class="form-actions"><button class="primary-button" type="submit">✦ '+t("createCreatorProfile")+'</button><button class="outline-button" type="button" data-action="tab" data-tab="4">'+t("cancel")+'</button></div></form></section>';
}

function renderStudio(){
  if(!state.user)return '<section class="creator-gate"><span class="eyebrow">NEXAUREN CREATOR</span><h1>'+t("studioTitle")+'</h1><p>'+t("studioSub")+'</p><button class="primary-button" data-action="auth">'+t("signIn")+' ↗</button></section>';
  if(!state.creator)return '<section class="creator-gate"><span class="eyebrow">NEXAUREN CREATOR</span><h1>'+t("presentWork")+'</h1><p>'+t("activateCreatorSub")+'</p><button class="primary-button" data-action="creator-start">'+t("activateCreator")+' ↗</button></section>';
  const docs=state.drafts||[],creatorAvatar=state.creator?.avatar_url||state.user?.photoURL||"";
  const creatorInitial=(state.creator?.public_name||state.user?.displayName||"N").trim().slice(0,1).toUpperCase();
  const pending=docs.filter(d=>d.status==="pending_review").length;
  const published=docs.filter(d=>d.status==="published").length;
  const drafts=docs.filter(d=>["draft","changes_requested"].includes(d.status)).length;
  const analytics=state.creatorAnalytics,summary=analytics?.summary||{};
  const statusLabel=d=>d.status==="pending_review"?t("statusPending"):d.status==="changes_requested"?t("statusChanges"):d.status==="published"?t("statusPublished"):d.status==="approved"?t("statusApproved"):d.status==="rejected"?t("statusRejected"):t("statusDraft");
  const rows=docs.length?'<div class="studio-project-list">'+docs.map(d=>{
    const editable=["draft","changes_requested"].includes(d.status);
    return '<article class="studio-project"><span class="studio-project-icon" style="--card-gradient:'+gradient(d)+'">'+(typeIcons[d.item_type]||"✦")+'</span><div class="studio-project-copy"><strong>'+esc(d.title||t("projects"))+'</strong><small>'+esc(d.tagline||"")+'</small><span class="status-pill status-'+esc(d.submission_status||d.status||"draft")+'">'+statusLabel(d)+'</span><small>'+Number(d.recent_views||0).toLocaleString()+' '+t("views")+' · '+Number(d.favorites_count||0).toLocaleString()+' '+t("savedLabel").toLowerCase()+'</small></div>'+(editable?'<button class="outline-button" data-action="edit-draft" data-id="'+esc(d.id)+'">'+(document.documentElement.lang==="en"?"Edit":"Editar")+'</button>':'<span class="studio-project-lock">'+statusLabel(d)+'</span>')+'</article>';
  }).join("")+'</div>':panel(t("noProjects"),t("createFirstDraft"));
  const stat=(value,label,glyph)=>'<div class="creator-stat"><span>'+glyph+'</span><strong>'+Number(value||0).toLocaleString()+'</strong><small>'+label+'</small></div>';
  const daily=Array.isArray(analytics?.daily)?analytics.daily.slice(-14):[];
  const maxDaily=Math.max(1,...daily.map(row=>Number(row.views||0)));
  const chart=daily.length?'<div class="creator-chart">'+daily.map(row=>'<div class="creator-chart-col"><div class="creator-chart-bar" style="height:'+Math.max(4,Number(row.views||0)/maxDaily*100)+'%" title="'+Number(row.views||0)+' '+t("views")+'"></div><small>'+esc(String(row.metric_date||"").slice(5))+'</small></div>').join("")+'</div>':panel(t("noAnalytics"),t("analyticsWaiting"),"▥");
  const top=analytics?.top_discoveries?.length?'<div class="creator-top-list">'+analytics.top_discoveries.map((item,index)=>'<article><span class="creator-top-rank">'+(index+1)+'</span><div><strong>'+esc(item.title)+'</strong><small>'+Number(item.views||0).toLocaleString()+' '+t("views")+' · '+Number(item.clicks||0).toLocaleString()+' '+t("externalClicks").toLowerCase()+'</small></div><span class="creator-top-favorites">♡ '+Number(item.favorites_count||0)+'</span></article>').join("")+'</div>':panel(t("noTopProjects"),t("publishToMeasure"),"✦");
  return '<section class="studio-page"><div class="studio-hero"><span class="eyebrow">'+t("studioEyebrow")+'</span><h1>'+t("studioTitle")+'</h1><p>'+t("studioSub")+'</p><div class="studio-metrics"><div><strong>'+docs.length+'</strong><small>'+t("projects")+'</small></div><div><strong>'+drafts+'</strong><small>'+t("drafts")+'</small></div><div><strong>'+pending+'</strong><small>'+t("underReview")+'</small></div><div><strong>'+published+'</strong><small>'+t("published")+'</small></div></div></div>'+
    '<section class="creator-avatar-settings"><div class="creator-avatar-large">'+(creatorAvatar?'<img src="'+esc(creatorAvatar)+'" alt="">':'<span>'+esc(creatorInitial)+'</span>')+'</div><div class="creator-avatar-copy"><strong>'+t("profilePhoto")+'</strong><small>'+t("profilePhotoSub")+'</small></div><label class="avatar-upload-button">'+t("changePhoto")+'<input id="creator-avatar-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label></section>'+
    '<section class="creator-performance"><div class="creator-performance-heading"><div><span class="eyebrow">'+t("last30Days")+'</span><h2>'+t("performance")+'</h2></div><button class="outline-button" data-action="creator-refresh-analytics">↻ '+t("refresh")+'</button></div>'+
    (state.creatorAnalyticsLoading?loading(document.documentElement.lang==="en"?"Refreshing your analytics...":"A atualizar as tuas estatísticas..."):'<div class="creator-stats-grid">'+stat(summary.views,t("views").charAt(0).toUpperCase()+t("views").slice(1),"◉")+stat(summary.clicks,t("externalClicks"),"↗")+stat(summary.followers,t("followers"),"♟")+stat(summary.favorites_total,t("recentFavorites"),"♡")+stat(summary.comments,t("recentComments"),"▤")+stat(summary.likes,t("likesMetric"),"♥")+stat(summary.reviews,t("ratingsMetric"),"★")+stat(Number(summary.rating_average||0).toFixed(1).replace(".",","),t("ratingAverage"),"✦")+'</div>')+
    '<div class="creator-analytics-panels"><section class="creator-analytics-panel"><div class="creator-panel-heading"><strong>'+t("dailyViews")+'</strong><small>'+t("last14Days")+'</small></div>'+chart+'</section><section class="creator-analytics-panel"><div class="creator-panel-heading"><strong>'+t("topProjects")+'</strong><small>'+t("byViewsClicks")+'</small></div>'+top+'</section></div></section>'+
    '<div class="studio-heading"><div><h2>'+t("yourProjects")+'</h2><p>'+t("projectStatusHelp")+'</p></div><button class="primary-button" data-action="new-draft">＋ '+t("newProject")+'</button></div>'+
    (state.draftsLoading?loading(document.documentElement.lang==="en"?"Loading your projects...":"A carregar os teus projetos..."):rows)+'<p class="studio-footnote">'+t("publishedOnlyAfterReview")+'</p></section>';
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
    const placeholder=field.type==="link-list"?"Google Play, GitHub, Website oficial":field.type==="key-value-list"?"Formato: valor\nCompatibilidade: valor":"Separa os valores por vírgulas";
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
function renderEditor(){
  const d=state.editingDraft||{},details=d.details||{};
  const selectedType=state.editorType||d.item_type||"software";
  const selectedCategory=d.category_id||d.categories?.find(item=>item.is_primary)?.id||"";
  const opts=state.categories.map(category=>'<option value="'+esc(category.id)+'" '+(selectedCategory===category.id?"selected":"")+'>'+esc(category.name)+'</option>').join("");
  const oldMedia=Array.isArray(d.media)?d.media:[];
  const oldCover=oldMedia.find(item=>["cover","logo"].includes(item.role||item.media_role))||null;
  const coverUrl=oldCover?.url||oldCover?.asset_url||d.cover_url||"";
  const galleryMedia=oldMedia.filter(item=>(item.role||item.media_role)==="gallery");
  const mediaCount=(coverUrl?1:0)+galleryMedia.length;
  const selectedLanguage=d.language_code||"pt";
  const tagText=(d.tags||[]).map(tag=>typeof tag==="string"?tag:(document.documentElement.lang==="en"?(tag.name_en||tag.name_pt||tag.slug||""):(tag.name_pt||tag.name_en||tag.slug||""))).join(", ");
  const typeLabels={software:t("projectTypesoftware"),website:t("projectTypewebsite"),game:t("projectTypegame"),education_project:t("projectTypeeducation_project"),digital_product:t("projectTypedigital_product"),physical_product:t("projectTypephysical_product"),music_audio:t("projectTypemusic_audio"),art_design:t("projectTypeart_design"),business_service:t("projectTypebusiness_service"),book_writing:t("projectTypebook_writing"),video_film:t("projectTypevideo_film"),other:t("projectTypeother")};
  const coverBlock=coverUrl?'<figure class="editor-media-preview editor-cover-preview"><img src="'+esc(coverUrl)+'" alt="'+esc(d.title||t("currentCover"))+'"><figcaption>'+t("currentCover")+'</figcaption></figure>':'<div class="editor-media-empty">▧<span>'+t("coverImageHint")+'</span></div>';
  const galleryBlock=galleryMedia.length?'<div class="editor-gallery-previews">'+galleryMedia.map((item,index)=>'<figure class="editor-media-preview"><img src="'+esc(item.url||item.asset_url||"")+'" alt="'+esc(item.alt_text||t("capture")+" "+(index+1))+'"><figcaption>'+t("capture")+" "+(index+1)+'</figcaption></figure>').join("")+'</div>':'<div class="editor-media-empty editor-gallery-empty">▤<span>'+t("galleryImagesHint")+'</span></div>';
  const uploadControls=d.id?'<div class="editor-upload-grid"><label class="editor-upload-card"><span class="editor-upload-symbol">▧</span><strong>'+t("coverImage")+'</strong><small>'+t("coverImageHint")+'</small><span class="editor-upload-cta">'+(coverUrl?t("currentCover"):t("coverImage"))+' ↗</span><input id="draft-cover-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label><label class="editor-upload-card '+(galleryMedia.length>=2?"is-full":"")+'"><span class="editor-upload-symbol">▤</span><strong>'+t("galleryImages")+'</strong><small>'+t("galleryImagesHint")+' · '+Math.max(0,2-galleryMedia.length)+' '+(document.documentElement.lang==="en"?"remaining":"disponíveis")+'</small><span class="editor-upload-cta">'+t("galleryImages")+' ↗</span><input id="draft-gallery-files" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple '+(galleryMedia.length>=2?"disabled":"")+'></label></div>':'<div class="editor-upload-locked"><span>◈</span><div><strong>'+t("saveDraftFirst")+'</strong><small>'+t("imagePolicy")+'</small></div></div>';
  const progress='<div class="editor-progress-row"><span>'+t("mediaGallery")+'</span><strong>'+mediaCount+'/3</strong></div><div class="editor-progress-track"><span style="width:'+(mediaCount/3*100)+'%"></span></div>';
  return '<section class="editor-page"><div class="editor-hero editor-hero-premium"><div><span class="eyebrow">NEXAUREN CREATOR STUDIO</span><h1>'+ (d.id?t("editorEditTitle"):t("editorNewTitle"))+'</h1><p>'+t("editorSubtitle")+'</p><small>'+t("privateDraft")+'</small></div><div class="editor-hero-orb">✦</div></div>'+
    '<form class="editor-form editor-workspace" data-form="draft"><main class="editor-main-column">'+
      '<section class="editor-panel"><div class="editor-panel-heading"><span class="editor-panel-number">01</span><div><h2>'+t("mainInformation")+'</h2><p>'+t("editorSubtitle")+'</p></div></div>'+
        '<div class="field"><label for="draft-title">'+t("projectName")+'</label><input id="draft-title" name="title" required minlength="3" maxlength="80" autocomplete="off" value="'+esc(d.title||"")+'" placeholder="Ex.: Image Tools"></div>'+
        '<div class="field"><label for="draft-tagline">'+t("tagline")+'</label><input id="draft-tagline" name="tagline" required minlength="5" maxlength="100" value="'+esc(d.tagline||"")+'" placeholder="'+t("taglinePlaceholder")+'"></div>'+
        '<div class="editor-form-grid"><div class="field"><label for="draft-short">'+t("shortDescription")+'</label><textarea id="draft-short" name="short_description" required minlength="20" maxlength="280" rows="4" placeholder="'+t("shortPlaceholder")+'">'+esc(d.short_description||"")+'</textarea><small class="field-help">'+t("shortHint")+'</small></div>'+
        '<div class="field"><label for="draft-description">'+t("fullDescription")+'</label><textarea id="draft-description" name="description_markdown" required minlength="80" maxlength="8000" rows="4" placeholder="'+t("fullPlaceholder")+'">'+esc(d.description_markdown||"")+'</textarea><small class="field-help">'+t("fullHint")+'</small></div></div></section>'+
      '<section class="editor-panel"><div class="editor-panel-heading"><span class="editor-panel-number">02</span><div><h2>'+t("categoryPresentation")+'</h2><p>'+t("categoriesTagsSub")+'</p></div></div><div class="form-grid"><div class="field"><label for="draft-type">'+t("projectType")+'</label><select id="draft-type" name="item_type">'+Object.entries(typeLabels).map(([key,label])=>'<option value="'+key+'" '+(selectedType===key?"selected":"")+'>'+esc(label)+'</option>').join("")+'</select></div><div class="field"><label for="draft-category">'+t("mainCategory")+'</label><select id="draft-category" name="category_id" required><option value="">'+t("chooseCategory")+'</option>'+opts+'</select></div></div>'+
        '<div class="editor-form-grid"><div class="field"><label for="draft-tags">'+t("tags")+'</label><input id="draft-tags" name="tags" value="'+esc(tagText)+'" placeholder="Android, Productivity, Education"><small class="field-help">'+t("tagsHint")+'</small></div><div class="field"><label for="draft-language">'+t("projectLanguage")+'</label><select id="draft-language" name="language_code"><option value="pt" '+(selectedLanguage==="pt"?"selected":"")+'>Português</option><option value="en" '+(selectedLanguage==="en"?"selected":"")+'>English</option><option value="multi" '+(selectedLanguage==="multi"?"selected":"")+'>Multilingual</option><option value="other" '+(selectedLanguage==="other"?"selected":"")+'>Other</option></select></div></div></section>'+
      '<section class="editor-panel editor-media-panel"><div class="editor-panel-heading"><span class="editor-panel-number">03</span><div><h2>'+t("mediaGallery")+'</h2><p>'+t("mediaHint")+'</p></div><span class="editor-image-count">'+mediaCount+' / 3</span></div>'+
        '<div class="editor-media-policy"><span class="editor-policy-icon">✧</span><div><strong>'+t("imagePolicy")+'</strong><small>'+t("imageTypes")+' · 1 MB per image · WebP optimisation</small></div></div>'+
        progress+uploadControls+'<div class="editor-existing-media">'+coverBlock+galleryBlock+'</div></section>'+
      '<section class="editor-panel"><div class="editor-panel-heading"><span class="editor-panel-number">04</span><div><h2>'+t("linksFiles")+'</h2><p>'+t("officialLinkHint")+'</p></div></div>'+
        '<div class="field"><label for="draft-url">'+t("officialLink")+'</label><input id="draft-url" name="primary_url" type="url" inputmode="url" autocomplete="url" placeholder="https://example.com" value="'+esc(d.primary_url||"")+'"><small class="field-help">'+t("officialLinkHint")+'</small></div>'+
        '<div id="type-fields-container">'+renderTypeFields(selectedType,details)+'</div></section>'+
      '<section class="editor-panel editor-rights-panel"><label for="draft-rights"><input id="draft-rights" type="checkbox" name="rights_confirmed"> '+t("rightsConfirmation")+'</label><small>'+t("rightsRequired")+'</small></section>'+
    '</main><aside class="editor-side-column"><section class="editor-preview-card"><span class="eyebrow">NEXAUREN DISCOVER</span><div class="editor-preview-art">'+(coverUrl?'<img src="'+esc(coverUrl)+'" alt="">':'<span>✦</span>')+'</div><h3>'+esc(d.title||t("projectName"))+'</h3><p>'+esc(d.tagline||t("taglinePlaceholder"))+'</p><div class="editor-preview-meta"><span>◈ '+esc(state.categories.find(category=>category.id===selectedCategory)?.name||t("chooseCategory"))+'</span><span>▧ '+mediaCount+'/3</span></div></section>'+
      '<section class="editor-actions-card"><span class="eyebrow">'+t("saveDraft")+'</span><p>'+t("privateDraft")+'</p><button class="primary-button editor-save-button" type="submit">'+t("saveDraft")+'</button><button class="outline-button" type="button" data-action="studio">'+t("cancel")+'</button>'+(d.id?'<button class="editor-submit-button" type="button" data-action="submit-draft" data-id="'+esc(d.id)+'">'+t("submitReview")+' ↗</button>':"")+'</section></aside></form></section>';
}
function renderAdmin(){
  if(!state.isAdmin&&!state.adminRole)return panel("Acesso administrativo necessário","Esta área só pode ser aberta por uma conta com permissões de administração.","⚙");
  const tab=state.adminTab||"overview",analytics=state.adminAnalytics||{},totals=analytics.totals||{};
  const tabs=[["overview","Visão geral","▦"],["queue","Moderação","✓"],["publications","Publicações","▤"],["categories","Categorias","▦"],["creators","Criadores","♟"],["users","Utilizadores","◉"],["reports","Denúncias","⚑"],["rights","Direitos","§"],["analytics","Estatísticas","↗"],["audit","Auditoria","⌕"]];
  const nav='<div class="admin-tabs">'+tabs.map(([id,label,glyph])=>'<button class="admin-tab '+(tab===id?"active":"")+'" data-action="admin-tab" data-tab="'+id+'"><span>'+glyph+'</span>'+label+'</button>').join("")+'</div>';
  const metric=(label,value,glyph,sub="")=>'<article class="admin-metric"><span>'+glyph+'</span><strong>'+Number(value||0).toLocaleString()+'</strong><small>'+label+'</small>'+(sub?'<em>'+sub+'</em>':"")+'</article>';
  const daily=analytics.daily||[],maxDaily=Math.max(1,...daily.map(row=>Number(row.page_views||0)));
  const chart=daily.length?'<div class="admin-chart">'+daily.map(row=>'<div class="admin-chart-col"><div class="admin-chart-stack"><i style="height:'+Math.max(3,Number(row.page_views||0)/maxDaily*100)+'%" title="'+Number(row.page_views||0)+' visualizações"></i><b style="height:'+Math.max(2,Number(row.outbound_clicks||0)/maxDaily*100)+'%" title="'+Number(row.outbound_clicks||0)+' cliques"></b></div><small>'+esc(String(row.metric_date||"").slice(5))+'</small></div>').join("")+'</div>':panel("Ainda sem histórico diário","Os eventos de visualização e cliques vão preencher este gráfico.","▥");
  const statusRows=(analytics.discoveries_by_status||[]).map(row=>'<div class="admin-status-row"><span>'+esc(row.status)+'</span><strong>'+Number(row.total||0).toLocaleString()+'</strong></div>').join("");
  const categoryRows=(analytics.categories||[]).map(row=>'<div class="admin-status-row"><span>'+esc(row.name_pt||row.name_en)+'</span><strong>'+Number(row.published_discoveries||0)+'</strong></div>').join("");
  const queue=state.adminQueue.length?'<div class="admin-record-list">'+state.adminQueue.map(item=>{
    const isEdit=item.submission_type==="edit";
    return '<article class="admin-record"><div class="admin-record-image">'+(item.cover_url?'<img src="'+esc(item.cover_url)+'" alt="">':'✦')+'</div><div class="admin-record-copy"><strong>'+esc(item.title||"Submissão sem título")+'</strong><small>@'+esc(item.creator_handle||"creator")+' · '+(isEdit?"Edição de publicação":"Nova publicação")+'</small><small>'+esc(item.short_description||"")+'</small></div><div class="admin-record-actions">'+
      '<button class="admin-action-primary" data-action="admin-decision" data-id="'+esc(item.id)+'" data-submission-type="'+(isEdit?"edit":"new")+'" data-decision="'+(isEdit?"approve_edit":"approve")+'">Aprovar</button>'+
      '<button class="admin-action-subtle" data-action="admin-decision" data-id="'+esc(item.id)+'" data-submission-type="'+(isEdit?"edit":"new")+'" data-decision="'+(isEdit?"request_edit_changes":"request_changes")+'">Pedir alterações</button>'+
      '<button class="admin-action-danger" data-action="admin-decision" data-id="'+esc(item.id)+'" data-submission-type="'+(isEdit?"edit":"new")+'" data-decision="'+(isEdit?"reject_edit":"reject")+'">Rejeitar</button></div></article>';
  }).join("")+'</div>':panel("Fila de revisão vazia","Não há publicações pendentes de decisão.");
  const publicationRows=state.adminPublications.length?'<div class="admin-record-list">'+state.adminPublications.map(item=>{
    const featured=item.is_featured===true||Number(item.is_featured)===1;
    const canPublish=item.status==="approved";
    const canArchive=item.status==="published";
    return '<article class="admin-record admin-record-compact"><div class="admin-record-image">'+(item.item_type==="game"?"◈":item.item_type==="software"?"▣":"✦")+'</div><div class="admin-record-copy"><strong>'+esc(item.title)+'</strong><small>@'+esc(item.creator_handle||"creator")+' · '+esc(item.status)+' · '+esc(item.creator_name||"")+'</small><small>'+esc(item.short_description||"")+'</small></div><div class="admin-record-actions">'+
      (canPublish?'<button class="admin-action-primary" data-action="admin-decision" data-id="'+esc(item.id)+'" data-submission-type="new" data-decision="publish">Publicar</button>':"")+
      (canArchive?'<button class="admin-action-subtle" data-action="admin-decision" data-id="'+esc(item.id)+'" data-submission-type="new" data-decision="archive">Arquivar</button>':"")+
      (item.status==="published"?'<button class="admin-action-subtle" data-action="admin-feature" data-id="'+esc(item.id)+'" data-featured="'+(featured?"false":"true")+'">'+(featured?"Retirar destaque":"Dar destaque")+'</button>':"")+
      '</div></article>';
  }).join("")+'</div>':panel("Sem publicações encontradas","As publicações e os seus estados vão aparecer aqui.");
  const categories=state.adminCategories.length?'<div class="admin-category-list">'+state.adminCategories.map(category=>'<article class="admin-category-row"><span class="admin-category-icon">'+esc(category.icon||"▦")+'</span><div><strong>'+esc(category.name_pt||category.name_en)+'</strong><small>'+esc(category.slug)+' · '+Number(category.discovery_count||0)+' projetos</small></div><span class="admin-category-status '+(Number(category.is_active)===1?"active":"inactive")+'">'+(Number(category.is_active)===1?"Ativa":"Inativa")+'</span><button class="admin-action-subtle" data-action="admin-category-active" data-id="'+esc(category.id)+'" data-active="'+(Number(category.is_active)===1?"false":"true")+'">'+(Number(category.is_active)===1?"Desativar":"Ativar")+'</button></article>').join("")+'</div>':panel("Sem categorias","Cria a primeira categoria.");
  const creators=state.adminCreators.length?'<div class="admin-table-list">'+state.adminCreators.map(c=>'<article><div><strong>'+esc(c.public_name)+'</strong><small>@'+esc(c.handle)+' · '+Number(c.discovery_count||0)+' projetos · '+esc(c.verification_status||"unverified")+'</small></div><select data-action="admin-creator-verification" data-id="'+esc(c.id)+'"><option value="unverified" '+(c.verification_status==="unverified"?"selected":"") +'>Não verificado</option><option value="pending" '+(c.verification_status==="pending"?"selected":"")+'>Pendente</option><option value="verified" '+(c.verification_status==="verified"?"selected":"")+'>Verificado</option><option value="rejected" '+(c.verification_status==="rejected"?"selected":"")+'>Rejeitado</option></select></article>').join("")+'</div>':panel("Sem perfis de criador","Os perfis públicos aparecerão aqui.");
  const users=state.adminUsers.length?'<div class="admin-table-list">'+state.adminUsers.map(u=>'<article><div><strong>'+esc(u.display_name||u.email||"Utilizador")+'</strong><small>'+esc(u.email||"")+' · '+esc(u.creator_handle?"@"+u.creator_handle:"Conta pessoal")+' · '+esc(u.account_status||"active")+'</small></div><button class="'+(u.account_status==="suspended"?"admin-action-primary":"admin-action-danger")+'" data-action="admin-user-status" data-id="'+esc(u.id)+'" data-status="'+(u.account_status==="suspended"?"active":"suspended")+'">'+(u.account_status==="suspended"?"Reativar":"Suspender")+'</button></article>').join("")+'</div>':panel("Sem utilizadores disponíveis","Esta conta não tem permissão para consultar utilizadores ou ainda não existem registos.");
  const reports=state.adminReports.length?'<div class="admin-table-list">'+state.adminReports.map(r=>'<article><div><strong>'+esc(r.reason||"Denúncia")+' · '+esc(r.target_type||"conteúdo")+'</strong><small>'+esc(r.details||"Sem detalhes")+' · '+esc(r.status)+'</small></div><div class="admin-record-actions"><button class="admin-action-primary" data-action="admin-report-status" data-id="'+esc(r.id)+'" data-status="resolved">Resolver</button><button class="admin-action-subtle" data-action="admin-report-status" data-id="'+esc(r.id)+'" data-status="dismissed">Ignorar</button></div></article>').join("")+'</div>':panel("Sem denúncias","A fila de denúncias está vazia.");
  const rights=state.adminRights.length?'<div class="admin-table-list">'+state.adminRights.map(r=>'<article><div><strong>'+esc(r.claim_type||"Pedido de direitos")+' · '+esc(r.claimant_name||"")+'</strong><small>'+esc(r.target_url||"")+' · '+esc(r.status)+'</small></div><button class="admin-action-primary" data-action="admin-rights-status" data-id="'+esc(r.id)+'" data-status="reviewing">Analisar</button><button class="admin-action-subtle" data-action="admin-rights-status" data-id="'+esc(r.id)+'" data-status="closed">Fechar</button></article>').join("")+'</div>':panel("Sem pedidos de direitos","Os pedidos enviados à plataforma aparecerão aqui.");
  const audit=state.adminAudit.length?'<div class="admin-audit-list">'+state.adminAudit.map(row=>'<article><span>◷</span><div><strong>'+esc(row.action||"Ação administrativa")+'</strong><small>'+esc(row.actor_user_id||"Sistema")+' · '+esc(row.created_at||"")+' · '+esc(row.outcome||"")+'</small></div></article>').join("")+'</div>':panel("Sem eventos de auditoria","As ações administrativas aparecerão aqui.");
  let content="";
  if(tab==="overview")content='<div class="admin-metrics-grid">'+
    metric("Utilizadores",totals.users,"◉")+metric("Criadores",totals.creators,"♟")+
    metric("Publicações",totals.discoveries,"▤")+metric("Publicadas",totals.published,"✓")+
    metric("Em revisão",totals.pending,"◷")+metric("Visualizações · 30 dias",totals.views_30d,"◉")+
    metric("Cliques externos · 30 dias",totals.clicks_30d,"↗")+metric("Guardados",totals.favorites,"♡")+
    metric("Gostos",totals.likes,"♥")+metric("Comentários",totals.comments,"▤")+
    metric("Denúncias abertas",totals.open_reports,"⚑")+metric("Pedidos de direitos",totals.open_rights,"§")+
    '</div><div class="admin-analytics-grid"><section class="admin-panel"><div class="admin-panel-heading"><strong>Movimento da plataforma</strong><small>Visualizações e cliques · 30 dias</small></div>'+chart+'</section><section class="admin-panel"><div class="admin-panel-heading"><strong>Estado das publicações</strong><small>Distribuição atual</small></div>'+statusRows+'</section></div><section class="admin-panel"><div class="admin-panel-heading"><strong>Conteúdo por categoria</strong><small>Publicações aprovadas</small></div>'+categoryRows+'</section>';
  else if(tab==="queue")content='<section class="admin-panel"><div class="admin-panel-heading"><strong>Fila de moderação</strong><small>Revisão de novas publicações e edições</small></div>'+queue+'</section>';
  else if(tab==="publications")content='<section class="admin-panel"><div class="admin-panel-heading"><strong>Controlo de publicações</strong><small>Publicar, arquivar e destacar conteúdo aprovado</small></div>'+publicationRows+'</section>';
  else if(tab==="categories")content='<section class="admin-panel"><div class="admin-panel-heading"><strong>Organização por categorias</strong><small>Ativa e desativa áreas de descoberta</small></div><form data-form="admin-category" class="admin-category-form"><div class="field"><label for="admin-category-pt">Nome em português</label><input id="admin-category-pt" name="name_pt" required maxlength="80" placeholder="Ex.: Tecnologia e aplicações"></div><div class="field"><label for="admin-category-en">Nome em inglês</label><input id="admin-category-en" name="name_en" required maxlength="80" placeholder="E.g. Technology and apps"></div><div class="field"><label for="admin-category-slug">Slug</label><input id="admin-category-slug" name="slug" maxlength="80" placeholder="technology-apps"></div><div class="field"><label for="admin-category-icon">Ícone</label><input id="admin-category-icon" name="icon" maxlength="40" placeholder="▣"></div><div class="field"><label for="admin-category-desc-pt">Descrição em português</label><textarea id="admin-category-desc-pt" name="description_pt" rows="2"></textarea></div><div class="field"><label for="admin-category-desc-en">Descrição em inglês</label><textarea id="admin-category-desc-en" name="description_en" rows="2"></textarea></div><button class="admin-action-primary" type="submit">Criar categoria</button></form>'+categories+'</section>';
  else if(tab==="creators")content='<section class="admin-panel"><div class="admin-panel-heading"><strong>Gestão de criadores</strong><small>Perfis, verificação e publicações</small></div>'+creators+'</section>';
  else if(tab==="users")content='<section class="admin-panel"><div class="admin-panel-heading"><strong>Contas Discover</strong><small>Controlar acesso à plataforma</small></div>'+users+'</section>';
  else if(tab==="reports")content='<section class="admin-panel"><div class="admin-panel-heading"><strong>Denúncias da comunidade</strong><small>Rever e resolver sinalizações</small></div>'+reports+'</section>';
  else if(tab==="rights")content='<section class="admin-panel"><div class="admin-panel-heading"><strong>Pedidos de direitos e privacidade</strong><small>Direitos de autor, marcas e privacidade</small></div>'+rights+'</section>';
  else if(tab==="analytics")content='<div class="admin-metrics-grid">'+metric("Visualizações · 30 dias",totals.views_30d,"◉")+metric("Cliques · 30 dias",totals.clicks_30d,"↗")+metric("Guardados novos · 30 dias",totals.favorites_30d,"♡")+metric("Notificações geradas",totals.notifications,"♧")+'</div><div class="admin-analytics-grid"><section class="admin-panel"><div class="admin-panel-heading"><strong>Movimento diário</strong><small>Visualizações e cliques</small></div>'+chart+'</section><section class="admin-panel"><div class="admin-panel-heading"><strong>Projetos em destaque</strong><small>Maior alcance recente</small></div>'+(analytics.top_discoveries||[]).map((d,i)=>'<div class="admin-status-row"><span>'+(i+1)+'. '+esc(d.title)+'</span><strong>'+Number(d.views||0).toLocaleString()+'</strong></div>').join("")+'</section></div><section class="admin-panel"><div class="admin-panel-heading"><strong>Criadores em crescimento</strong><small>Seguidores e visualizações</small></div>'+(analytics.top_creators||[]).map((c,i)=>'<div class="admin-status-row"><span>'+(i+1)+'. '+esc(c.public_name)+' · @'+esc(c.handle)+'</span><strong>'+Number(c.followers||0).toLocaleString()+' seguidores</strong></div>').join("")+'</section>';
  else if(tab==="audit")content='<section class="admin-panel"><div class="admin-panel-heading"><strong>Registo de auditoria</strong><small>Histórico de decisões e alterações</small></div>'+audit+'</section>';
  else content=panel("Área administrativa","Escolhe uma secção do painel.");
  return '<section class="admin-shell"><div class="admin-hero"><div><span class="eyebrow">NEXAUREN · CONTROLO DA PLATAFORMA</span><h1>Admin Console</h1><p>Modera conteúdo, organiza categorias, destaca publicações e acompanha a atividade do Discover.</p></div><div class="admin-hero-actions"><span class="admin-role-pill">'+esc(state.adminRole||"Admin")+'</span><button class="outline-button" data-action="admin-refresh">↻ Atualizar tudo</button></div></div>'+nav+'<div class="admin-content">'+(state.adminLoading?loading("A carregar o centro de controlo..."):content)+'</div></section>';
}
function pageContent(){switch(state.page){case"detail":return renderDetail();case"following":return renderFollowing();case"creator-public":return renderPublicCreator();case"info":return renderInfo();case"creator-setup":return renderCreatorSetup();case"studio":return renderStudio();case"editor":return renderEditor();case"admin":return renderAdmin();case"categories":return renderCategories();case"create":return renderCreate();case"saved":return renderSaved();case"profile":return renderProfile();default:return renderDiscover();}}
function renderAuthModal(){
  const reg=state.authMode==="register";
  const passType=state.showPassword?"text":"password";
  return '<div class="modal-backdrop" data-action="close-modal"><section class="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><div class="auth-hero"><span class="auth-spark">✦</span><h2 id="auth-title">'+(reg?"Cria a tua conta":"Encontra o teu próximo favorito.")+'</h2><p>Uma conta para explorar. Um perfil de criador quando estiveres pronto.</p><button type="button" class="modal-close auth-close" data-action="close-modal" aria-label="Fechar">×</button></div><div class="modal-content"><button type="button" class="google-button" data-action="google"><span class="google-mark">G</span>Continuar com Google</button><div class="auth-divider"><span></span><small>OU COM EMAIL</small><span></span></div><form data-form="auth">'+(reg?'<div class="field"><label for="auth-name">Nome de apresentação</label><input id="auth-name" name="name" type="text" required minlength="2" maxlength="80" autocomplete="name" placeholder="O teu nome"></div>':"")+'<div class="field"><label for="auth-email">Email</label><input id="auth-email" name="email" type="email" required autocomplete="email" inputmode="email" placeholder="nome@exemplo.com"></div><div class="field"><label for="auth-password">Palavra-passe</label><div class="password-wrap"><input id="auth-password" name="password" type="'+passType+'" minlength="6" required autocomplete="'+(reg?"new-password":"current-password")+'" placeholder="Pelo menos 6 caracteres"><button type="button" class="password-toggle" data-action="toggle-password" aria-label="'+(state.showPassword?"Ocultar palavra-passe":"Mostrar palavra-passe")+'">'+(state.showPassword?"◉":"◎")+'</button></div></div><div id="auth-message" aria-live="polite"></div><button class="primary-button auth-submit" type="submit">'+(reg?"Criar conta":"Entrar")+'</button></form><div class="auth-links">'+(reg?'<button type="button" class="text-button" data-action="auth-mode" data-mode="login">Já tenho conta — iniciar sessão</button>':'<button type="button" class="text-button" data-action="reset-password">Esqueci-me da palavra-passe</button><button type="button" class="text-button" data-action="auth-mode" data-mode="register">Ainda não tens conta? Criar conta</button>')+'</div><p class="auth-legal">Ao continuar, aceitas os Termos de Serviço e a Política de Privacidade do Nexauren Discover.</p></div></section></div>';
}
function modalContent(){
  if(state.modal==="auth")return renderAuthModal();
  if(state.modal==="search")return '<div class="modal-backdrop" data-action="close-modal"><section class="modal search-modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>Pesquisar no Discover</h2><button class="modal-close" data-action="close-modal">×</button></div><input id="search-input" class="search-input" type="search" autofocus autocomplete="off" placeholder="Aplicações, ferramentas, projetos ou criadores..."><div id="search-results" class="search-results"><p class="page-subtitle">Escreve pelo menos duas letras para pesquisar.</p></div></section></div>';
  return "";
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
  const standalone=["detail","info","creator-setup","studio","editor","admin"].includes(state.page);
  const wide=innerWidth>=860;
  const body='<main class="main-area"><div class="main-wrap">'+pageContent()+'</div></main>';
  if(standalone){
    root.innerHTML='<div class="standalone-app">'+topbar()+body+'</div>'+modalContent();
  }else{
    root.innerHTML='<div class="app-shell">'+(wide?renderNav(true):"")+'<div class="main-area">'+topbar()+'<div class="main-wrap">'+pageContent()+'</div></div>'+(wide?"":renderNav(false))+'</div>'+modalContent();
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
  state.page=page;
  let target=null;
  if(page==="admin")target="/admin";
  else if(["studio","editor","creator-setup"].includes(page))target="/creator";
  else if(page!=="detail"&&page!=="creator-public")target="/";
  if(target&&location.pathname!==target)history.pushState({page},"",target);
  if(page==="saved")loadSaved();
  if(page==="profile")loadAccount();
  if(page==="following")loadFollowing(true);
  if(page==="studio"){loadDrafts();loadCreatorAnalytics();}
  if(page==="admin")loadAdmin();
  render();window.scrollTo({top:0,behavior:"smooth"});
}

async function loadCategories(){
  try{
    const payload=await apiRequest("/public/categories");
    const english=document.documentElement.lang==="en";
    state.categories=(payload.categories||[]).map(c=>({id:c.id,slug:c.slug||c.id,name:english?(c.name_en||c.name_pt||c.id):(c.name_pt||c.name_en||c.id),name_en:c.name_en||c.name_pt||c.id,name_pt:c.name_pt||c.name_en||c.id,description:english?(c.description_en||c.description_pt||""):(c.description_pt||c.description_en||"")}));
    if(!state.categories.length)state.categories=fallbackCategories;
  }catch(error){console.warn("D1 categories unavailable",error);state.categories=fallbackCategories;}
}
async function loadPublicSummary(){
  try{const payload=await apiRequest("/public/summary");state.publicSummary=payload.summary||null;}
  catch(error){state.publicSummary=null;console.warn("Public platform summary unavailable",error);}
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
async function loadDiscoveries(reset){
  if(reset!==false){state.loading=true;state.error="";state.items=[];state.pageNumber=1;state.hasMore=false;render();}
  else{if(state.loadingMore||!state.hasMore)return;state.loadingMore=true;render();}
  try{
    const params=new URLSearchParams();
    if(state.category!=="Todos"){const category=state.categories.find(x=>x.name===state.category);if(category)params.set("category",category.slug);}
    params.set("page",String(reset===false?state.pageNumber+1:1));
    params.set("limit","20");
    params.set("sort",state.feedSort||"newest");
    const result=await apiRequest("/public/discoveries?"+params.toString());
    const rows=(result.items||[]).map(item=>mapCreation({id:item.id,data:()=>item}));
    state.pageNumber=result.page||1;state.hasMore=result.hasMore===true;
    state.items=reset===false?state.items.concat(rows):rows;state.error="";
  }catch(error){state.error=error.details?.error||error.message||"Não foi possível carregar as descobertas da base de dados.";}
  finally{state.loading=false;state.loadingMore=false;render();}
}
async function loadPopularDiscoveries(){
  const params=new URLSearchParams({sort:"popular",page:"1",limit:"8"});
  if(state.category!=="Todos"){
    const category=state.categories.find(item=>item.name===state.category);
    if(category)params.set("category",category.slug);
  }
  try{
    const result=await apiRequest("/public/discoveries?"+params.toString());
    state.popularItems=(result.items||[]).map(item=>mapCreation({id:item.id,data:()=>item}));
  }catch(error){
    state.popularItems=[];
    console.warn("Popular discoveries unavailable",error);
  }
  if(state.page==="discover")render();
}

async function searchDiscoveries(term){
  if(norm(term).length<2)return[];
  const result=await apiRequest("/public/discoveries?q="+encodeURIComponent(term)+"&limit=20");
  return(result.items||[]).map(item=>mapCreation({id:item.id,data:()=>item}));
}
async function loadDetail(id,seed=null,options={}){
  const from=seed||state.items.concat(state.saved).find(x=>x.id===id||x.slug===id);
  const slug=from?.slug||id;
  state.detail=from||null;state.detailLoading=true;state.page="detail";render();
  if(options.history!==false&&location.pathname!=="/discovery/"+encodeURIComponent(slug))history.pushState({page:"detail",slug},"","/discovery/"+encodeURIComponent(slug));
  try{
    const result=await apiRequest("/public/discoveries/"+encodeURIComponent(slug));
    const d=result.discovery;if(!d)throw new Error("Esta descoberta não existe ou ainda não está publicada.");
    state.detail=mapCreation({id:d.id,data:()=>d});
    state.detail.longDescription=d.description_markdown||d.short_description||"";
    state.detail.tags=Array.isArray(d.tags)?d.tags.map(tag=>typeof tag==="string"?tag:(document.documentElement.lang==="en"?(tag.name_en||tag.name_pt||tag.slug||""):(tag.name_pt||tag.name_en||tag.slug||""))):[];
    state.detail.coverUrl=d.cover_url||(d.media||[]).find(m=>m&&((m.media_role||m.role)==="cover"))?.asset_url||state.detail.coverUrl;
    state.detail.primaryUrl=d.primary_url||((d.links||[])[0]||{}).url||"";
    state.detail.media=Array.isArray(d.media)?d.media:[];
    state.detail.ratings=d.ratings||{count:0,average:null,distribution:[]};
    state.detail.reviews=Array.isArray(d.reviews)?d.reviews:[];
    state.detail.details=d.details||{};
    state.detail.is_liked=d.is_liked===true;state.detail.is_favorited=d.is_favorited===true;
    state.detail.likes=Number(d.likes_count||0);state.detail.favorites=Number(d.favorites_count||0);
  }catch(error){if(!from)state.detail=null;toast(error.message||"Não foi possível abrir esta descoberta.","error");}
  finally{state.detailLoading=false;render();}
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
  const creator=state.creators.find(item=>item.handle===handle);if(!creator)return;
  if(!state.user||!state.user.emailVerified){state.modal="auth";render();toast("Inicia sessão e confirma o email para seguir criadores.","notice");return;}
  try{
    const result=await apiRequest("/public/creators/"+encodeURIComponent(handle)+"/follow",{method:creator.is_following?"DELETE":"POST",body:{}});
    creator.is_following=result.following===true;creator.follower_count=Number(result.follower_count||0);render();
  }catch(error){toast(error.message||"Não foi possível actualizar o seguimento.","error");}
}
async function syncAccount(user){
  if(!user||!configured||!user.emailVerified)return null;
  const data=await apiRequest("/me",{},user);
  state.creator=data.creator_profile||null;
  try{await apiRequest("/admin/role",{},user);state.isAdmin=true;}catch(_){state.isAdmin=false;}
  return data;
}
async function loadAccount(){
  if(!state.user){state.creator=null;state.accountLoading=false;state.isAdmin=false;state.adminRole=null;render();return;}
  state.accountLoading=true;render();
  try{
    const [data,summary]=await Promise.all([apiRequest("/me"),apiRequest("/me/summary").catch(()=>({summary:null}))]);
    state.creator=data.creator_profile||null;state.userSummary=summary.summary||null;
    try{
      const role=await apiRequest("/admin/role");
      state.adminRole=role.role||null;
      state.isAdmin=state.adminRole==="owner";
    }catch(_){state.adminRole=null;state.isAdmin=false;}
  }catch(error){state.creator=null;state.userSummary=null;state.isAdmin=false;state.adminRole=null;toast(error.message||"Could not load account.","error");}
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
    if(!state.publicCreator)throw new Error("Perfil de criador não encontrado.");
  }catch(error){state.publicCreator=null;toast(error.message||"Não foi possível abrir o perfil do criador.","error");}
  state.publicCreatorLoading=false;render();window.scrollTo({top:0,behavior:"smooth"});
}
async function loadCreatorAnalytics(){
  if(!state.user||!state.creator){state.creatorAnalytics=null;state.creatorAnalyticsLoading=false;return;}
  state.creatorAnalyticsLoading=true;render();
  try{const result=await apiRequest("/me/analytics");state.creatorAnalytics=result||null;}
  catch(error){state.creatorAnalytics=null;toast(error.message||"Não foi possível carregar as estatísticas do criador.","error");}
  state.creatorAnalyticsLoading=false;render();
}
async function loadDrafts(){
  if(!state.user||!state.user.emailVerified){state.drafts=[];state.draftsLoading=false;return;}
  state.draftsLoading=true;render();
  try{const result=await apiRequest("/me/discoveries");state.drafts=result.discoveries||[];}
  catch(error){state.drafts=[];toast(error.message||"Não foi possível carregar os teus projectos.","error");}
  state.draftsLoading=false;render();
}
async function loadAdmin(){
  if(!state.user)return;
  state.adminLoading=true;state.adminErrors={};render();
  const requests={
    role:"/admin/role",overview:"/admin/overview",analytics:"/admin/analytics",
    queue:"/admin/review-queue?limit=50",publications:"/admin/discoveries?status=all&limit=50",
    categories:"/admin/categories",creators:"/admin/creators",users:"/admin/users",
    reports:"/admin/reports?status=all",rights:"/admin/rights-requests?status=all",audit:"/admin/audit?limit=50"
  };
  const entries=await Promise.all(Object.entries(requests).map(async([key,path])=>{
    try{return[key,await apiRequest(path)];}
    catch(error){state.adminErrors[key]=error.message||"Sem permissão para esta área.";return[key,null];}
  }));
  const data=Object.fromEntries(entries);
  state.adminRole=data.role?.role||null;
  state.adminOverview=data.overview?.overview||null;
  state.adminAnalytics=data.analytics?.analytics||null;
  state.adminQueue=data.queue?.items||[];
  state.adminItems=state.adminQueue;
  state.adminPublications=data.publications?.items||[];
  state.adminCategories=data.categories?.categories||[];
  state.adminCreators=data.creators?.creators||[];
  state.adminUsers=data.users?.users||[];
  state.adminReports=data.reports?.reports||[];
  state.adminRights=data.rights?.requests||[];
  state.adminAudit=data.audit?.items||[];
  state.isAdmin=Boolean(data.role);
  state.adminLoading=false;
  if(!state.isAdmin)toast("Esta área é reservada à administração da plataforma.","error");
  render();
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
  const maxBytes=900*1024;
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
    let scale=Math.min(1,1920/Math.max(sourceWidth,sourceHeight));
    const qualities=[0.88,0.82,0.76,0.70,0.64,0.58,0.52,0.46,0.40];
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
      if(attempt===3||attempt===6)scale*=0.84;
    }
    if(!best)throw new Error(t("imageCompressionFailed"));
    let finalBlob=best;
    let extension=finalBlob.type==="image/webp"?"webp":finalBlob.type==="image/jpeg"?"jpg":"png";
    let name=String(file.name||"project-image").replace(/\.[^.]+$/,"");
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
  if(compressed.size>1024*1024)throw new Error(t("imageUnderLimit"));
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
async function uploadEditorFiles(input,role){
  const files=Array.from(input.files||[]);
  if(!files.length)return;
  const discoveryId=state.editingDraft?.id;
  if(!discoveryId)throw new Error(t("saveDraftFirst"));
  if(role==="cover"&&files.length!==1)throw new Error(t("coverOnly"));
  const existing=Array.isArray(state.editingDraft.media)?state.editingDraft.media:[];
  const galleryCount=existing.filter(item=>(item.role||item.media_role)==="gallery").length;
  const remainingGallery=Math.max(0,2-galleryCount);
  if(role==="gallery"&&files.length>remainingGallery)throw new Error(t("galleryLimitReached"));
  const existingCount=existing.length;
  if(role==="gallery"&&existingCount+files.length>3)throw new Error(t("imageLimitReached"));
  input.disabled=true;
  try{
    for(let i=0;i<files.length;i++){
      toast(t("compressing")+" "+(i+1)+"/"+files.length,"notice");
      const uploaded=await uploadDiscoveryMedia(files[i],role,discoveryId,state.editingDraft.title||files[i].name);
      const savedKb=Math.max(1,Math.round(uploaded.stored_bytes/1024));
      toast(t("uploadingImage")+" "+(i+1)+"/"+files.length+" · "+savedKb+" KB","notice");
    }
    const refreshed=await apiRequest("/me/discoveries/"+encodeURIComponent(discoveryId));
    state.editingDraft=refreshed.discovery||state.editingDraft;
    state.editingDraft.category_id=state.editingDraft.categories?.find(item=>item.is_primary)?.id||state.editingDraft.category_id||"";
    state.editorType=state.editingDraft.item_type||"software";
    render();
    toast(files.length===1?t("uploadComplete"):files.length+" "+t("uploadCompleteMany"),"success");
  }finally{
    if(input&&document.body.contains(input))input.disabled=false;
  }
}

async function saveDraft(f){
  const form=root.querySelector('form[data-form="draft"]');
  const data={
    title:(f.title||"").trim(),tagline:(f.tagline||"").trim(),
    short_description:(f.short_description||"").trim(),description_markdown:(f.description_markdown||"").trim(),
    item_type:f.item_type||"other",primary_url:(f.primary_url||"").trim(),cover_url:(f.cover_url||"").trim(),
    category_id:f.category_id,language_code:f.language_code||"pt",
    tags:(f.tags||"").split(",").map(x=>x.trim()).filter(Boolean).slice(0,5),
    details:form?readSchemaDetails(form):{}
  };
  if(data.title.length<3||data.tagline.length<5||data.short_description.length<20)throw new Error("Preenche o nome, a frase de apresentação e uma descrição com pelo menos 20 caracteres.");
  if(!data.category_id)throw new Error("Escolhe uma categoria para o projecto.");
  if(data.primary_url&&!/^https:\/\//i.test(data.primary_url))throw new Error("A ligação oficial deve começar por https://.");
  if(data.cover_url&&!/^https:\/\//i.test(data.cover_url))throw new Error("A imagem de capa deve começar por https://.");
  const editing=state.editingDraft&&state.editingDraft.id;
  const category=state.categories.find(item=>item.id===data.category_id);
  const retainedExternalMedia=(state.editingDraft?.media||[])
    .filter(m=>m&&m.source_type!=="imagekit")
    .map(m=>({role:m.role||m.media_role||"gallery",url:m.url||m.asset_url,alt_text:m.alt_text||data.title}))
    .filter(m=>m.url);
  const body={
    title:data.title,tagline:data.tagline,short_description:data.short_description,
    description_markdown:data.description_markdown,item_type:data.item_type,
    primary_url:data.primary_url,language_code:data.language_code,details:data.details,
    categories:[{id:data.category_id,is_primary:true}],tags:data.tags,
    media:retainedExternalMedia,replace_cover:false,
    links:data.primary_url?[{type:"website",label:"Website oficial",url:data.primary_url}]:[]
  };
  const endpoint=editing?"/me/discoveries/"+encodeURIComponent(state.editingDraft.id):"/me/discoveries";
  const saved=await apiRequest(endpoint,{method:editing?"PATCH":"POST",body});
  state.editingDraft=saved.discovery||state.editingDraft;
  if(!state.editingDraft?.id)throw new Error("O rascunho foi guardado, mas não foi possível abrir o editor.");
  state.editingDraft.category_id=state.editingDraft.categories?.find(item=>item.is_primary)?.id||data.category_id;
  state.editorType=state.editingDraft.item_type||data.item_type;
  state.page="editor";
  await loadDrafts();
  state.page="editor";
  render();
  toast("Rascunho guardado. Agora adiciona a capa e as capturas do projeto.","success");
}
async function submitDraft(id){
  const rights=document.getElementById("draft-rights");
  if(!rights?.checked)throw new Error("Confirma os direitos de publicação antes de enviar.");
  const form=root.querySelector('form[data-form="draft"]');
  if(form){
    const f=Object.fromEntries(new FormData(form).entries());
    const details=readSchemaDetails(form);
    const data={
      title:(f.title||"").trim(),tagline:(f.tagline||"").trim(),
      short_description:(f.short_description||"").trim(),description_markdown:(f.description_markdown||"").trim(),
      primary_url:(f.primary_url||"").trim(),cover_url:(f.cover_url||"").trim(),
      tags:(f.tags||"").split(",").map(x=>x.trim()).filter(Boolean)
    };
    if(data.title.length<3||data.tagline.length<5||data.short_description.length<20||data.description_markdown.length<80)throw new Error("Completa o nome, a frase, a descrição curta e a descrição completa (mínimo 80 caracteres).");
    if(!/^https:\/\//i.test(data.primary_url))throw new Error("Adiciona a ligação oficial HTTPS.");
    const hasStoredCover=(state.editingDraft?.media||[]).some(media=>["cover","logo"].includes(media.role||media.media_role)&&Boolean(media.url||media.asset_url));
    if(!data.cover_url&&!hasStoredCover)throw new Error("Carrega uma imagem de capa através do ImageKit antes de enviar.");
    if(!data.tags.length)throw new Error("Adiciona pelo menos uma etiqueta.");
    const body={
      title:data.title,tagline:data.tagline,short_description:data.short_description,
      description_markdown:data.description_markdown,item_type:f.item_type,
      primary_url:data.primary_url,language_code:f.language_code,details,
      categories:[{id:f.category_id,is_primary:true}],tags:data.tags,
      media:data.cover_url?[{role:"cover",url:data.cover_url,alt_text:data.title}]:[],replace_cover:Boolean(data.cover_url),
      links:[{type:"website",label:"Website oficial",url:data.primary_url}]
    };
    await apiRequest("/me/discoveries/"+encodeURIComponent(id),{method:"PATCH",body});
  }
  await apiRequest("/me/discoveries/"+encodeURIComponent(id)+"/submit",{method:"POST",body:{rights_confirmed:true}});
  await loadDrafts();showPage("studio");toast("Projecto enviado para revisão.","success");
}
async function approveSubmission(id,submissionType="new"){
  const endpoint="/admin/discoveries/"+encodeURIComponent(id)+"/decision";
  if(submissionType==="edit"){
    await apiRequest(endpoint,{method:"POST",body:{submission_type:"edit",decision:"approve_edit"}});
  }else{
    await apiRequest(endpoint,{method:"POST",body:{decision:"approve"}});
    await apiRequest(endpoint,{method:"POST",body:{decision:"publish"}});
  }
  await loadAdmin();
}
function friendly(e){const c=e.code||"",m={"auth/invalid-email":"O endereço de email não é válido.","auth/user-not-found":"Email ou palavra-passe incorretos.","auth/wrong-password":"Email ou palavra-passe incorretos.","auth/invalid-credential":"Email ou palavra-passe incorretos.","auth/email-already-in-use":"Este email já tem uma conta. Experimenta iniciar sessão.","auth/weak-password":"Escolhe uma palavra-passe mais forte.","auth/too-many-requests":"Muitas tentativas. Aguarda um pouco e tenta novamente.","auth/network-request-failed":"Sem ligação à internet. Verifica os dados móveis ou Wi-Fi.","auth/popup-closed-by-user":"O início de sessão Google foi cancelado."};return m[c]||e.message||"Não foi possível concluir a operação. Tenta novamente.";}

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

async function submitForm(e){const form=e.target.closest("form[data-form]");if(!form)return;e.preventDefault();formSubmitting=true;const kind=form.dataset.form,d=Object.fromEntries(new FormData(form).entries()),button=form.querySelector('button[type="submit"]');if(button){button.disabled=true;button.textContent="A processar...";}try{if(kind==="auth"){if(!configured)throw new Error("O Firebase ainda não está configurado.");if(state.authMode==="register"){const c=await createUserWithEmailAndPassword(auth,d.email.trim(),d.password);if(d.name)await updateProfile(c.user,{displayName:d.name.trim()});await sendEmailVerification(c.user);document.getElementById("auth-message").innerHTML='<div class="success">Conta criada. Enviámos um link de confirmação para '+esc(c.user.email)+'. Confirma o email antes de utilizar as funcionalidades da conta.</div>';}else{const c=await signInWithEmailAndPassword(auth,d.email.trim(),d.password);if(!c.user.emailVerified){await sendEmailVerification(c.user);document.getElementById("auth-message").innerHTML='<div class="notice">Enviámos uma ligação de confirmação para '+esc(c.user.email)+'.</div>';}else{await syncAccount(c.user);state.modal="";toast("Sessão iniciada.","success");render();}}}else if(kind==="creator"){if(!state.user||!state.user.emailVerified)throw new Error("Confirma primeiro o teu email.");await createCreator(d);}else if(kind==="draft"){await saveDraft(d);}else if(kind==="review"){await submitReview(d);}else if(kind==="admin-category"){await apiRequest("/admin/categories",{method:"POST",body:{...d,sort_order:0}});toast("Categoria criada.","success");await loadAdmin();}}catch(err){const target=kind==="auth"?document.getElementById("auth-message"):null;if(target)target.innerHTML='<div class="error">'+esc(friendly(err))+'</div>';else toast(friendly(err),"error");}finally{if(button&&document.body.contains(button))button.disabled=false;formSubmitting=false;if(pendingRender&&!editableFieldFocused())render(true);}}
async function clickAction(e){const b=e.target.closest("[data-action]");if(!b)return;const a=b.dataset.action;try{if(a==="tab")showPage(["discover","categories","create","saved","profile"][Number(b.dataset.tab)]||"discover");else if(a==="category"){state.category=b.dataset.category||"Todos";state.feedSort="newest";state.page="discover";const category=state.categories.find(item=>item.name===state.category);history.pushState({page:"discover",category:category?.slug||""},"",category?"/category/"+encodeURIComponent(category.slug):"/");await Promise.all([loadDiscoveries(true),loadPopularDiscoveries()]);}else if(a==="feed-mode"){state.feedSort=b.dataset.mode==="popular"?"popular":"newest";state.category="Todos";state.page="discover";await loadDiscoveries(true);}else if(a==="theme"){state.theme=state.theme==="dark"?"light":"dark";localStorage.setItem("nd-theme",state.theme);render();}else if(a==="saver"){state.dataSaver=!state.dataSaver;localStorage.setItem("nd-saver",String(state.dataSaver));render();}else if(a==="search"){state.modal="search";state.searchResults=[];render();setTimeout(()=>document.getElementById("search-input")?.focus(),50);}else if(a==="close-modal"){if(e.target===b||b.classList.contains("modal-close")){state.modal="";render();}}else if(a==="auth"){state.modal="auth";state.authMode="login";state.showPassword=false;render();}else if(a==="auth-mode"){state.authMode=b.dataset.mode;state.showPassword=false;render();}else if(a==="toggle-password"){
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
}else if(a==="google"){if(!configured)throw new Error("O Firebase ainda não está configurado.");const r=await signInWithPopup(auth,new GoogleAuthProvider());await syncAccount(r.user);state.modal="";await loadAccount();toast("Sessão iniciada com Google.","success");}else if(a==="reset-password"){const email=document.querySelector('form[data-form="auth"] input[name="email"]')?.value||"";if(!email.includes("@"))throw new Error("Escreve primeiro o teu endereço de email.");await sendPasswordResetEmail(auth,email.trim());document.getElementById("auth-message").innerHTML='<div class="success">Enviámos uma ligação para redefinir a palavra-passe.</div>';}else if(a==="logout"){await signOut(auth);state.creator=null;state.saved=[];showPage("discover");toast("Sessão terminada.","success");}else if(a==="creator-profile"){const handle=b.dataset.handle;if(handle)await loadCreatorProfile(handle);}else if(a==="open-item")await loadDetail(b.dataset.slug||b.dataset.id);else if(a==="toggle-save")await toggleSaved(b.dataset.id);else if(a==="toggle-like")await toggleLike(b.dataset.id);else if(a==="follow-creator"){await toggleFollow(b.dataset.handle);if(state.page==="creator-public"&&state.publicCreator)await loadCreatorProfile(state.publicCreator.handle,{history:false});}else if(a==="refresh-creators"){await loadCreators();render();}else if(a==="back")showPage("discover");else if(a==="more")await loadDiscoveries(false);else if(a==="retry")await loadDiscoveries(true);else if(a==="saved")showPage("saved");else if(a==="creator-start"){if(!state.user){state.modal="auth";render();return;}if(!state.user.emailVerified)throw new Error("Confirma o teu email para ativar um perfil de criador.");if(state.creator)showPage("studio");else showPage("creator-setup");}else if(a==="studio")showPage("studio");else if(a==="creator-refresh-analytics")await loadCreatorAnalytics();else if(a==="refresh-account")await loadAccount();else if(a==="discover-following")showPage("following");else if(a==="following-more")await loadFollowing(false);else if(a==="new-draft"){state.editingDraft=null;state.editorType="software";showPage("editor");}else if(a==="edit-draft"){const row=state.drafts.find(x=>x.id===b.dataset.id);if(!row)throw new Error("Rascunho não encontrado.");if(!["draft","changes_requested"].includes(row.status))throw new Error("Este projecto não está editável.");const result=await apiRequest("/me/discoveries/"+encodeURIComponent(row.id));state.editingDraft=result.discovery||row;state.editingDraft.category_id=state.editingDraft.categories?.find(x=>x.is_primary)?.id||"";state.editorType=state.editingDraft.item_type||"software";showPage("editor");}else if(a==="submit-draft")await submitDraft(b.dataset.id);else if(a==="admin")showPage("admin");else if(a==="admin-refresh")await loadAdmin();else if(a==="admin-tab"){state.adminTab=b.dataset.tab||"overview";render();}else if(a==="admin-decision"){const decision=b.dataset.decision||"approve";let creator_message="";if(["request_changes","reject","request_edit_changes","reject_edit"].includes(decision)){creator_message=window.prompt("Mensagem para o criador (obrigatória):","");if(!creator_message||!creator_message.trim())throw new Error("Escreve uma mensagem para o criador.");}await apiRequest("/admin/discoveries/"+encodeURIComponent(b.dataset.id)+"/decision",{method:"POST",body:{decision,submission_type:b.dataset.submissionType||"new",creator_message}});toast("Decisão de moderação guardada.","success");await loadAdmin();}else if(a==="admin-feature"){await apiRequest("/admin/discoveries/"+encodeURIComponent(b.dataset.id)+"/featured",{method:"POST",body:{is_featured:b.dataset.featured==="true",featured_rank:10}});toast(b.dataset.featured==="true"?"Publicação destacada.":"Destaque removido.","success");await loadAdmin();}else if(a==="admin-category-active"){const category=state.adminCategories.find(item=>item.id===b.dataset.id);if(!category)throw new Error("Categoria não encontrada.");await apiRequest("/admin/categories/"+encodeURIComponent(category.id),{method:"PATCH",body:{is_active:b.dataset.active==="true"}});await loadAdmin();toast("Categoria atualizada.","success");}else if(a==="admin-user-status"){await apiRequest("/admin/users/"+encodeURIComponent(b.dataset.id)+"/status",{method:"POST",body:{status:b.dataset.status}});await loadAdmin();toast("Estado da conta atualizado.","success");}else if(a==="admin-report-status"){await apiRequest("/admin/reports/"+encodeURIComponent(b.dataset.id)+"/decision",{method:"POST",body:{status:b.dataset.status,resolution_note:b.dataset.status==="resolved"?"Resolvido no Admin Console":""}});await loadAdmin();toast("Denúncia atualizada.","success");}else if(a==="admin-rights-status"){await apiRequest("/admin/rights-requests/"+encodeURIComponent(b.dataset.id)+"/decision",{method:"POST",body:{status:b.dataset.status,resolution_note:"Atualizado no Admin Console"}});await loadAdmin();toast("Pedido atualizado.","success");}else if(a==="approve"){await approveSubmission(b.dataset.id,b.dataset.submissionType||"new");toast("Decisão registada.","success");}else if(a==="info")showPage("info");else if(a==="resend-verification"){await sendEmailVerification(state.user);toast("Enviámos outra ligação de confirmação.","success");}else if(a==="refresh-verification"){await reload(state.user);state.user=auth.currentUser;if(state.user.emailVerified)await syncAccount(state.user);await loadAccount();toast(state.user.emailVerified?"Email confirmado.":"O email ainda não aparece como confirmado.","notice");}}catch(err){toast(friendly(err),"error");}}
async function searchInput(e){if(e.target.id!=="search-input")return;const term=e.target.value.trim(),serial=++state.searchSerial;clearTimeout(state.searchTimer);const box=document.getElementById("search-results");if(term.length<2){if(box)box.innerHTML='<p class="page-subtitle">Escreve pelo menos duas letras para pesquisar.</p>';return;}if(box)box.innerHTML=loading("A pesquisar...");state.searchTimer=setTimeout(async()=>{try{const result=await searchDiscoveries(term);if(serial!==state.searchSerial)return;state.searchResults=result;const target=document.getElementById("search-results");if(target)target.innerHTML=result.length?result.map(x=>'<button class="search-result" data-action="search-open" data-id="'+esc(x.id)+'" style="--card-gradient:'+gradient(x)+'"><span class="list-icon">'+icon(x)+'</span><span><strong>'+esc(x.name)+'</strong><small>'+esc(x.category)+' · '+esc(x.creator)+'</small></span></button>').join(""):panel("Não encontrámos resultados","Experimenta outras palavras.");}catch(err){const target=document.getElementById("search-results");if(target)target.innerHTML=panel("Pesquisa indisponível","Tenta novamente dentro de alguns instantes.");}},350);}
root.addEventListener("focusin",()=>clearTimeout(renderResumeTimer));
root.addEventListener("focusout",e=>{
  if(e.target&&e.target.matches("input,textarea,select"))scheduleDeferredRender();
});
root.addEventListener("submit",submitForm);
root.addEventListener("click",async e=>{const b=e.target.closest('[data-action="search-open"]');if(b){const item=state.searchResults.find(x=>x.id===b.dataset.id);state.modal="";render();if(item)await loadDetail(item.id,item);return;}await clickAction(e);});
root.addEventListener("input",searchInput);
root.addEventListener("change",async e=>{
  if(e.target.id==="creator-avatar-file"){try{await uploadCreatorAvatar(e.target);}catch(error){toast(friendly(error),"error");}return;}
  if(e.target.matches("select[data-action=admin-creator-verification]")){try{await apiRequest("/admin/creators/"+encodeURIComponent(e.target.dataset.id)+"/verification",{method:"POST",body:{status:e.target.value}});toast("Verificação do criador atualizada.","success");await loadAdmin();}catch(error){toast(friendly(error),"error");}return;}
  if(e.target.id==="draft-cover-file"){try{await uploadEditorFiles(e.target,"cover");}catch(error){toast(friendly(error),"error");}return;}
  if(e.target.id==="draft-gallery-files"){try{await uploadEditorFiles(e.target,"gallery");}catch(error){toast(friendly(error),"error");}return;}
  if(e.target.matches('select[data-action="language"]')){
    const prior=state.categories.find(category=>category.name===state.category);
    const priorSlug=prior?.slug||directCategorySlug();
    const form=root.querySelector("form[data-form]");
    pendingFormKind=form?.dataset.form||null;
    e.target.blur();
    setLocale(e.target.value);
    await loadCategories();
    if(priorSlug){const selected=state.categories.find(category=>category.slug===priorSlug);state.category=selected?.name||"Todos";}
    render(true);
    return;
  }
  if(e.target.id==="draft-type"){
    state.editorType=e.target.value;
    const form=root.querySelector('form[data-form="draft"]');
    const fields=root.querySelector("#type-fields-container");
    if(form&&fields)fields.innerHTML=renderTypeFields(state.editorType,readSchemaDetails(form));
  }
});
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
function attachAuthListener(){
  onAuthStateChanged(auth,async user=>{
    state.user=user;state.creator=null;state.isAdmin=false;state.adminRole=null;state.saved=[];
    if(user?.emailVerified){try{await syncAccount(user);}catch(error){console.warn("D1 account sync unavailable",error);}}
    await loadCreators();
    render();
    if(state.page==="saved"&&user?.emailVerified)loadSaved();
    if(state.page==="profile"&&user?.emailVerified)loadAccount();
    if(state.page==="following"&&user?.emailVerified)loadFollowing(true);
    if(state.page==="studio"&&user?.emailVerified){await loadAccount();loadDrafts();loadCreatorAnalytics();}
    if(state.page==="admin"&&user?.emailVerified){await loadAccount();loadAdmin();}
    if(state.page==="creator-public"&&user?.emailVerified)loadAccount();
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
    attachAuthListener();
  }catch(error){
    console.warn("Firebase authentication could not initialize; public Discover remains available.",error);
    state.user=null;
    render();
  }
}

function directDiscoverySlug(){
  const prefix="/discovery/";
  if(!location.pathname.startsWith(prefix))return "";
  const tail=location.pathname.slice(prefix.length);
  const slug=tail.endsWith("/")?tail.slice(0,-1):tail;
  return slug&&!slug.includes("/")&&/^[a-z0-9-]+$/i.test(slug)?slug:"";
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
function directAdminApp(){
  return location.pathname.replace(/\/+$/,"")==="/admin";
}
window.addEventListener("popstate",()=>{
  const slug=directDiscoverySlug(),categorySlug=directCategorySlug(),creatorHandle=directCreatorHandle();
  if(slug){loadDetail(slug,null,{history:false});}
  else if(directAdminApp()){state.page="admin";render();if(state.user?.emailVerified)loadAdmin();}
  else if(directCreatorApp()){state.page="studio";render();if(state.user?.emailVerified){loadDrafts();loadCreatorAnalytics();}}
  else if(creatorHandle){loadCreatorProfile(creatorHandle,{history:false});}
  else{
    state.page="discover";state.detail=null;state.publicCreator=null;state.adminRole=null;
    const category=state.categories.find(item=>item.slug===categorySlug);
    state.category=category?category.name:"Todos";state.feedSort="newest";
    render();Promise.all([loadDiscoveries(true),loadPopularDiscoveries(),loadPublicSummary()]);
  }
});

function boot(){
  const direct=directDiscoverySlug(),categorySlug=directCategorySlug(),creatorHandle=directCreatorHandle();
  if(directAdminApp())state.page="admin";
  else if(directCreatorApp())state.page="studio";

  // Never keep the user trapped on the splash screen while network services initialize.
  render();

  Promise.all([loadCategories(),loadCreators(),loadFormSchemas(),loadPublicSummary()])
    .then(async()=>{
      if(categorySlug){const category=state.categories.find(item=>item.slug===categorySlug);state.category=category?category.name:"Todos";}
      render();
      if(direct){await loadDetail(direct,null,{history:false});}
      else if(creatorHandle){await loadCreatorProfile(creatorHandle,{history:false});}
      else if(directAdminApp()||directCreatorApp()){
        if(state.user?.emailVerified){if(directAdminApp())await loadAdmin();else{await loadDrafts();await loadCreatorAnalytics();}}
      }else await Promise.all([loadDiscoveries(true),loadPopularDiscoveries()]);
    })
    .catch(error=>{
      console.error("Discover initialization failed",error);
      state.loading=false;
      render();
      toast("Alguns serviços não responderam. A plataforma continua disponível; tenta atualizar a página.","error");
    });
}
boot();
initializeFirebase();
