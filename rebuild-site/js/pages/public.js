import {categories,collections} from "../data.js";
import {esc} from "../utils.js";
import {pageIntro,categoryCard,emptyState} from "../components.js";

function catalogSection(title,description,kind="organic"){
  return '<section class="section container catalog-section">'+
    '<div class="section-head"><div><div class="eyebrow">'+(kind==="featured"?"PRIORITY DISCOVERIES":"THE DISCOVER CATALOGUE")+'</div>'+
    '<h2>'+esc(title)+'</h2><p>'+esc(description)+'</p></div></div>'+
    '<div class="'+(kind==="featured"?"featured-track":"discovery-grid live-catalog-grid")+'" data-catalog-'+kind+' aria-busy="true"></div>'+
    '</section>';
}

function home(){
  const categoryLinks=categories.slice(0,6).map(category=>
    '<a class="chip" href="/category/'+esc(category.slug)+'/">'+esc(category.name)+'</a>'
  ).join("");
  return '<main>'+
    '<section class="hero container"><div class="hero-copy">'+
      '<div class="eyebrow">A more intentional way to explore</div>'+
      '<h1>Discover<br><span>something better.</span></h1>'+
      '<p>Find useful products, thoughtful tools, independent businesses and ideas worth knowing. Less noise. More discoveries that help you move forward.</p>'+
      '<form class="hero-search" action="/explore/" method="get" role="search">'+
        '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4.2 4.2"/></svg>'+
        '<input name="q" type="search" placeholder="Search products, tools and businesses…" aria-label="Search Discover">'+
        '<button class="button button-primary">Explore <span>↗</span></button>'+
      '</form>'+
      '<form class="home-filter-panel" action="/explore/" method="get" aria-label="Quick catalogue filters"><label><span>Category</span><select name="category" data-category-select><option value="">All categories</option>'+categories.map(item=>'<option value="'+esc(item.slug)+'">'+esc(item.name)+'</option>').join("")+'</select></label><label><span>Sort</span><select name="sort"><option value="recommended">Recommended</option><option value="trending">Rising interest</option><option value="newest">Newest</option></select></label><button class="button button-secondary">Apply filters ↗</button></form>'+
      '<div class="home-filter-row"><span>Popular categories</span>'+categoryLinks+'</div>'+
      '<div class="hero-proof"><span class="proof-icon">✓</span> Useful over viral · Verified listings · Clear sponsored labels</div>'+
    '</div><div class="hero-visual"><div class="hero-glow"></div><div class="hero-board">'+
      '<div class="board-top"><span class="board-window-dots"><i></i><i></i><i></i></span><span>THE DISCOVERY EDIT</span><span>01 / 04</span></div>'+
      '<div class="board-feature"><div class="board-kicker">A BETTER PLACE TO BEGIN</div><h2>Find what<br>moves you forward.</h2><p>Useful products. Clear choices. Better discovery.</p></div>'+
      '<div class="board-grid"><div class="board-tile"><i>01 / BUILD</i><b>Build better</b><small>Tools for real work</small></div><div class="board-tile"><i>02 / CREATE</i><b>Create more</b><small>Room for new ideas</small></div><div class="board-tile"><i>03 / GROW</i><b>Grow clearly</b><small>Find your next step</small></div></div>'+
    '</div><div class="float-note top"><span class="proof-icon">✳</span><span><strong>Verified discoveries</strong><small>Selected for usefulness</small></span></div><div class="float-note bottom"><span class="proof-icon">↗</span><span><strong>Promoted transparently</strong><small>Sponsored means sponsored</small></span></div></div></section>'+
    '<div class="container signal-row"><div><b>01</b> Useful over viral</div><div><b>02</b> New voices welcome</div><div><b>03</b> Clear sponsored labels</div><div class="signal-end">MADE FOR THE CURIOUS ✳</div></div>'+
    catalogSection("Featured discoveries","Paid campaigns appear first in this clearly labelled priority space.","featured")+
    catalogSection("Explore the catalogue","Approved products ranked by measured interest, quality and relevance.","organic")+
    '<section class="section container"><div class="section-head"><div><div class="eyebrow">BROWSE THE CATALOGUE</div><h2>Explore by category</h2><p>Choose a subject and find products that fit.</p></div><a class="text-link" href="/explore/">All discoveries ↗</a></div>'+
      '<div class="category-grid" data-category-grid>'+categories.slice(0,8).map(categoryCard).join("")+'</div></section>'+
    '<section class="section container"><div class="section-head"><div><div class="eyebrow">CURATED STARTING POINTS</div><h2>Explore a collection</h2><p>Useful themes that make the catalogue easier to navigate.</p></div><a class="text-link" href="/collections/">All collections ↗</a></div>'+
      '<div class="collection-grid">'+collections.slice(0,3).map((item,index)=>'<a class="editorial-card" href="/collection/'+esc(item.slug)+'/"><div class="editorial-art"><span>COLLECTION · 0'+(index+1)+'</span><strong>'+esc(item.title)+'</strong></div><div class="editorial-card-body"><h3>'+esc(item.title)+'</h3><p>'+esc(item.desc)+'</p></div></a>').join("")+'</div></section>'+
    '<section class="container promo-band"><div><div class="eyebrow">FOR MAKERS, FOUNDERS & TEAMS</div><h2>Built something worth discovering?</h2><p>Claim your listing, understand your performance and promote it with transparent campaign options.</p></div><a class="button button-primary" href="/studio/">Open Owner Studio ↗</a></section>'+
  '</main>';
}

function explore(){
  const params=new URLSearchParams(location.search),query=params.get("q")||"",category=params.get("category")||"",sort=params.get("sort")||"recommended";
  return pageIntro("THE DISCOVERY CATALOGUE","Explore useful discoveries","Search approved products, tools, apps and businesses. Featured campaigns are shown separately from organic results.")+
  '<main class="container"><form class="filter-panel explore-filter-panel" action="/explore/" method="get" role="search">'+
    '<label class="search-input-wrap"><span class="sr-only">Search the catalogue</span><input class="search-input" name="q" type="search" value="'+esc(query)+'" placeholder="Search by product, category or idea"></label>'+
    '<label class="filter-select-wrap"><span class="sr-only">Category</span><select name="category" data-category-select><option value="">All categories</option>'+categories.map(item=>'<option value="'+esc(item.slug)+'" '+(category===item.slug?'selected':'')+'>'+esc(item.name)+'</option>').join("")+'</select></label>'+
    '<label class="filter-select-wrap"><span class="sr-only">Sort results</span><select name="sort"><option value="recommended" '+(sort==="recommended"?'selected':'')+'>Recommended</option><option value="trending" '+(sort==="trending"?'selected':'')+'>Rising interest</option><option value="newest" '+(sort==="newest"?'selected':'')+'>Newest</option></select></label>'+
    '<button class="button button-primary">Apply filters</button><a class="button button-secondary" href="/explore/">Reset</a>'+
  '</form>'+
  '<section class="section catalog-section explore-featured"><div class="section-head"><div><div class="eyebrow">SPONSORED · MAXIMUM PAID PRIORITY</div><h2>Featured discoveries</h2><p>Premium campaigns lead the page. Every paid listing is clearly labelled.</p></div></div><div class="featured-track" data-catalog-featured aria-busy="true"></div></section>'+
  '<section class="section catalog-section explore-organic"><div class="section-head"><div><div class="eyebrow">ORGANIC DISCOVERY</div><h2 data-catalog-count>Loading approved discoveries…</h2><p>Normal listings follow the featured section and are ranked by real performance and quality.</p></div></div><div class="discovery-grid live-catalog-grid" data-catalog-organic aria-busy="true"></div></section></main>';
}

function categoryPage(slug){
  const category=categories.find(item=>item.slug===slug);
  if(!category)return notFound();
  return pageIntro("CATEGORY","Explore "+category.name,category.desc)+
    '<main class="container">'+
    '<section class="section catalog-section"><div class="section-head"><div><div class="eyebrow">SPONSORED IN THIS CATEGORY</div><h2>Featured in '+esc(category.name)+'</h2></div></div><div class="featured-track" data-catalog-featured data-category-filter="'+esc(slug)+'" aria-busy="true"></div></section>'+
    '<section class="section catalog-section"><div class="section-head"><div><div class="eyebrow">APPROVED LISTINGS</div><h2 data-catalog-count>'+esc(category.name)+'</h2><p>Organic results are ranked separately from paid placements.</p></div></div><div class="discovery-grid live-catalog-grid" data-catalog-organic data-category-filter="'+esc(slug)+'" aria-busy="true"></div></section>'+
    '<section class="section"><div class="section-head"><div><h2>More categories</h2></div><a class="text-link" href="/explore/">Open all filters ↗</a></div><div class="category-grid">'+categories.filter(item=>item.slug!==slug).slice(0,6).map(categoryCard).join("")+'</div></section></main>';
}

function listingPage(slug){
  return '<main class="container listing-loading" data-live-listing><div class="page-intro"><div class="eyebrow"><a href="/explore/">Discover</a> / Approved listing</div></div><section class="auth-wrap"><div class="eyebrow">LOADING APPROVED LISTING</div><h1>'+esc(slug.replaceAll("-"," "))+'</h1><p>Checking the live catalogue record…</p></section></main>';
}

function collectionsPage(){
  return pageIntro("CURATED STARTING POINTS","Collections","Explore useful themes built around approved catalogue categories.")+
    '<main class="container"><div class="collection-grid">'+collections.map((item,index)=>
      '<a class="editorial-card" href="/collection/'+esc(item.slug)+'/"><div class="editorial-art"><span>COLLECTION · 0'+(index+1)+'</span><strong>'+esc(item.title)+'</strong></div><div class="editorial-card-body"><h3>'+esc(item.title)+'</h3><p>'+esc(item.desc)+'</p><span class="text-link">Explore collection ↗</span></div></a>'
    ).join("")+'</div></main>';
}

function collectionPage(slug){
  const item=collections.find(entry=>entry.slug===slug);
  if(!item)return notFound();
  return pageIntro("CURATED COLLECTION",item.title,item.desc)+
    '<main class="container">'+
    '<section class="section catalog-section"><div class="section-head"><div><div class="eyebrow">SPONSORED IN THIS COLLECTION</div><h2>Featured discoveries</h2></div></div><div class="featured-track" data-catalog-featured data-category-filter="'+esc(item.category)+'" aria-busy="true"></div></section>'+
    '<section class="section catalog-section"><div class="section-head"><div><div class="eyebrow">APPROVED CATALOGUE</div><h2>Explore this topic</h2></div></div><div class="discovery-grid live-catalog-grid" data-catalog-organic data-category-filter="'+esc(item.category)+'" aria-busy="true"></div></section></main>';
}

function savedPage(){
  return pageIntro("YOUR LIBRARY","Saved discoveries","Keep useful finds close at hand. Saved items are stored on this device.")+
    '<main class="container"><div class="saved-library-grid discovery-grid live-catalog-grid" data-saved-list aria-busy="true"></div></main>';
}

function pricing(){
  const packages=[
    ["quick","QUICK HIGHLIGHT","US$1–4.99","3 days","Basic highlight","No articles"],
    ["blue","BLUE SPOTLIGHT","US$5–9.99","7 days","Luminous blue badge","2 original blog articles"],
    ["gold","GOLD SPOTLIGHT","US$10–19.99","14 days","Gold badge + priority collections","2 articles + Launch Kit"],
    ["diamond","DIAMOND SPOTLIGHT","US$20–50","30 days","Diamond badge + maximum paid priority","10 articles + full Launch Kit"]
  ];
  return pageIntro("PROMOTE WITH PURPOSE","Campaign packages","Choose a total budget up to US$50. Your selected package determines the campaign window and editorial rewards.")+
    '<main class="container"><div class="campaign-package-grid public-package-grid">'+packages.map(item=>
      '<article class="package-mini public-package '+esc(item[0])+'"><span class="package-tag">'+esc(item[1])+'</span><strong>'+esc(item[1].replaceAll("_"," "))+'</strong><b>'+esc(item[2])+'</b><small>'+esc(item[3])+' · '+esc(item[4])+'</small><p>'+esc(item[5])+'</p><a class="button button-secondary" href="/studio/campaigns/new/">Plan this campaign ↗</a></article>'
    ).join("")+'</div>'+
    '<div class="campaign-trust-note"><strong>Transparent promotion.</strong><p>Paid listings receive priority in a separate Sponsored area and are labelled. Payment never changes organic ranking and does not guarantee traffic, sales, external search ranking or publication dates. Editorial articles are original and subject to review.</p></div></main>';
}

function infoPage(path){
 const pages={
  "/about/":["ABOUT NEXAUREN DISCOVER","Discover something better","Nexauren Discover helps people find useful tools, products, independent businesses, services and ideas. The goal is useful, fair and trustworthy discovery.","Approved public listings are kept separate from paid placement. Sponsored campaigns are labelled and organic ranking is based on measured interest and quality."],
  "/help/":["HELP CENTER","How can we help?","Find guidance for discovering products, managing listings, planning campaigns and understanding performance reports.","Owner Studio provides listing management, campaign planning, competitor research and verified performance reports. Features that are not connected are clearly marked."],
  "/privacy/":["LEGAL","Privacy Policy","This staging page is a draft and is not a final legal policy. Before production, Nexauren must publish reviewed information about data collection, purposes, cookies, analytics, retention, third-party services and user rights.","Do not submit sensitive personal data through this staging preview. No public account or payment workflow is enabled here."],
  "/terms/":["LEGAL","Terms of Service","This staging page is a draft and is not a final contract. Before production, Nexauren must publish reviewed terms covering listings, campaigns, payments, refunds, editorial rewards, moderation, intellectual property and disputes.","Paid campaigns must not be sold until the commercial terms and refund rules are reviewed and published."]
 };
 const page=pages[path];if(!page)return notFound();
 return pageIntro(page[0],page[1],page[2])+'<main class="container"><article class="studio-card legal-copy" style="max-width:900px;margin-bottom:80px"><p>'+esc(page[3])+'</p></article></main>';
}

function checkoutPage(id){
 return pageIntro("SECURE CHECKOUT","Review your campaign payment","Campaign reference: "+id+". Checkout remains in staging until server-side PayPal order, capture and webhook verification are complete.")+
   '<main class="container"><section class="auth-wrap"><div class="eyebrow">PAYMENT SAFETY</div><h2>Nothing has been charged.</h2><p>This staging flow does not create real charges. A browser redirect is never proof of payment.</p><div class="auth-note">The Worker must verify the server-calculated amount, currency, order ID, capture and PayPal webhook before activating a campaign.</div><div class="detail-actions"><a class="button button-primary" href="/studio/campaigns/">Return to campaigns</a><a class="button button-secondary" href="/help/">Payment help</a></div></section></main>';
}

function paymentResult(cancelled){
 const title=cancelled?"Payment not completed":"Verifying Sandbox payment";
 const description=cancelled?"The PayPal checkout was cancelled. No campaign has been activated.":"Discover is checking the PayPal order and capture directly with PayPal Sandbox.";
 const status=cancelled?"No campaign will be activated from this return page.":"Waiting for server-side capture verification…";
 return pageIntro("PAYMENT STATUS",title,description)+'<main class="container"><section class="auth-wrap"><div class="eyebrow">PAYPAL SANDBOX</div><div class="auth-note" '+(cancelled?'':'data-paypal-capture-status role="status" aria-live="polite"')+'>'+esc(status)+'</div><div class="detail-actions"><a class="button button-primary" href="/studio/billing/">View billing & payments</a><a class="button button-secondary" href="/studio/campaigns/">Return to campaigns</a></div></section></main>';
}

function adminPage(){
 return pageIntro("PLATFORM ADMINISTRATION","Restricted administration","Moderation and platform controls are reserved for authorized Nexauren administrators.")+
 '<main class="container"><section class="auth-wrap"><div class="auth-note">This route is restricted. Administration must verify the role on the server for every page and API action.</div><a class="button button-primary" href="/login/">Sign in</a></section></main>';
}

function notFound(){
 return pageIntro("404","This discovery is off the map","The page may have moved, or the address may be incorrect.")+
   '<main class="container">'+emptyState("⌕","Nothing here yet","Return to Discover and find another starting point.",'<a class="button button-primary" href="/">Back to Discover</a>')+'</main>';
}

export function renderPublic(path){
 if(path==="/"||path==="")return home();
 if(path==="/explore/")return explore();
 if(path==="/collections/")return collectionsPage();
 if(path==="/saved/")return savedPage();
 if(path==="/pricing/")return pricing();
 if(path==="/admin/")return adminPage();
 if(path==="/payment/success/")return paymentResult(false);
 if(path==="/payment/cancelled/")return paymentResult(true);
 if(path.startsWith("/checkout/"))return checkoutPage(path.split("/")[2]||"unknown");
 if(path==="/about/"||path==="/help/"||path==="/privacy/"||path==="/terms/")return infoPage(path);
 if(path.startsWith("/category/"))return categoryPage(path.split("/")[2]);
 if(path.startsWith("/item/"))return listingPage(path.split("/")[2]);
 if(path.startsWith("/collection/"))return collectionPage(path.split("/")[2]);
 return notFound();
}
