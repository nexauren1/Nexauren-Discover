import {categories,collections} from "../data.js";
import {esc} from "../utils.js";
import {pageIntro,categoryCard,emptyState,icon} from "../components.js";

function catalogSection(title,description,kind="organic"){
  return '<section class="section container catalog-section">'+
    '<div class="section-head"><div><div class="eyebrow">'+(kind==="featured"?"PRIORITY DISCOVERIES":"THE DISCOVER CATALOGUE")+'</div>'+
    '<h2>'+esc(title)+'</h2><p>'+esc(description)+'</p></div></div>'+
    '<div class="'+(kind==="featured"?"featured-track":"discovery-grid live-catalog-grid")+'" data-catalog-'+kind+' aria-busy="true"></div>'+
    '</section>';
}

function home(){
  const categoryChips='<a class="home-category-chip active" href="/explore/">All Tools</a>'+
    categories.slice(0,7).map(category=>'<a class="home-category-chip" href="/category/'+esc(category.slug)+'/">'+esc(category.name)+'</a>').join("");
  const selectedSort=new URLSearchParams(location.search).get("sort")||"trending";
  const sortLinks=[
    ["trending","Trending"],
    ["newest","Newest"],
    ["recommended","Recommended"]
  ].map(([value,label])=>'<a class="directory-sort-link '+(selectedSort===value?'active':'')+'" href="/?sort='+value+'" data-home-sort="'+value+'">'+label+'</a>').join("");
  return '<main class="discover-home container">'+
    '<section class="home-discovery-tools" aria-label="Search and browse products">'+
      '<form class="home-searchbar" action="/explore/" method="get" role="search">'+
        '<span class="home-search-icon">'+icon("search")+'</span>'+
        '<input name="q" type="search" placeholder="Search tools, projects, products…" aria-label="Search tools, projects and products">'+
        '<button class="home-search-submit" type="submit">Search '+icon("arrow")+'</button>'+
      '</form>'+
      '<nav class="home-category-rail" aria-label="Browse categories">'+categoryChips+'</nav>'+
    '</section>'+
    '<section class="home-featured-section" aria-labelledby="featured-today-title">'+
      '<div class="home-section-heading"><div><span class="home-section-kicker">SPONSORED · CLEARLY LABELLED</span><h1 id="featured-today-title">Featured Today</h1></div><span class="home-section-note">Paid highlights · Maximum priority</span></div>'+
      '<div class="featured-showcase" data-catalog-featured aria-busy="true"></div>'+
    '</section>'+
    '<section class="home-directory-section" aria-labelledby="explore-directory-title">'+
      '<div class="home-section-heading directory-heading"><div><span class="home-section-kicker">THE DISCOVER DIRECTORY</span><h2 id="explore-directory-title">Explore Directory</h2><span class="home-directory-count" data-catalog-count></span><p>Useful tools, independent products and projects worth knowing.</p></div>'+
      '<nav class="directory-sort" aria-label="Sort directory">'+sortLinks+'</nav></div>'+
      '<div class="discovery-grid live-catalog-grid home-directory-grid" data-catalog-organic aria-busy="true"></div>'+
      '<div class="home-directory-more"><a class="button button-secondary" href="/explore/">Explore all discoveries '+icon("arrow")+'</a></div>'+
    '</section>'+
    '<section class="home-browse-section" id="categories"><div class="home-section-heading"><div><span class="home-section-kicker">BROWSE THE DIRECTORY</span><h2>Explore Categories</h2></div><a class="home-quiet-link" href="/explore/">All categories '+icon("arrow")+'</a></div>'+
      '<div class="category-grid" data-category-grid>'+categories.slice(0,8).map(categoryCard).join("")+'</div></section>'+
    '<section class="home-collections-section"><div class="home-section-heading"><div><span class="home-section-kicker">CURATED STARTING POINTS</span><h2>Collections</h2></div><a class="home-quiet-link" href="/collections/">All collections '+icon("arrow")+'</a></div>'+
      '<div class="collection-grid">'+collections.slice(0,3).map((item,index)=>'<a class="editorial-card" href="/collection/'+esc(item.slug)+'/"><div class="editorial-art"><span>COLLECTION · 0'+(index+1)+'</span><strong>'+esc(item.title)+'</strong></div><div class="editorial-card-body"><h3>'+esc(item.title)+'</h3><p>'+esc(item.desc)+'</p><span class="button button-secondary button-small editorial-cta">Explore collection ↗</span></div></a>').join("")+'</div></section>'+
    '<section class="container promo-band"><div><div class="eyebrow">FOR MAKERS, FOUNDERS & TEAMS</div><h2>Built something worth discovering?</h2><p>Submit your project, manage your listing and promote it with transparent campaign options.</p></div><a class="button button-primary" href="/studio/listings/new/">Submit a project '+icon("arrow")+'</a></section>'+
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
  "/about/":{
   eyebrow:"ABOUT NEXAUREN DISCOVER",title:"A clearer way to find what matters",
   intro:"Nexauren Discover is an independent directory for useful products, tools, apps, services and ideas worth exploring.",
   sections:[
    ["Useful over noisy","Discover is designed to help people find practical products and thoughtful projects without having to filter through endless noise."],
    ["Open to independent makers","Small teams, solo creators and established businesses can submit a product for editorial review."],
    ["Clear about promotion","Sponsored placements are separated from organic listings and labelled. A campaign does not buy organic ranking or guaranteed results."]
   ],
   note:"Discover is being refined in a staging environment. Public listings, review status and measured activity are shown only when supported by live records."
  },
  "/help/":{
   eyebrow:"HELP CENTER",title:"Find your way around Discover",
   intro:"Use this guide to understand the main areas of the directory and the tools available to product owners.",
   sections:[
    ["Find a product","Open Explore to search by name, topic or category. Use the filters to narrow results, then open a listing to see its details."],
    ["Save a discovery","Select the heart on a listing to keep it in your saved library on this device. Saved items are not synced between devices."],
    ["Submit or manage a product","Open Owner Studio to submit a product for review, check its status or manage an approved listing linked to your account."],
    ["Plan a campaign","Campaigns are optional. Review the total budget, duration and included editorial deliverables before continuing to the Sandbox checkout."]
   ],
   note:"Owner Studio features require a verified account. Reports show measured Discover activity only. External Google, social or sales metrics are not invented or estimated."
  },
  "/privacy/":{
   eyebrow:"LEGAL · REVIEW REQUIRED",title:"Privacy Policy",
   intro:"This staging version is a draft, not a final privacy policy. It must be reviewed and completed before the production service relies on it.",
   sections:[
    ["Information to document","The final policy must identify the account, listing, contact, analytics and payment information that the service collects."],
    ["How information is used","The final policy must explain the purposes for each data type, including account access, listing review, security, support and campaign processing."],
    ["Services and retention","The final policy must name relevant providers, explain any data transfers and describe how long information is retained."],
    ["Your choices and rights","The final policy must explain applicable access, correction, deletion, objection and contact procedures."]
   ],
   note:"Do not submit sensitive personal information in this staging preview. This draft must not be presented as legal advice or as a completed policy."
  },
  "/terms/":{
   eyebrow:"LEGAL · REVIEW REQUIRED",title:"Terms of Service",
   intro:"This staging version is a draft, not a final contract. The terms must be reviewed and approved before production use.",
   sections:[
    ["Listings and ownership","The final terms must define who may submit a product, what content is allowed and how ownership or authorization is confirmed."],
    ["Editorial review","The final terms must explain moderation, approval, rejection, edits, removals and the limits of publication commitments."],
    ["Campaigns and payment","The final terms must define package deliverables, Sandbox versus live payment, cancellation, refunds, taxes and any service limits."],
    ["Content and disputes","The final terms must cover intellectual property, third-party links, acceptable use, liability and dispute handling."]
   ],
   note:"No payment or campaign should be treated as live while this staging environment is being reviewed. Legal and commercial terms require human review before launch."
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
 return pageIntro("SECURE CHECKOUT","Review your campaign payment","Campaign reference: "+id+". Checkout remains in staging until server-side PayPal order, capture and webhook verification are complete.")+
   '<main class="container"><section class="auth-wrap"><div class="eyebrow">PAYMENT SAFETY</div><h2>Nothing has been charged.</h2><p>This staging flow does not create real charges. A browser redirect is never proof of payment.</p><div class="auth-note">The Worker must verify the server-calculated amount, currency, order ID, capture and PayPal webhook before activating a campaign.</div><div class="detail-actions"><a class="button button-primary" href="/studio/campaigns/">Return to campaigns</a><a class="button button-secondary" href="/help/">Payment help</a></div></section></main>';
}

function paymentResult(cancelled){
 const title=cancelled?"Payment not completed":"Verifying Sandbox payment";
 const description=cancelled?"The PayPal checkout was cancelled. No campaign has been activated.":"Discover is checking the PayPal order and capture directly with PayPal.";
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
