import {categories,collections} from "../data.js?v=20270101-startup-repair-2";
import {esc} from "../utils.js?v=20270101-startup-repair-2";
import {pageIntro,categoryCard,emptyState} from "../components.js?v=20270101-startup-repair-2";

function catalogSection(title,description,kind="organic",options={}){
  const limit=Number(options.limit)||0;
  const categoryAttribute=options.categoryFilter?' data-category-filter="'+esc(options.categoryFilter)+'"':'';
  const limitAttribute=limit>0?' data-catalog-limit="'+limit+'"':'';
  const viewAllAttribute=options.viewAllHref?' data-catalog-view-all="'+esc(options.viewAllHref)+'"':'';
  const viewAll=options.viewAllHref?'<a class="text-link catalog-section-action" href="'+esc(options.viewAllHref)+'">'+esc(options.linkText||"Load products ↗")+'</a>':'';
  return '<section class="section container catalog-section">'+
    '<div class="section-head"><div><div class="eyebrow">'+(kind==="featured"?"PRIORITY DISCOVERIES":"THE DISCOVER CATALOGUE")+'</div>'+
    '<h2>'+esc(title)+'</h2><p>'+esc(description)+'</p></div>'+viewAll+'</div>'+
    '<div class="'+(kind==="featured"?"featured-track":"discovery-grid live-catalog-grid")+'" data-catalog-'+kind+limitAttribute+categoryAttribute+viewAllAttribute+' aria-busy="true"></div>'+
    '</section>';
}

function recentProductsSection(limit=10,categoryFilter="",viewAllHref="/recent/"){
  const categoryAttribute=categoryFilter?' data-category-filter="'+esc(categoryFilter)+'"':'';
  return '<section class="section container catalog-section recent-products-section">'+
    '<div class="section-head"><div><div class="eyebrow">JUST ARRIVED</div><h2>New products</h2>'+
    '<p>Recently approved products from across the catalogue.</p></div>'+
    '<a class="text-link catalog-section-action" href="'+esc(viewAllHref)+'">View all recent products ↗</a></div>'+
    '<div class="discovery-grid live-catalog-grid" data-catalog-recent data-catalog-limit="'+limit+'"'+categoryAttribute+' aria-busy="true"></div>'+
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
    catalogSection("Featured discoveries","Paid campaigns lead this section. Editorial selections follow and are always labelled separately.","featured")+
    catalogSection("Explore the catalogue","A short selection of approved products, ranked by relevance and real performance.","organic",{limit:6,viewAllHref:"/products/",linkText:"Load products ↗"})+
    '<section class="section container"><div class="section-head"><div><div class="eyebrow">BROWSE THE CATALOGUE</div><h2>Explore by category</h2><p>Choose a subject and find products that fit.</p></div><a class="text-link" href="/explore/">All discoveries ↗</a></div>'+
      '<div class="category-grid" data-category-grid>'+categories.slice(0,8).map(categoryCard).join("")+'</div></section>'+
    '<section class="section container"><div class="section-head"><div><div class="eyebrow">CURATED STARTING POINTS</div><h2>Explore a collection</h2><p>Useful themes that make the catalogue easier to navigate.</p></div><a class="text-link" href="/collections/">All collections ↗</a></div>'+
      '<div class="collection-grid">'+collections.slice(0,3).map((item,index)=>'<a class="editorial-card" href="/collection/'+esc(item.slug)+'/"><div class="editorial-art"><span>COLLECTION · 0'+(index+1)+'</span><strong>'+esc(item.title)+'</strong></div><div class="editorial-card-body"><h3>'+esc(item.title)+'</h3><p>'+esc(item.desc)+'</p></div></a>').join("")+'</div></section>'+
    '<section class="container promo-band"><div><div class="eyebrow">FOR MAKERS, FOUNDERS & TEAMS</div><h2>Built something worth discovering?</h2><p>Claim your listing, understand your performance and promote it with transparent campaign options.</p></div><a class="button button-primary" href="/studio/">Open Owner Studio ↗</a></section>'+
    recentProductsSection(10)+
  '</main>';
}

function explore(){
  const params=new URLSearchParams(location.search),query=params.get("q")||"",category=params.get("category")||"",sort=params.get("sort")||"recommended";
  return pageIntro("THE DISCOVERY CATALOGUE","Explore useful discoveries","Search approved products, tools, apps and businesses. Featured campaigns are shown separately from organic results.")+
  '<main class="container"><form class="filter-panel explore-filter-panel" action="/explore/" method="get" role="search">'+
    '<label class="search-input-wrap"><span class="sr-only">Search the catalogue</span><input class="search-input" name="q" type="search" value="'+esc(query)+'" placeholder="Search by product, category or idea"></label>'+
    '<label class="filter-select-wrap"><span class="sr-only">Category</span><select name="category" data-category-select><option value="">All categories</option>'+categories.map(item=>'<option value="'+esc(item.slug)+'" '+(category===item.slug?'selected':'')+'>'+esc(item.name)+'</option>').join("")+'</select></label>'+
    '<label class="filter-select-wrap"><span class="sr-only">Sort results</span><select name="sort"><option value="recommended" '+(sort==="recommended"?'selected':'')+'>Recommended</option><option value="popular" '+(sort==="popular"?'selected':'')+'>Most visited</option><option value="trending" '+(sort==="trending"?'selected':'')+'>Rising interest</option><option value="newest" '+(sort==="newest"?'selected':'')+'>Newest</option></select></label>'+
    '<button class="button button-primary">Apply filters</button><a class="button button-secondary" href="/explore/">Reset</a>'+
  '</form>'+
  '<section class="section catalog-section explore-featured"><div class="section-head"><div><div class="eyebrow">PAID + EDITORIAL PICKS</div><h2>Featured discoveries</h2><p>Paid campaigns appear first. Editorial highlights are clearly distinguished from sponsored placements.</p></div></div><div class="featured-track" data-catalog-featured aria-busy="true"></div></section>'+
  '<section class="section catalog-section explore-organic"><div class="section-head"><div><div class="eyebrow">ORGANIC DISCOVERY</div><h2 data-catalog-count>Loading approved discoveries…</h2><p>Browse a concise selection of normal listings. Open the full catalogue to see every approved product.</p></div><a class="text-link catalog-section-action" href="/products/">Load products ↗</a></div><div class="discovery-grid live-catalog-grid" data-catalog-organic data-catalog-limit="6" data-catalog-view-all="/products/" aria-busy="true"></div></section>'+
  recentProductsSection(10)+
  '</main>';
}

function categoryPage(slug){
  const category=categories.find(item=>item.slug===slug);
  if(!category)return notFound();
  const productsHref="/products/?category="+encodeURIComponent(slug);
  const recentHref="/recent/?category="+encodeURIComponent(slug);
  return pageIntro("CATEGORY","Explore "+category.name,category.desc)+
    '<main class="container">'+
    '<section class="section catalog-section"><div class="section-head"><div><div class="eyebrow">FEATURED IN THIS CATEGORY</div><h2>Featured in '+esc(category.name)+'</h2></div></div><div class="featured-track" data-catalog-featured data-category-filter="'+esc(slug)+'" aria-busy="true"></div></section>'+
    catalogSection("Approved listings","Organic results are ranked separately from paid placements.","organic",{limit:6,categoryFilter:slug,viewAllHref:productsHref,linkText:"Load products ↗"})+
    recentProductsSection(10,slug,recentHref)+
    '<section class="section"><div class="section-head"><div><h2>More categories</h2></div><a class="text-link" href="/explore/">Open all filters ↗</a></div><div class="category-grid">'+categories.filter(item=>item.slug!==slug).slice(0,6).map(categoryCard).join("")+'</div></section></main>';
}


function productsPage(){
  const params=new URLSearchParams(location.search);
  const query=params.get("q")||"",category=params.get("category")||"",sort=params.get("sort")||"recommended";
  return pageIntro("THE COMPLETE CATALOGUE","All approved products","Browse the complete Nexauren Discover catalogue. Search, filter and load more listings without mixing sponsored placements into organic results.")+
    '<main class="container">'+
    '<form class="filter-panel explore-filter-panel" action="/products/" method="get" role="search">'+
      '<label class="search-input-wrap"><span class="sr-only">Search all products</span><input class="search-input" name="q" type="search" value="'+esc(query)+'" placeholder="Search all approved products"></label>'+
      '<label class="filter-select-wrap"><span class="sr-only">Category</span><select name="category"><option value="">All categories</option>'+categories.map(item=>'<option value="'+esc(item.slug)+'" '+(category===item.slug?'selected':'')+'>'+esc(item.name)+'</option>').join("")+'</select></label>'+
      '<label class="filter-select-wrap"><span class="sr-only">Sort results</span><select name="sort"><option value="recommended" '+(sort==="recommended"?'selected':'')+'>Recommended</option><option value="popular" '+(sort==="popular"?'selected':'')+'>Most visited</option><option value="trending" '+(sort==="trending"?'selected':'')+'>Rising interest</option><option value="newest" '+(sort==="newest"?'selected':'')+'>Newest</option></select></label>'+
      '<button class="button button-primary">Apply filters</button><a class="button button-secondary" href="/products/">Reset</a>'+
    '</form>'+
    '<section class="section catalog-section full-catalogue-section"><div class="section-head"><div><div class="eyebrow">ORGANIC DISCOVERY</div><h2 data-catalog-count>Loading approved products…</h2><p>Every result is an approved listing. Sponsored campaigns remain in their separate Featured area.</p></div></div>'+
    '<div class="discovery-grid live-catalog-grid" data-catalog-organic data-catalog-limit="24" data-catalog-load-more="true" aria-busy="true"></div></section></main>';
}

function recentProductsPage(){
  return pageIntro("JUST ARRIVED","Recently added products","See the newest approved products first, with the full list available below.")+
    '<main class="container"><section class="section catalog-section full-catalogue-section"><div class="section-head"><div><div class="eyebrow">NEWEST FIRST</div><h2 data-catalog-count>Loading recent products…</h2><p>Only approved public products are shown here.</p></div><a class="text-link" href="/products/">Browse all products ↗</a></div>'+
    '<div class="discovery-grid live-catalog-grid" data-catalog-organic data-catalog-limit="24" data-catalog-sort="newest" data-catalog-load-more="true" aria-busy="true"></div></section></main>';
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
    '<section class="section catalog-section"><div class="section-head"><div><div class="eyebrow">FEATURED IN THIS COLLECTION</div><h2>Featured discoveries</h2></div></div><div class="featured-track" data-catalog-featured data-category-filter="'+esc(item.category)+'" aria-busy="true"></div></section>'+
    '<section class="section catalog-section"><div class="section-head"><div><div class="eyebrow">APPROVED CATALOGUE</div><h2>Explore this topic</h2></div></div><div class="discovery-grid live-catalog-grid" data-catalog-organic data-category-filter="'+esc(item.category)+'" aria-busy="true"></div></section></main>';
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
  "/about/":{
   eyebrow:"ABOUT NEXAUREN DISCOVER",title:"A clearer way to find what matters",
   intro:"Nexauren Discover is an independent catalogue for useful products, tools, apps, services and ideas worth exploring.",
   sections:[
    ["Useful over noisy","Discover helps people find practical products and thoughtful projects through a searchable catalogue and curated collections."],
    ["Open to independent makers","Creators, small teams and established businesses can submit products for editorial review through Owner Studio."],
    ["Clear about promotion","Paid campaigns appear in a separate sponsored area and are labelled. Campaigns do not buy organic ranking or guarantee traffic, sales or external search placement."]
   ],
   note:"Discover separates sponsored visibility from organic discovery. Performance figures are shown only when the platform has recorded the relevant activity."
  },
  "/help/":{
   eyebrow:"HELP CENTER",title:"Find your way around Discover",
   intro:"A practical guide to finding products and managing listings or campaigns.",
   sections:[
    ["Find a product","Open Explore to search by name, topic or category. Use the filters to narrow the results, then open a listing to review its details."],
    ["Submit or manage a product","Open Owner Studio to submit a product for editorial review, check its status or manage an approved listing linked to your verified account."],
    ["Plan and pay for a campaign","Review the package, total budget, promotion period and editorial rewards before continuing. PayPal processes checkout, and a campaign activates only after Discover verifies the payment."]
   ],
   note:"Owner Studio requires a verified account. Reports show measured Discover activity and do not claim access to private third-party analytics."
  },
  "/privacy/":{
   eyebrow:"PRIVACY",title:"Privacy Policy",
   intro:"This policy explains the information Nexauren Discover handles when people browse the catalogue, create an account, submit a listing or purchase a campaign.",
   sections:[
    ["Information you provide","When you create an account or use Owner Studio, Discover may process your account identifier, verified email address, owner details, listing information, website links, descriptions and messages you submit."],
    ["Platform activity and analytics","Discover records relevant catalogue activity, such as listing impressions, views and official website clicks, to operate the service and prepare owner reports."],
    ["Payments","PayPal processes campaign payments. Discover stores campaign and transaction references, the amount and currency, payment status and verification records needed to reconcile a payment and activate or pause a campaign. Payment credentials are handled by PayPal."],
    ["Service providers and retention","Discover uses service providers for hosting, database operations, account authentication, email delivery and payment processing. Information is retained for as long as it is needed to provide the service, maintain security, resolve disputes and meet applicable obligations."],
    ["Your choices and contact","You may contact Nexauren to request access to, correction of or deletion of personal information, subject to applicable legal and security requirements. Send privacy requests to nexaurenstore@gmail.com."]
   ],
   note:"Do not send passwords, payment-card details or other sensitive account credentials through listing forms or support messages."
  },
  "/terms/":{
   eyebrow:"TERMS OF SERVICE",title:"Terms of Service",
   intro:"These terms apply when you browse Nexauren Discover, create an account, submit a listing or use a paid campaign.",
   sections:[
    ["Accounts and access","Some Owner Studio features require a verified account. You are responsible for keeping access to your account secure and for activity carried out through it."],
    ["Listings and editorial review","Submit only accurate information about a product you own or are authorized to represent. Submissions are reviewed before publication. Discover may request changes, decline a submission or remove a listing that is inaccurate, unlawful, infringing or otherwise unsuitable."],
    ["Third-party websites","Listings may link to websites operated by other people or businesses. Those websites have their own terms, privacy practices and content. A listing does not mean that Discover guarantees or endorses every third-party claim."],
    ["Campaigns and payments","Campaign budgets are one-time amounts shown before checkout. Sponsored placements are labelled and kept separate from organic ranking. Editorial rewards are subject to the package selected and editorial review. PayPal processes payment, and Discover activates a campaign only after its server verifies the completed payment."],
    ["Acceptable use and contact","Do not use Discover to publish misleading, unlawful, infringing or harmful material, or to interfere with the service. For support, listing or billing questions, contact nexaurenstore@gmail.com."]
   ],
   note:"A browser redirect or pending payment is not proof of payment. Do not submit a second payment while an earlier PayPal transaction is still being reconciled."
  }
 };
 const page=pages[path];if(!page)return notFound();
 const sections=page.sections.map((item,index)=>
  '<section class="info-section"><span class="info-index">0'+(index+1)+'</span><div><h2>'+esc(item[0])+'</h2><p>'+esc(item[1])+'</p></div></section>'
 ).join("");
 const note=page.note?'<aside class="info-note"><span class="info-note-icon">i</span><p>'+esc(page.note)+'</p></aside>':"";
 return '<div class="info-page-intro container"><div class="eyebrow">'+esc(page.eyebrow)+'</div><h1>'+esc(page.title)+'</h1><p>'+esc(page.intro)+'</p></div>'+
  '<main class="container info-page-content"><div class="info-section-grid">'+sections+'</div>'+note+
  '<div class="info-page-back"><a class="button button-secondary" href="/">← Back to Discover</a><a class="text-link" href="/help/">Visit Help Center ↗</a></div></main>';
}
function checkoutPage(id){
 return pageIntro("CAMPAIGN PAYMENT","Review your campaign payment","Campaign reference: "+id+". PayPal processes the payment securely. Discover activates the campaign only after the server verifies the completed capture.")+
   '<main class="container"><section class="auth-wrap"><div class="eyebrow">PAYMENT SECURITY</div><h2>Payment confirmation matters.</h2><p>Returning to Discover does not by itself confirm payment. Your campaign remains inactive while PayPal is processing the transaction.</p><div class="auth-note">Discover checks the campaign amount, currency, PayPal order and capture before enabling a paid placement.</div><div class="detail-actions"><a class="button button-primary" href="/studio/campaigns/">Return to campaigns</a><a class="button button-secondary" href="/help/">Payment help</a></div></section></main>';
}

function paymentResult(cancelled){
 const title=cancelled?"Payment not completed":"Confirming payment";
 const description=cancelled?"The PayPal checkout was cancelled. No campaign has been activated.":"Discover is checking the PayPal order and capture directly with PayPal.";
 const status=cancelled?"No campaign will be activated from this return page.":"Waiting for secure payment confirmation…";
 return pageIntro("PAYMENT STATUS",title,description)+'<main class="container"><section class="auth-wrap"><div class="eyebrow">PAYMENT VERIFICATION</div><div class="auth-note" '+(cancelled?'':'data-paypal-capture-status role="status" aria-live="polite"')+'>'+esc(status)+'</div><div class="detail-actions"><a class="button button-primary" href="/studio/billing/">View billing & payments</a><a class="button button-secondary" href="/studio/campaigns/">Return to campaigns</a></div></section></main>';
}

function notFound(){
 return pageIntro("404","This discovery is off the map","The page may have moved, or the address may be incorrect.")+
   '<main class="container">'+emptyState("⌕","Nothing here yet","Return to Discover and find another starting point.",'<a class="button button-primary" href="/">Back to Discover</a>')+'</main>';
}

export function renderPublic(path){
 if(path==="/"||path==="")return home();
 if(path==="/explore/")return explore();
 if(path==="/products/")return productsPage();
 if(path==="/recent/")return recentProductsPage();
 if(path==="/collections/")return collectionsPage();
 if(path==="/pricing/")return pricing();
 if(path==="/payment/success/")return paymentResult(false);
 if(path==="/payment/cancelled/")return paymentResult(true);
 if(path.startsWith("/checkout/"))return checkoutPage(path.split("/")[2]||"unknown");
 if(path==="/about/"||path==="/help/"||path==="/privacy/"||path==="/terms/")return infoPage(path);
 if(path.startsWith("/category/"))return categoryPage(path.split("/")[2]);
 if(path.startsWith("/item/"))return listingPage(path.split("/")[2]);
 if(path.startsWith("/collection/"))return collectionPage(path.split("/")[2]);
 return notFound();
}
