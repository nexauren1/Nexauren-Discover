import {esc} from "./utils.js";

export function brand(extra){
  return '<a class="brand '+(extra||'')+'" href="/" aria-label="Nexauren Discover home"><span class="brand-mark">N</span><span class="brand-word">discover<em>.</em><small>BY NEXAUREN</small></span></a>';
}

export function previewBanner(){
  return '<div class="preview-banner"><i class="preview-dot"></i><span>TEST ENVIRONMENT</span><span>Approved listings · measured performance · transparent promotions</span></div>';
}

export function publicHeader(active){
  const links=[
    ["/","Discover"],
    ["/explore/","Explore"],
    ["/collections/","Collections"],
    ["/saved/","Saved"],
    ["/pricing/","Campaigns"]
  ];
  const isActive=href=>active===href||(href==="/explore/"&&(active.startsWith("/category/")||active.startsWith("/item/")))||(href==="/collections/"&&active.startsWith("/collection/"))||(href==="/pricing/"&&(active.startsWith("/checkout/")||active.startsWith("/payment/")));
  const nav=links.map(item=>'<a class="nav-link '+(isActive(item[0])?'active':'')+'" href="'+item[0]+'"'+(isActive(item[0])?' aria-current="page"':'')+'>'+item[1]+'</a>').join("");
  const drawer=links.map((item,index)=>'<a class="mobile-drawer-link '+(isActive(item[0])?'active':'')+'" href="'+item[0]+'"><span class="drawer-index">0'+(index+1)+'</span><span>'+item[1]+'</span><span class="drawer-arrow">↗</span></a>').join("");
  return previewBanner()+
    '<header class="public-header">'+brand()+
      '<nav class="main-nav" aria-label="Main navigation">'+nav+'</nav>'+
      '<div class="header-actions">'+
        '<a class="header-search" href="/explore/" aria-label="Search Discover"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4.2 4.2"/></svg><span>Search</span><kbd>/</kbd></a>'+
        '<a class="button button-small button-secondary owner-entry" href="/studio/">Owner Studio</a>'+
        '<button class="mobile-menu" type="button" data-menu-toggle aria-label="Open navigation menu" aria-expanded="false" aria-controls="discover-mobile-menu"><span></span><span></span></button>'+
      '</div>'+
    '</header>'+
    '<div class="mobile-menu-layer" data-mobile-menu hidden>'+
      '<button type="button" class="mobile-menu-backdrop" data-menu-close aria-label="Close navigation menu"></button>'+
      '<aside class="mobile-menu-panel" id="discover-mobile-menu" aria-label="Mobile navigation">'+
        '<div class="mobile-menu-head">'+brand("mobile-menu-brand")+'<button type="button" class="mobile-menu-close" data-menu-close aria-label="Close menu">×</button></div>'+
        '<div class="mobile-menu-eyebrow">EXPLORE NEXAUREN DISCOVER</div>'+
        '<nav class="mobile-menu-links">'+drawer+'</nav>'+
        '<div class="mobile-menu-bottom"><a class="button button-primary" href="/studio/">Open Owner Studio ↗</a><a class="mobile-menu-secondary" href="/login/">Sign in to your account</a></div>'+
      '</aside>'+
    '</div>';
}

export function footer(){
  return '<footer class="site-footer container"><div class="footer-main">'+brand("footer-brand")+
    '<p>A little less noise.<br>A lot more worth finding.</p>'+
    '<div class="footer-links"><a href="/explore/">Explore</a><a href="/pricing/">Campaigns</a><a href="/about/">About</a><a href="/help/">Help</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="https://nexaurenstory.com/" target="_blank" rel="noopener noreferrer">Nexauren</a></div>'+
    '</div><div class="footer-bottom"><span>© 2026 Nexauren Discover</span><span>Made for the curious</span><span>TEST ENVIRONMENT</span></div></footer>'+
    '<div class="toast-region" aria-live="polite" aria-atomic="true"></div>';
}

export function pageIntro(eyebrow,title,description){
  return '<div class="page-intro container"><div class="eyebrow">'+esc(eyebrow)+'</div><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p></div>';
}

export function listingCard(item){
  return '<article class="discovery-card"><a class="card-art '+esc(item.art||"")+'" href="/item/'+esc(item.slug)+'/" aria-label="View '+esc(item.name)+'"><span>APPROVED DISCOVERY</span><strong class="card-symbol">'+esc(item.symbol||"N")+'</strong></a>'+
    '<div class="card-body"><div class="card-meta"><span class="card-type">'+esc(item.category||"Discovery")+'</span><button class="save-button" type="button" data-save-id="'+esc(item.id)+'" aria-label="Save '+esc(item.name)+'" aria-pressed="false">♡</button></div>'+
    '<h3><a href="/item/'+esc(item.slug)+'/">'+esc(item.name)+'</a></h3><p>'+esc(item.description||"")+'</p><div class="card-foot"><span>Approved listing</span><span>↗</span></div></div></article>';
}

export function categoryCard(category){
  return '<a class="category-card" data-category-slug="'+esc(category.slug)+'" href="/category/'+esc(category.slug)+'/"><span class="category-icon">'+esc(category.icon||"◇")+'</span><span><strong>'+esc(category.name)+'</strong><br><small>'+esc(category.desc||category.description||"Explore this category.")+'</small></span><span class="arrow">↗</span></a>';
}

export function emptyState(icon,title,description,action){
  return '<div class="empty-state"><div class="empty-icon">'+icon+'</div><h3>'+esc(title)+'</h3><p>'+esc(description)+'</p>'+(action||"")+'</div>';
}

export function toast(message){
  const region=document.querySelector(".toast-region");if(!region)return;
  const node=document.createElement("div");node.className="toast";node.textContent=message;region.append(node);
  setTimeout(()=>node.remove(),3800);
}
