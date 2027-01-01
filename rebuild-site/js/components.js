import {esc} from "./utils.js";

const iconShapes={
 search:'<circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4.2 4.2"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.4 5.2-5.2 2.4 2.4-5.2 5.2-2.4Z"/>',
 grid:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
 bookmark:'<path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.8L6 21V4.8Z"/>',
 sparkles:'<path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/><path d="m5 2 .6 1.7L7 4.3l-1.4.6L5 6.3l-.6-1.4L3 4.3l1.4-.6L5 2Z"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
 mobile:'<rect x="6" y="2.5" width="12" height="19" rx="2.3"/><path d="M10 5h4M10.5 18.5h3"/>',
 briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2"/>',
 book:'<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22V4.5Z"/><path d="M4 5v14a3 3 0 0 1 3-3h13M8 6h8"/>',
 palette:'<path d="M12 3a9 9 0 1 0 0 18h1.2a2.3 2.3 0 0 0 1.5-4c-.9-.8-.4-2.2.8-2.2H17A4 4 0 0 0 21 11c0-4.4-4-8-9-8Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="15" cy="7.5" r="1"/>',
 shield:'<path d="M12 22s8-3.8 8-10V5l-8-3-8 3v7c0 6.2 8 10 8 10Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/>',
 heart:'<path d="M20.8 8.8c0 5.2-8.8 10.2-8.8 10.2S3.2 14 3.2 8.8A4.7 4.7 0 0 1 12 6.1a4.7 4.7 0 0 1 8.8 2.7Z"/>',
 music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
 chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 users:'<path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7" r="3.5"/><path d="M17 11a3.5 3.5 0 1 0-1.2-6.8M17 14.5a4 4 0 0 1 4 4V20"/>',
 credit:'<rect x="2.5" y="5" width="19" height="14" rx="2.3"/><path d="M2.5 9h19M6 14h4"/>',
 arrow:'<path d="M4 12h15M13 5l7 7-7 7"/>',
 external:'<path d="M13 4h7v7M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
 chevron:'<path d="m9 18 6-6-6-6"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>',
 filter:'<path d="M4 6h16M7 12h10M10 18h4"/><circle cx="8" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="18" r="1.5" fill="currentColor"/>'
};

export function icon(name,extraClass=""){
  return '<svg class="ui-icon '+esc(extraClass)+'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(iconShapes[name]||iconShapes.sparkles)+'</svg>';
}

export function brand(extra){
  return '<a class="brand '+(extra||'')+'" href="/" aria-label="Nexauren Discover home"><span class="brand-mark"><svg viewBox="0 0 32 32" width="25" height="25" fill="none" aria-hidden="true"><path d="M16 3.5 26.8 9.7v12.6L16 28.5 5.2 22.3V9.7L16 3.5Z" stroke="url(#discoverMark)" stroke-width="2"/><path d="m16 9 6.1 3.5v7L16 23l-6.1-3.5v-7L16 9Z" stroke="#7EE7E0" stroke-width="1.5"/><defs><linearGradient id="discoverMark" x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse"><stop stop-color="#35E3E1"/><stop offset=".55" stop-color="#8D82FF"/><stop offset="1" stop-color="#3D8DFF"/></linearGradient></defs></svg></span><span class="brand-word">Nexauren<small>DISCOVER</small></span></a>';
}

export function previewBanner(){
  return '<div class="preview-banner"><i class="preview-dot"></i><span>TEST ENVIRONMENT</span><span>Approved listings · measured performance · transparent promotions</span></div>';
}

export function publicHeader(active){
  const links=[
    ["/","Discover","compass"],
    ["/explore/","Categories","grid"],
    ["/studio/listings/new/","Submit Project","sparkles"],
    ["/saved/","Bookmarks","bookmark"]
  ];
  const isActive=href=>active===href||(href==="/explore/"&&(active.startsWith("/category/")||active.startsWith("/item/")))||(href==="/studio/listings/new/"&&active.startsWith("/studio/listings/"))||(href==="/saved/"&&active==="/saved/");
  const nav=links.map(item=>'<a class="nav-link '+(isActive(item[0])?'active':'')+'" href="'+item[0]+'"'+(isActive(item[0])?' aria-current="page"':'')+'><span class="nav-link-icon">'+icon(item[2])+'</span><span>'+item[1]+'</span></a>').join("");
  const drawer=links.map((item,index)=>'<a class="mobile-drawer-link '+(isActive(item[0])?'active':'')+'" href="'+item[0]+'"><span class="drawer-index">0'+(index+1)+'</span><span class="drawer-icon">'+icon(item[2])+'</span><span class="drawer-label">'+item[1]+'</span><span class="drawer-arrow">'+icon("arrow")+'</span></a>').join("");
  return '<header class="public-header">'+brand()+
    '<nav class="main-nav" aria-label="Main navigation">'+nav+'</nav>'+
    '<form class="header-search-form" action="/explore/" method="get" role="search">'+icon("search")+'<input name="q" type="search" placeholder="Search tools, projects or categories…" aria-label="Search Discover"><button type="submit" aria-label="Submit search">'+icon("arrow")+'</button></form>'+
    '<div class="header-actions">'+
      '<a class="button button-primary submit-entry" href="/studio/listings/new/">'+icon("sparkles")+' Submit</a>'+
      '<a class="header-owner-entry" href="/studio/">Owner Studio</a>'+
      '<button class="mobile-menu" type="button" data-menu-toggle aria-label="Open navigation menu" aria-expanded="false" aria-controls="discover-mobile-menu">'+icon("menu")+'</button>'+
    '</div>'+
  '</header>'+
  '<div class="mobile-menu-layer" data-mobile-menu hidden>'+
    '<button type="button" class="mobile-menu-backdrop" data-menu-close aria-label="Close navigation menu"></button>'+
    '<aside class="mobile-menu-panel" id="discover-mobile-menu" aria-label="Mobile navigation">'+
      '<div class="mobile-menu-head">'+brand("mobile-menu-brand")+'<button type="button" class="mobile-menu-close" data-menu-close aria-label="Close menu">'+icon("close")+'</button></div>'+
      '<div class="mobile-menu-eyebrow">EXPLORE NEXAUREN DISCOVER</div>'+
      '<nav class="mobile-menu-links">'+drawer+'</nav>'+
      '<div class="mobile-menu-bottom"><a class="button button-primary" href="/studio/">Open Owner Studio '+icon("external")+'</a><a class="mobile-menu-secondary" href="/login/">Sign in to your account</a></div>'+
    '</aside>'+
  '</div>'+
  '<nav class="mobile-bottom-nav" aria-label="Primary mobile navigation">'+
    '<a href="/" '+(active==="/"?'aria-current="page"':'')+'>'+icon("compass")+'<span>Discover</span></a>'+
    '<a href="/explore/" '+(active==="/explore/"?'aria-current="page"':'')+'>'+icon("grid")+'<span>Categories</span></a>'+
    '<a href="/saved/" '+(active==="/saved/"?'aria-current="page"':'')+'>'+icon("bookmark")+'<span>Saved</span></a>'+
    '<a href="/studio/" '+(active.startsWith("/studio/")?'aria-current="page"':'')+'>'+icon("users")+'<span>Profile</span></a>'+
  '</nav>';
}

export function footer(){
  const links=[["/explore/","Explore"],["/studio/","For creators"],["/about/","About"],["/help/","Help"],["/privacy/","Privacy"],["/terms/","Terms"]];
  return '<footer class="site-footer container"><div class="footer-main">'+brand("footer-brand")+
    '<div class="footer-message"><span class="eyebrow">A CURATED PLACE TO BEGIN</span><p>A little less noise.<br>A lot more worth finding.</p><a class="button button-secondary button-small" href="/explore/">Explore Discover '+icon("arrow")+'</a></div>'+
    '<nav class="footer-links" aria-label="Footer navigation">'+links.map(([href,label])=>'<a href="'+href+'">'+label+icon("chevron")+'</a>').join("")+'<a href="https://nexaurenstory.com/" target="_blank" rel="noopener noreferrer">Nexauren'+icon("external")+'</a></nav>'+
    '</div><div class="footer-bottom"><span>© 2027 Nexauren Discover</span><span>Made for the curious</span><span>TEST ENVIRONMENT</span></div></footer>'+
    '<div class="toast-region" aria-live="polite" aria-atomic="true"></div>';
}

export function pageIntro(eyebrow,title,description){
  return '<div class="page-intro container"><div class="eyebrow">'+esc(eyebrow)+'</div><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p></div>';
}

const categoryIcons={
 "tools-software":"filter","ai-technology":"sparkles","websites-platforms":"globe",
 "apps-games":"mobile","business-services":"briefcase","education-resources":"book",
 "design-creativity":"palette","marketing-seo":"chart","security-privacy":"shield",
 "lifestyle":"heart","music-audio":"music","other":"layers"
};

export function categoryCard(category){
  const symbol=categoryIcons[category.slug]||"layers";
  return '<a class="category-card" data-category-slug="'+esc(category.slug)+'" href="/category/'+esc(category.slug)+'/"><span class="category-icon">'+icon(symbol)+'</span><span class="category-card-copy"><strong>'+esc(category.name)+'</strong><small>'+esc(category.desc||category.description||"Explore this category.")+'</small></span><span class="category-card-action">Explore '+icon("arrow")+'</span></a>';
}

export function listingCard(item){
  return '<article class="discovery-card"><a class="card-art '+esc(item.art||"")+'" href="/item/'+esc(item.slug)+'/" aria-label="View '+esc(item.name)+'"><span>APPROVED DISCOVERY</span><strong class="card-symbol">'+esc(item.symbol||"N")+'</strong></a>'+
    '<div class="card-body"><div class="card-meta"><span class="card-type">'+esc(item.category||"Discovery")+'</span><button class="save-button" type="button" data-save-id="'+esc(item.id)+'" aria-label="Save '+esc(item.name)+'" aria-pressed="false">♡</button></div>'+
    '<h3><a href="/item/'+esc(item.slug)+'/">'+esc(item.name)+'</a></h3><p>'+esc(item.description||"")+'</p><div class="card-foot"><span>Approved listing</span><a class="button button-primary button-small" href="/item/'+esc(item.slug)+'/">Open listing '+icon("arrow")+'</a></div></div></article>';
}

export function emptyState(iconName,title,description,action){
  const symbol=iconShapes[iconName]?icon(iconName):esc(iconName);
  return '<div class="empty-state"><div class="empty-icon">'+symbol+'</div><h3>'+esc(title)+'</h3><p>'+esc(description)+'</p>'+(action||"")+'</div>';
}

export function toast(message){
  const region=document.querySelector(".toast-region");if(!region)return;
  const node=document.createElement("div");node.className="toast";node.textContent=message;region.append(node);
  setTimeout(()=>node.remove(),3800);
}
