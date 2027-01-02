import {renderPublic} from "./pages/public.js?v=20270102-catalog-layout-seals-1";
import {renderStudio} from "./pages/studio.js?v=20270102-owner-product-edit-1";
import {renderAccount} from "./pages/account.js?v=20270101-startup-repair-2";
import {renderAdmin,initAdmin} from "./pages/admin.js?v=20270102-admin-products-featured-1";
import {publicHeader,footer,toast} from "./components.js?v=20270101-startup-repair-2";
import {checkFirebaseAvailability,signInWithGoogle,signInWithEmail,registerWithEmail,sendPasswordReset,getDiscoverToken,signOutDiscover} from "./firebase-auth.js?v=20270101-startup-repair-2";
import {initDiscoverAnalytics,recordDiscoverEvent} from "./analytics.js?v=20270101-firebase-analytics-1";

const app=document.getElementById("app");
const path=(location.pathname.endsWith("/")?location.pathname:location.pathname+"/").replace(/\/{2,}/g,"/");
function postLoginDestination(){
 const next=new URLSearchParams(location.search).get("next")||"";
 if(next==="/admin/"||next.startsWith("/studio/"))return next;
 return "/studio/";
}

function safeHttpUrl(value) {
 if(!value)return null;
 try {
  const url=new URL(value,location.origin);
  return ["https:","http:"].includes(url.protocol)?url.href:null;
 } catch { return null; }
}
function textNode(tag,className,value) {
 const element=document.createElement(tag);
 if(className)element.className=className;
 element.textContent=String(value||"");
 return element;
}
// Keep provider diagnostics useful while filtering internal runtime details from owner-facing messages.
function ownerErrorMessage(error,fallback) {
 const message=String(error?.message||"").trim();
 if(!message)return fallback;
 if(/^(?:[a-z0-9_-]+\/){1,2}[a-z0-9_-]+$/i.test(message))return fallback;
 if(/^(?:firebase|session|identity|provider|internal|database|sql|worker|cloudflare)[/:_-]/i.test(message))return fallback;
 if(/\b(?:API key|Cloudflare Worker|secret binding|SQLITE_ERROR|stack trace)\b/i.test(message))return fallback;
 return message;
}
function paypalPendingMessage(reason) {
 const code=String(reason||"").toUpperCase();
 if(code==="PENDING_REVIEW")return "PayPal is still reviewing this capture. Discover checks automatically and will activate the campaign as soon as PayPal confirms the funds. Do not pay again.";
 if(code==="ECHECK")return "PayPal is waiting for the eCheck to clear. Do not pay again. Discover will activate the campaign only after PayPal confirms the capture.";
 if(code==="ANOTHER_CAMPAIGN_ORDER_IS_PENDING")return "Another PayPal order for this campaign is still unresolved. Do not start another payment.";
 return "PayPal is still processing this capture. The campaign will stay inactive until PayPal confirms settlement. Do not pay again.";
}
function renderCatalogCard(item,isSponsored=false) {
 const siteId=item.site_id||item.id||"";
 const campaignId=isSponsored?(item.campaign_id||item.id||""):"";
 const badge=String(item.badge||item.featured_badge||"").toLowerCase();
 const paidTierName={blue:"Blue Spotlight",gold:"Gold Spotlight",diamond:"Diamond Spotlight"}[badge]||"";
 const editorialNames={editor_pick:"Editor's Pick",quick:"Quick Highlight",blue:"Blue Spotlight",gold:"Gold Spotlight",diamond:"Diamond Spotlight"};
 const editorialFeatured=!isSponsored&&(item.editorial_featured===true||Number(item.is_featured)===1);
 const editorialSeal=editorialNames[badge]||"";
 const article=document.createElement("article");
 article.className="discovery-card live-discovery-card"+
  (isSponsored?" sponsored-discovery-card tier-"+(badge||"quick"):"")+
  (editorialFeatured?" editorial-featured-card"+(badge?" editorial-tier-"+badge:""):"");
 article.dataset.siteId=siteId;
 article.dataset.resultSiteId=siteId;
 if(campaignId)article.dataset.campaignId=campaignId;
 const detail="/item/"+encodeURIComponent(item.slug)+"/"+(campaignId?"?campaign="+encodeURIComponent(campaignId):"");
 const artwork=document.createElement("a");
 artwork.className="card-art live-card-art";
 artwork.href=detail;
 artwork.setAttribute("aria-label","Open "+(item.name||"discovery"));
 const imageUrl=safeHttpUrl(item.image);
 if(imageUrl){
  const image=document.createElement("img");
  image.src=imageUrl;image.alt="";image.loading="lazy";image.decoding="async";
  artwork.append(image);
 }
 const ribbonText=isSponsored?"SPONSORED":editorialFeatured?"EDITORIAL":item.confidence==="measured"?"MEASURED INTEREST":"APPROVED DISCOVERY";
 artwork.append(textNode("span","live-card-ribbon",ribbonText));
 const body=document.createElement("div");body.className="card-body";
 const meta=document.createElement("div");meta.className="card-meta";
 const categoryName=(item.category||"Discovery").replaceAll("-"," ");
 meta.append(textNode("span","card-type",categoryName));
 if(isSponsored){
  meta.append(textNode("span","live-tier-badge "+(badge||"quick"),paidTierName||"FEATURED"));
 }else if(editorialFeatured&&editorialSeal){
  meta.append(textNode("span","live-tier-badge editorial "+badge,editorialSeal.toUpperCase()));
 }
 const title=textNode("h3","");
 const titleLink=textNode("a","",item.name||"Untitled discovery");titleLink.href=detail;title.append(titleLink);
 const description=textNode("p","",item.description||"An approved public discovery.");
 const foot=document.createElement("div");foot.className="card-foot";
 foot.append(textNode("span","",isSponsored?"Priority paid placement":editorialFeatured?"Editorially featured":"Organic discovery"));
 const destination=safeHttpUrl(item.url);
 if(destination){
  const outbound=textNode("a","live-outbound-link","Visit website ↗");
  outbound.href=destination;outbound.target="_blank";outbound.rel="noopener noreferrer";
  outbound.dataset.outboundSiteId=siteId;
  if(campaignId)outbound.dataset.campaignId=campaignId;
  foot.append(outbound);
 }
 body.append(meta,title,description,foot);
 article.append(artwork,body);
 return article;
}
function renderRealListing(listing) {
 const main=document.createElement("main");main.className="container live-listing-page";
 const section=document.createElement("section");section.className="detail-hero";
 if(listing.promotion?.sponsored){
  const badge=String(listing.promotion.badge||"").toLowerCase();
  section.classList.add("promoted-detail","tier-"+badge);
 }
 const artwork=document.createElement("div");artwork.className="detail-art live-detail-art";
 const imageUrl=safeHttpUrl(listing.image);
 if(imageUrl){const image=document.createElement("img");image.src=imageUrl;image.alt="";image.loading="eager";artwork.append(image);}
 const content=document.createElement("div");content.className="detail-copy";
 content.append(textNode("div","kicker","APPROVED DISCOVERY · "+String(listing.category||"").replaceAll("-"," ").toUpperCase()));
 if(listing.promotion?.sponsored){
  const names={blue:"Blue Spotlight",gold:"Gold Spotlight",diamond:"Diamond Spotlight"};
  const badge=String(listing.promotion.badge||"").toLowerCase();
  const promo=textNode("div","detail-promotion-label tier-"+badge,"SPONSORED · "+(names[badge]||"Featured"));
  content.append(promo);
 }
 if(listing.is_featured&&!listing.promotion?.sponsored){
  const names={editor_pick:"Editor's Pick",quick:"Quick Highlight",blue:"Blue Spotlight",gold:"Gold Spotlight",diamond:"Diamond Spotlight"};
  const badge=String(listing.featured_badge||"").toLowerCase();
  content.append(textNode("div","detail-promotion-label editorial "+(badge||"editor_pick"),(names[badge]||"Editorially Featured").toUpperCase()));
 }
 content.append(textNode("h1","",listing.name));
 if(listing.tagline)content.append(textNode("p","detail-tagline",listing.tagline));
 content.append(textNode("p","",listing.description||""));
 const actions=document.createElement("div");actions.className="detail-actions";
 const share=document.createElement("button");share.type="button";share.className="button button-secondary";share.dataset.share="/item/"+listing.slug+"/";share.dataset.shareSiteId=listing.id;share.dataset.campaignId=listing.promotion?.campaign_id||"";share.textContent="Share ↗";
 share.addEventListener("click",async()=>{
  const shareTarget=new URL(share.dataset.share,location.origin);
  if(listing.promotion?.campaign_id){
   shareTarget.searchParams.set("campaign",listing.promotion.campaign_id);
   shareTarget.searchParams.set("src","share");
  }
  const shareUrl=shareTarget.href;
  const shareData={title:listing.name||"Nexauren Discover",text:listing.description||"Discover this product on Nexauren Discover.",url:shareUrl};
  try{
   if(navigator.share)await navigator.share(shareData);
   else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(shareUrl);toast("Discovery link copied.");}
   else toast("Sharing is not available in this browser.");
  }catch(error){if(error?.name!=="AbortError")toast("The share link could not be copied.");}
 });
 actions.append(share);
 const destination=safeHttpUrl(listing.url);
 if(destination){
  const visit=textNode("a","button button-primary","Visit official website ↗");
  visit.href=destination;visit.target="_blank";visit.rel="noopener noreferrer";visit.dataset.outboundSiteId=listing.id;
  actions.append(visit);
 }
 content.append(actions);
 section.append(artwork,content);main.append(section);
 const about=document.createElement("section");about.className="detail-section";
 about.append(textNode("h2","","About this discovery"),textNode("p","",listing.long_description||listing.description||""));
 main.append(about);
 if(Array.isArray(listing.features)&&listing.features.length){
  const features=document.createElement("section");features.className="detail-section";features.append(textNode("h2","","What it offers"));
  const list=document.createElement("ul");listing.features.forEach(value=>list.append(textNode("li","",value)));features.append(list);main.append(features);
 }
 if(Array.isArray(listing.tags)&&listing.tags.length){
  const tags=document.createElement("section");tags.className="detail-section";tags.append(textNode("h2","","Topics"));
  const list=document.createElement("div");list.className="tag-list";listing.tags.forEach(value=>list.append(textNode("span","tag",value)));tags.append(list);main.append(tags);
 }
 if(Array.isArray(listing.related)&&listing.related.length){
  const related=document.createElement("section");related.className="detail-section related-products-section";
  related.append(textNode("h2","","Similar products"));
  related.append(textNode("p","related-products-intro","More approved products from the same category."));
  const grid=document.createElement("div");grid.className="discovery-grid live-catalog-grid related-products-grid";
  listing.related.forEach(item=>grid.append(renderCatalogCard(item,false)));
  related.append(grid);main.append(related);
 }
 const back=document.createElement("a");back.className="text-link";back.href="/explore/";back.textContent="← Back to Discover";main.append(back);
 return main;
}
async function loadPublicCatalog() {
 const organicGrids=[...document.querySelectorAll("[data-catalog-organic]")];
 const featuredGrids=[...document.querySelectorAll("[data-catalog-featured]")];
 if(!organicGrids.length&&!featuredGrids.length)return;
 const filterGrid=organicGrids[0]||featuredGrids[0];
 const params=new URLSearchParams(location.search);
 const query=params.get("q")||"";
 const category=filterGrid.dataset.categoryFilter||params.get("category")||"";
 const sort=filterGrid.dataset.catalogSort||params.get("sort")||"recommended";
 const requestedPageSize=Number(filterGrid.dataset.catalogLimit||48);
 const pageSize=Number.isFinite(requestedPageSize)?Math.max(1,Math.min(48,Math.floor(requestedPageSize))):48;
 const makeUrl=offset=>{
  const url=new URL("/api/catalog",location.origin);
  if(query)url.searchParams.set("q",query);
  if(category)url.searchParams.set("category",category);
  url.searchParams.set("sort",sort);
  url.searchParams.set("limit",String(pageSize));
  url.searchParams.set("offset",String(offset));
  return url;
 };
 let offset=0,total=0,loadingMore=false,moreWrap=null,moreButton=null;
 const count=document.querySelector("[data-catalog-count]");
 const renderOrganic=(items,append=false)=>{
  organicGrids.forEach(target=>{
   if(!append)target.replaceChildren();
   items.forEach(item=>target.append(renderCatalogCard(item,false)));
   target.setAttribute("aria-busy","false");
  });
 };
 try{
  const response=await fetch(makeUrl(0),{headers:{accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message||payload?.error?.code||""),"Discover catalogue unavailable"));
  const organic=Array.isArray(payload.organic)?payload.organic:[];
  const featured=Array.isArray(payload.featured)?payload.featured:[];
  const editorialFeatured=Array.isArray(payload.editorial_featured)?payload.editorial_featured:[];
  total=Number(payload.total_organic??organic.length)||0;
  featuredGrids.forEach(target=>{
   target.replaceChildren();target.setAttribute("aria-busy","false");
   const placements=[
    ...featured.map(item=>({item,sponsored:true})),
    ...editorialFeatured.map(item=>({item,sponsored:false}))
   ];
   if(placements.length)placements.forEach(entry=>target.append(renderCatalogCard(entry.item,entry.sponsored)));
   else{
    const empty=textNode("div","featured-empty","");
    empty.append(textNode("strong","","Featured products will appear here"));
    empty.append(textNode("p","","Manually selected editorial highlights and verified paid campaigns will appear here."));
    target.append(empty);
   }
  });
  renderOrganic(organic);
  offset=organic.length;
  if(count)count.textContent=total+" approved products";
  if(!organic.length){
   organicGrids.forEach(target=>{
    const empty=textNode("div","catalog-empty","");
    empty.append(textNode("h3","","No approved products found"));
    empty.append(textNode("p","","Try another search or category. Newly approved products appear here automatically."));
    target.append(empty);
   });
  }
  if(organicGrids.length){
   const actionTarget=organicGrids[organicGrids.length-1];
   moreWrap=document.createElement("div");moreWrap.className="catalog-load-more-wrap";
   if(actionTarget.dataset.catalogLoadMore==="true"){
    moreButton=document.createElement("button");moreButton.type="button";moreButton.className="button button-secondary catalog-load-more";moreButton.textContent="Load more products";
    moreButton.hidden=offset>=total;moreWrap.append(moreButton);
    moreButton.addEventListener("click",async()=>{
     if(loadingMore||offset>=total)return;
     loadingMore=true;moreButton.disabled=true;moreButton.textContent="Loading products…";
     try{
      const nextResponse=await fetch(makeUrl(offset),{headers:{accept:"application/json"},cache:"no-store"});
      const nextPayload=await nextResponse.json().catch(()=>({}));
      if(!nextResponse.ok||!nextPayload.ok)throw new Error("More products could not be loaded.");
      const nextItems=Array.isArray(nextPayload.organic)?nextPayload.organic:[];
      renderOrganic(nextItems,true);
      offset+=nextItems.length;
      total=Number(nextPayload.total_organic??total)||total;
      if(count)count.textContent=total+" approved products";
      moreButton.hidden=offset>=total||nextItems.length===0;
      initDiscoverAnalytics(document);
     }catch{
      moreButton.textContent="Try loading more";
     }finally{
      loadingMore=false;moreButton.disabled=false;
      if(!moreButton.hidden&&moreButton.textContent!=="Try loading more")moreButton.textContent="Load more products";
     }
    });
    actionTarget.insertAdjacentElement("afterend",moreWrap);
   }
  }
  initDiscoverAnalytics(document);
 }catch(error){
  [...featuredGrids,...organicGrids].forEach(target=>{
   target.replaceChildren();
   const empty=textNode("div","catalog-empty","");
   empty.append(textNode("h3","","Discover is reconnecting"));
   empty.append(textNode("p","","The live catalogue could not be loaded. No preview products are being shown as real listings."));
   target.append(empty);target.setAttribute("aria-busy","false");
  });
  if(count)count.textContent="Catalogue temporarily unavailable";
 }
}

async function loadRecentProducts(){
 const targets=[...document.querySelectorAll("[data-catalog-recent]")];
 if(!targets.length)return;
 await Promise.all(targets.map(async target=>{
  const url=new URL("/api/catalog",location.origin);
  const params=new URLSearchParams(location.search);
  const query=params.get("q")||"";
  const category=target.dataset.categoryFilter||params.get("category")||"";
  if(query)url.searchParams.set("q",query);
  if(category)url.searchParams.set("category",category);
  const recentLimit=Number(target.dataset.catalogLimit||10);
  url.searchParams.set("sort","newest");url.searchParams.set("limit",String(Number.isFinite(recentLimit)?Math.max(1,Math.min(24,Math.floor(recentLimit))):10));url.searchParams.set("offset","0");
  try{
   const response=await fetch(url,{headers:{accept:"application/json"},cache:"no-store"});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.ok)throw new Error("Recent products unavailable");
   const items=Array.isArray(payload.organic)?payload.organic:[];
   target.replaceChildren();
   items.forEach(item=>target.append(renderCatalogCard(item,false)));
   if(!items.length){
    const empty=textNode("div","catalog-empty","");
    empty.append(textNode("p","","New approved products will appear here."));
    target.append(empty);
   }
   target.setAttribute("aria-busy","false");
  }catch{
   target.replaceChildren(textNode("p","catalog-empty","New products could not be loaded."));
   target.setAttribute("aria-busy","false");
  }
 }));
 initDiscoverAnalytics(document);
}

async function loadPublicCategories(){
 const response=await fetch("/api/categories",{headers:{accept:"application/json"},cache:"no-store"}).catch(()=>null);
 if(!response?.ok)return;
 const payload=await response.json().catch(()=>({}));
 const categories=Array.isArray(payload.categories)?payload.categories:[];
 if(!categories.length)return;
 const categoryBySlug=new Map(categories.map(item=>[item.slug,item]));
 document.querySelectorAll("[data-owner-category-select]").forEach(select=>{
  const current=select.value||"";
  select.replaceChildren();
  const choose=document.createElement("option");choose.value="";choose.textContent="Choose a category";select.append(choose);
  categories.forEach(item=>{
   const option=document.createElement("option");option.value=item.slug;option.textContent=item.name;select.append(option);
  });
  select.value=current;
 });
 document.querySelectorAll("[data-category-select]").forEach(select=>{
  const current=new URLSearchParams(location.search).get("category")||"";
  select.replaceChildren();
  const all=document.createElement("option");all.value="";all.textContent="All categories";select.append(all);
  categories.forEach(item=>{
   const option=document.createElement("option");option.value=item.slug;option.textContent=item.name;select.append(option);
  });
  select.value=current;
 });
 document.querySelectorAll("[data-category-grid]").forEach(grid=>{
  const source=grid.querySelectorAll("[data-category-slug]");
  source.forEach(node=>{
   const item=categoryBySlug.get(node.dataset.categorySlug);
   if(item){const title=node.querySelector("strong"),desc=node.querySelector("small");if(title)title.textContent=item.name;if(desc)desc.textContent=item.description||"";}
  });
 });
}

async function loadPublicListing() {
 const match=location.pathname.match(/^\/item\/([^/]+)\/?$/);
 if(!match)return;
 try{
  const response=await fetch("/api/listing?slug="+encodeURIComponent(decodeURIComponent(match[1])),{headers:{accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok||!payload.listing){
   const oldMain=app.querySelector("main");
   if(oldMain){
    const empty=textNode("main","container","");
    empty.append(textNode("h1","","This approved listing is unavailable"));
    empty.append(textNode("p","","The listing may have been removed or is not public."));
    const back=textNode("a","button button-primary","Back to Discover");back.href="/explore/";empty.append(back);
    oldMain.replaceWith(empty);
   }
   return;
  }
  const oldMain=app.querySelector("main");
  if(oldMain)oldMain.replaceWith(renderRealListing(payload.listing));
  const trackingParams=new URLSearchParams(location.search);
  const campaignId=trackingParams.get("campaign")||null;
  recordDiscoverEvent("listing_view",{site_id:payload.listing.id,campaign_id:campaignId,surface:"detail"});
  if(trackingParams.get("src")==="share"&&campaignId){
   recordDiscoverEvent("tracked_share_visit",{site_id:payload.listing.id,campaign_id:campaignId,source:"share",surface:"detail"});
  }
  initDiscoverAnalytics(app);
 }catch{
  const loading=app.querySelector("[data-live-listing]");
  if(loading)loading.append(textNode("p","", "The approved listing could not be loaded right now."));
 }
}

async function completePaypalReturn() {
 if(location.pathname!=="/payment/success/")return;
 const status=document.querySelector("[data-paypal-capture-status]");
 if(!status)return;
 const params=new URLSearchParams(location.search);
 const orderId=params.get("token");
 if(!orderId){
  status.textContent="No PayPal order reference was returned. No campaign has been activated.";
  return;
 }
 status.textContent="Verifying the PayPal capture with Discover…";
 try{
  const token=await getDiscoverToken();
  const response=await fetch("/api/payments/capture-order",{
   method:"POST",
   headers:{"content-type":"application/json",authorization:"Bearer "+token,accept:"application/json"},
   body:JSON.stringify({order_id:orderId})
  });
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"The payment could not be verified."));
  if(payload.payment?.status==="review"){

   status.textContent=paypalPendingMessage(payload.payment.capture_reason);
   status.classList.add("is-pending");
   return;
  }
  if(payload.payment?.status==="failed"){
   status.textContent="PayPal did not complete this capture. Do not retry payment until you check Billing & Payments.";
   status.classList.add("is-error");
   return;
  }
  if(payload.payment?.status!=="captured")throw new Error("The payment is not confirmed yet. Do not pay again.");
  status.textContent="Payment confirmed. Campaign "+payload.payment.campaign_id+" is now active in Discover.";
  status.classList.add("is-success");
 }catch(error){
  status.textContent=(ownerErrorMessage(error,"The capture is still awaiting verification."))+" No campaign is activated until the server confirms payment.";
  status.classList.add("is-error");
 }
}

async function loadOwnerAnalytics() {
 const panel=document.querySelector("[data-owner-analytics]");
 if(!panel)return;
 const message=panel.querySelector("[data-report-message]");
 const daysSelect=panel.querySelector("[data-report-days]");
 const load=async()=>{
  if(message)message.textContent="Loading verified Discover activity…";
  try{
   const token=await getDiscoverToken();
   const days=Number(daysSelect?.value||30);
   const response=await fetch("/api/owner/analytics?days="+days,{
    headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"The report could not be loaded."));
   const summary=payload.summary||{};
   const number=value=>Number(value||0).toLocaleString("en-US");
   panel.querySelectorAll("[data-metric]").forEach(node=>{
    const key=node.dataset.metric;
    if(key==="ctr"){
     const impressions=Number(summary.impressions||0),clicks=Number(summary.outbound_clicks||0);
     node.textContent=impressions>0?((clicks/impressions)*100).toFixed(2)+"%":"—";
    }else node.textContent=number(summary[key]);
   });
   const channelBreakdown=payload.channel_breakdown||{};
   panel.querySelectorAll("[data-channel-metric]").forEach(node=>{
    const channel=node.dataset.channel,key=node.dataset.channelMetric;
    node.textContent=number(channelBreakdown?.[channel]?.[key]||0);
   });
   const period=panel.querySelector("[data-report-period]");
   if(period)period.textContent="Last "+payload.period_days+" days";
   const refreshed=panel.querySelector("[data-report-last-refresh]");
   if(refreshed){
    const d=payload.generated_at?new Date(payload.generated_at):new Date();
    refreshed.textContent="Updated "+new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short"}).format(d);
   }
   const sourceWrap=panel.querySelector("[data-report-sources]");
   if(sourceWrap){
    sourceWrap.replaceChildren();
    const entries=[
     ["Discover analytics","connected"],
     ["Google Search Console",payload.integrations?.google_search_console||"not_connected"],
     ["Google Analytics",payload.integrations?.google_analytics||"not_connected"],
     ["Social platforms",payload.integrations?.social_platforms||"not_connected"],
     ["External conversions",payload.integrations?.external_conversions||"not_connected"]
    ];
    entries.forEach(([label,status])=>{
     const row=document.createElement("div");row.className="source-status-row";
     const name=textNode("span","",label);
     const state=textNode("strong","source-state "+(status==="connected"?"is-connected":"is-unavailable"),status==="connected"?"Connected":status==="not_connected"?"Not connected":status.replaceAll("_"," "));
     row.append(name,state);sourceWrap.append(row);
    });
   }
   const chart=panel.querySelector("[data-report-chart]");
   const labels=panel.querySelector("[data-report-chart-labels]");
   if(chart&&labels){
    chart.replaceChildren();labels.replaceChildren();
    const byDate=new Map();
    (payload.time_series||[]).forEach(row=>{
     const key=String(row.metric_date||"");
     if(!key)return;
     const val=byDate.get(key)||{views:0,impressions:0,clicks:0};
     val.views+=Number(row.views||0);val.impressions+=Number(row.impressions||0);val.clicks+=Number(row.outbound_clicks||0);
     byDate.set(key,val);
    });
    const series=[...byDate.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
    if(!series.length){
     chart.append(textNode("div","chart-placeholder","No measured events in this period yet."));
    }else{
     const max=Math.max(1,...series.map(([,v])=>v.views+v.clicks));
     series.forEach(([date,value])=>{
      const day=document.createElement("div");day.className="report-bar-group";
      const bar=document.createElement("div");bar.className="report-bar";
      const height=Math.max(3,Math.round(((value.views+value.clicks)/max)*100));
      bar.style.height=height+"%";
      bar.title=date+" · "+value.views+" views · "+value.clicks+" outbound clicks";
      day.append(bar);chart.append(day);
      const label=textNode("span","",date.slice(5));labels.append(label);
     });
    }
   }
   if(message){
    message.textContent=payload.data_state==="measured"
     ?"This report contains measured Discover activity for "+(payload.sites?.length||0)+" verified listing(s). External metrics are shown separately."
     :payload.data_state==="no_owned_listings"
      ?"No published listing is linked to this verified account yet. Claim or verify ownership before expecting owner metrics."
      :"No measured activity has been recorded for this period yet. The report will update as valid visitors interact with your published listings.";
   }
  }catch(error){
   if(message)message.textContent=(ownerErrorMessage(error,"Sign in with a verified Firebase account to view private reports."))+" Open Sign in to continue.";
  }
 };
 await load();
 if(daysSelect&&!daysSelect.dataset.bound){
  daysSelect.dataset.bound="true";
  daysSelect.addEventListener("change",()=>void load());
 }
}

async function loadOwnerCampaigns() {
 const panel=document.querySelector("[data-owner-campaigns]");
 if(!panel)return;
 const message=panel.querySelector("[data-campaign-list-message]");
 const list=panel.querySelector("[data-campaign-list]");
 const loading=panel.querySelector(".panel-loading");
 if(!list)return;
 try{
  const token=await getDiscoverToken();
  const response=await fetch("/api/owner/campaigns",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Campaign history could not be loaded."));
  list.replaceChildren();
  const campaigns=payload.campaigns||[];
  if(!campaigns.length){
   list.append(textNode("div","catalog-empty","No campaign drafts or active promotions yet."));
   if(message)message.textContent="Campaign history is based on saved D1 records. Create a draft to see its package, article rewards and status here.";
   return;
  }
  campaigns.forEach(campaign=>{
   const card=document.createElement("article");card.className="owner-campaign-card";
   const top=document.createElement("div");top.className="owner-campaign-top";
   const detail=document.createElement("div");
   detail.append(textNode("div","kicker",String(campaign.package_id||"").toUpperCase()+" SPOTLIGHT"));
   detail.append(textNode("h3","",campaign.campaign_name||campaign.website_name||"Campaign"));
   detail.append(textNode("p","",campaign.website_name||"Linked listing"));
   const status=textNode("span","campaign-status status-"+String(campaign.status||"draft"),String(campaign.status||"draft").replaceAll("_"," "));
   top.append(detail,status);
   const amount=(Number(campaign.budget_cents||0)/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
   const meta=document.createElement("div");meta.className="owner-campaign-meta";
   meta.append(textNode("span","",amount),textNode("span","",Number(campaign.duration_days||0)+" days"),textNode("span","",Number(campaign.articles_published||0)+" / "+Number(campaign.article_slots||0)+" articles published"));
   card.append(top,meta);
   if(campaign.starts_at||campaign.ends_at){
    card.append(textNode("p","owner-campaign-dates",(campaign.starts_at||"Start pending")+" → "+(campaign.ends_at||"End pending")));
   }
   if(campaign.status==="draft"||campaign.status==="pending_payment"){
    const pendingAtLoad=campaign.payment_status==="review";
    let isPaymentPending=pendingAtLoad;
    card.append(textNode("p","owner-campaign-note",pendingAtLoad
      ?paypalPendingMessage(campaign.provider_capture_reason)
      :"Draft saved. No payment has been captured."));
    const checkout=document.createElement("button");
    checkout.type="button";checkout.className="button button-primary campaign-checkout-button";
    checkout.textContent=pendingAtLoad?"Check PayPal status":"Continue to PayPal ↗";
    // Keep provider feedback beside the campaign action that initiated the status check.
    const feedback=textNode("p","owner-data-message campaign-reconcile-feedback","");
    feedback.id="campaign-payment-feedback-"+String(campaign.id).replace(/[^a-zA-Z0-9_-]/g,"");
    checkout.setAttribute("aria-describedby",feedback.id);
    feedback.setAttribute("role","status");
    feedback.setAttribute("aria-live","polite");
    feedback.hidden=true;
    const setCheckoutFeedback=(value,isError=false)=>{
     feedback.textContent=String(value||"");
     feedback.hidden=!value;
     feedback.classList.toggle("is-error",Boolean(isError));
    };
    checkout.addEventListener("click",async()=>{
     checkout.disabled=true;
     checkout.textContent=isPaymentPending?"Checking PayPal…":"Opening PayPal…";
     checkout.setAttribute("aria-busy","true");
     setCheckoutFeedback(isPaymentPending
      ?"Checking the existing PayPal capture. No new payment will be created."
      :"Preparing secure PayPal checkout. No payment is submitted by this check.");
     try{
      const sessionToken=await getDiscoverToken();
      if(isPaymentPending){
       const response=await fetch("/api/payments/reconcile",{
        method:"POST",
        headers:{"content-type":"application/json",authorization:"Bearer "+sessionToken,accept:"application/json"},
        body:JSON.stringify({campaign_id:campaign.id})
       });
       const result=await response.json().catch(()=>({}));
       if(!response.ok||!result.ok)throw new Error(ownerErrorMessage(new Error(result?.error?.message||result?.error?.code||""),"PayPal status could not be checked."));
       if(result.payment?.status==="captured"){
        setCheckoutFeedback("PayPal confirmed the capture. Your campaign is now active.");
        void loadOwnerCampaigns();void loadOwnerPayments();return;
       }
       if(result.payment?.status==="review"){
        isPaymentPending=true;
        setCheckoutFeedback(paypalPendingMessage(result.payment.capture_reason));
        return;
       }
       if(result.payment?.status==="failed"){
        setCheckoutFeedback("PayPal reported that this payment failed. The campaign remains inactive. Review the PayPal transaction before taking any further action.",true);
        return;
       }
       throw new Error("PayPal has not confirmed this payment. Check Billing & Payments before proceeding.");
      }
      const response=await fetch("/api/payments/create-order",{
       method:"POST",
       headers:{"content-type":"application/json",authorization:"Bearer "+sessionToken,accept:"application/json"},
       body:JSON.stringify({campaign_id:campaign.id})
      });
      const payment=await response.json().catch(()=>({}));
      if(!response.ok||!payment.ok)throw new Error(ownerErrorMessage(new Error(payment?.error?.message||payment?.error?.code||""),"PayPal checkout could not start."));
      if(payment.approval_url){location.assign(payment.approval_url);return;}
      if(payment.payment?.status==="captured"){
       setCheckoutFeedback("Payment already verified. Your campaign is active.");
       void loadOwnerCampaigns();void loadOwnerPayments();return;
      }
      if(payment.payment?.status==="review"){
       isPaymentPending=true;
       checkout.textContent="Check PayPal status";
       setCheckoutFeedback("An earlier PayPal capture is still pending. Do not pay again. Use Check PayPal status to reconcile it.");
       void loadOwnerPayments();return;
      }
      throw new Error("PayPal did not return an approval link.");
     }catch(error){
      setCheckoutFeedback(ownerErrorMessage(error,"PayPal checkout could not start."),true);
     }finally{
      checkout.disabled=false;
      checkout.textContent=isPaymentPending?"Check PayPal status":"Continue to PayPal ↗";
      checkout.removeAttribute("aria-busy");
     }
    });
    card.append(checkout,feedback);
   }
   if(campaign.tracked_url&&(campaign.package_id==="gold"||campaign.package_id==="diamond")){
    const share=document.createElement("div");share.className="campaign-share-actions";
    const link=document.createElement("a");link.href=campaign.tracked_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Open tracked campaign page ↗";
    const copy=document.createElement("button");copy.type="button";copy.className="button button-secondary";copy.textContent="Copy campaign link";
    copy.addEventListener("click",async()=>{
     try{await navigator.clipboard.writeText(campaign.tracked_url);copy.textContent="Copied";}catch{copy.textContent="Copy unavailable";}
    });
    share.append(link,copy);card.append(share);
   }
   list.append(card);
  });
  if(message)message.textContent=campaigns.length+" saved campaign record(s) returned from Discover.";
  if(loading)loading.remove();
 }catch(error){
  if(loading)loading.remove();
  if(message){
   message.replaceChildren();
   message.append(document.createTextNode(ownerErrorMessage(error,"Sign in with a verified account to view campaigns.")+" "));
   const retry=document.createElement("button");
   retry.type="button";
   retry.className="button button-secondary button-small";
   retry.textContent="Try again";
   retry.addEventListener("click",()=>void loadOwnerCampaigns());
   message.append(retry);
  }
 }
}

async function loadOwnerPayments() {
 const root=document.querySelector("[data-owner-payments]");
 if(!root)return;
 const message=root.querySelector("[data-payment-list-message]");
 const list=root.querySelector("[data-payment-list]");
 const renderMessage=(value,isError=false)=>{if(message){message.textContent=value;message.classList.toggle("is-error",isError);}};
 const load=async()=>{
  try{
   const token=await getDiscoverToken();
   const response=await fetch("/api/owner/payments",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message||payload?.error?.code||""),"Payment history could not be loaded."));
   if(list){
    list.replaceChildren();
    const payments=payload.payments||[];
    if(!payments.length)list.append(textNode("div","catalog-empty","No PayPal transactions yet."));
    payments.forEach(payment=>{
     const card=document.createElement("article");card.className="owner-payment-card";
     const title=textNode("strong","",payment.campaign_name||payment.website_name||"Campaign payment");
     const state=String(payment.status||"created");
     const displayStatus=state==="review"?"Pending with PayPal":state.replaceAll("_"," ");
     const status=textNode("span","payment-status status-"+state,displayStatus);
     const amount=textNode("b","",new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(payment.amount||0)));
     const meta=textNode("small","",String(payment.package_id||"").toUpperCase()+" · "+(payment.captured_at||payment.created_at||"Pending"));
     card.append(title,status,amount,meta);
     if(payment.provider_capture_id)card.append(textNode("small","payment-reference","PayPal capture reference: "+payment.provider_capture_id));
     if(state==="review"){
      card.append(textNode("p","payment-pending-note",paypalPendingMessage(payment.provider_capture_reason)));
      const reconcile=document.createElement("button");reconcile.type="button";reconcile.className="button button-secondary";reconcile.textContent="Check PayPal status";
      reconcile.addEventListener("click",async()=>{
       reconcile.disabled=true;reconcile.textContent="Checking PayPal…";
       try{
        const freshToken=await getDiscoverToken();
        const check=await fetch("/api/payments/reconcile",{
         method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+freshToken,accept:"application/json"},
         body:JSON.stringify({campaign_id:payment.campaign_id})
        });
        const result=await check.json().catch(()=>({}));
        if(!check.ok||!result.ok)throw new Error(ownerErrorMessage(new Error(result?.error?.message||result?.error?.code||""),"PayPal status could not be checked."));
        await load();
        if(result.payment?.status==="captured")renderMessage("PayPal confirmed the capture. The campaign is now active.");
        else if(result.payment?.status==="review")renderMessage(paypalPendingMessage(result.payment.capture_reason));
        else renderMessage("PayPal did not confirm the payment. Check the transaction before taking any further action.",true);
       }catch(error){renderMessage(ownerErrorMessage(error,"PayPal status could not be checked."),true);}
       finally{reconcile.disabled=false;reconcile.textContent="Check PayPal status";}
      });
      card.append(reconcile);
     }
     list.append(card);
    });
   }
   renderMessage("Only payments confirmed by PayPal appear in this history.");
  }catch(error){renderMessage(ownerErrorMessage(error,"Sign in to see payment history."),true);}
 };
 void load();
}


function ownerEditField(labelText,name,value,options={}) {
 const wrapper=document.createElement("div");
 wrapper.className="field";
 const id="owner-edit-"+name+"-"+String(options.suffix||"field").replace(/[^a-z0-9_-]/gi,"");
 const label=document.createElement("label");
 label.htmlFor=id;
 label.textContent=labelText;
 const input=options.multiline?document.createElement("textarea"):document.createElement("input");
 input.id=id;
 input.name=name;
 if(!options.multiline)input.type=options.type||"text";
 input.value=String(value??"");
 if(options.required)input.required=true;
 if(options.minLength)input.minLength=options.minLength;
 if(options.maxLength)input.maxLength=options.maxLength;
 if(options.placeholder)input.placeholder=options.placeholder;
 if(options.rows)input.rows=options.rows;
 wrapper.append(label,input);
 if(options.help){const help=document.createElement("small");help.textContent=options.help;wrapper.append(help);}
 return wrapper;
}

function buildOwnerListingEditForm(item,categories) {
 const form=document.createElement("form");
 form.className="listing-submit-form owner-listing-edit-form";
 form.dataset.ownerEditForm=item.id;
 const kicker=textNode("div","kicker","EDIT PUBLISHED PRODUCT");
 const heading=textNode("h3","","Update product information");
 const note=textNode("p","owner-edit-note","Saved changes appear on your published Discover listing. Only this verified owner account can edit it.");
 const grid=document.createElement("div");
 grid.className="form-grid";
 const suffix=String(item.id).replace(/[^a-z0-9_-]/gi,"");
 grid.append(
  ownerEditField("Product name","website_name",item.website_name,{required:true,minLength:2,maxLength:80,suffix}),
  ownerEditField("Official website URL","website_url",item.website_url,{required:true,placeholder:"https://example.com",suffix})
 );
 const categoryField=document.createElement("div");
 categoryField.className="field";
 const categoryLabel=document.createElement("label");
 const categoryId="owner-edit-category-"+suffix;
 categoryLabel.htmlFor=categoryId;
 categoryLabel.textContent="Category";
 const category=document.createElement("select");
 category.id=categoryId;
 category.name="category_slug";
 category.required=true;
 category.append(new Option("Choose a category",""));
 const categoryRows=Array.isArray(categories)?categories.slice():[];
 if(item.category_slug&&!categoryRows.some(row=>row.slug===item.category_slug)){
  categoryRows.unshift({slug:item.category_slug,name:String(item.category_slug).replaceAll("-"," ")});
 }
 categoryRows.forEach(row=>category.append(new Option(row.name||row.slug,row.slug)));
 category.value=item.category_slug||"";
 categoryField.append(categoryLabel,category);
 grid.append(categoryField,ownerEditField("Short tagline","tagline",item.tagline,{maxLength:100,suffix}));
 grid.append(
  ownerEditField("Short description","short_description",item.short_description||item.description,{
   required:true,minLength:40,maxLength:180,multiline:true,rows:3,suffix,
   help:"Use 40–180 characters to explain the product clearly."
  }),
  ownerEditField("Full description","long_description",item.long_description||item.description,{
   required:true,minLength:80,maxLength:4000,multiline:true,rows:6,suffix,
   help:"Describe what the product does, who it helps and its main value."
  })
 );
 grid.append(
  ownerEditField("Logo image URL","logo_url",item.favicon_url||"",{placeholder:"https://example.com/logo.png",suffix}),
  ownerEditField("Cover image URL","cover_url",item.image_url||"",{placeholder:"https://example.com/cover.png",suffix})
 );
 grid.append(
  ownerEditField("Pricing model","pricing_model",item.pricing_model||"unknown",{maxLength:40,placeholder:"free, freemium, paid, subscription…",suffix}),
  ownerEditField("Platforms","platforms",Array.isArray(item.platforms)?item.platforms.join(", "):"",{
   maxLength:300,multiline:true,rows:2,placeholder:"Web, Android, iOS",suffix
  })
 );
 grid.append(
  ownerEditField("Tags","tags",Array.isArray(item.tags)?item.tags.join(", "):"",{
   maxLength:320,multiline:true,rows:2,help:"Up to 8 tags, separated by commas.",suffix
  }),
  ownerEditField("Key features","features",Array.isArray(item.features)?item.features.join("\n"):"",{
   maxLength:1000,multiline:true,rows:4,help:"Up to 8 features, one per line.",suffix
  })
 );
 const status=textNode("p","owner-edit-status","");status.dataset.ownerEditStatus="";status.setAttribute("role","status");
 const actions=document.createElement("div");actions.className="owner-edit-actions";
 const save=textNode("button","button button-primary","Save changes");save.type="submit";
 const cancel=textNode("button","button button-secondary","Cancel");cancel.type="button";cancel.dataset.cancelOwnerEdit="";
 actions.append(save,cancel);
 form.append(kicker,heading,note,grid,status,actions);
 return form;
}

function bindOwnerListingEditHandlers(ownedList) {
 if(!ownedList||ownedList.dataset.ownerEditHandlersBound)return;
 ownedList.dataset.ownerEditHandlersBound="true";
 ownedList.addEventListener("click",event=>{
  const cancel=event.target.closest("[data-cancel-owner-edit]");
  if(cancel){
   const form=cancel.closest("[data-owner-edit-form]");
   const card=form?.closest(".owner-listing-card");
   const button=card?.querySelector("[data-edit-listing]");
   form?.remove();
   if(button)button.textContent="Edit product";
   return;
  }
  const button=event.target.closest("[data-edit-listing]");
  if(!button)return;
  const card=button.closest(".owner-listing-card");
  if(!card)return;
  const openForm=card.querySelector("[data-owner-edit-form]");
  if(openForm){
   openForm.remove();
   button.textContent="Edit product";
   return;
  }
  ownedList.querySelectorAll("[data-owner-edit-form]").forEach(form=>form.remove());
  ownedList.querySelectorAll("[data-edit-listing]").forEach(edit=>{edit.textContent="Edit product";});
  const item=(ownedList._ownerProducts||[]).find(product=>String(product.id)===String(button.dataset.editListing));
  if(!item)return;
  card.append(buildOwnerListingEditForm(item,ownedList._ownerCategories||[]));
  button.textContent="Close editor";
 });
 ownedList.addEventListener("submit",async event=>{
  const form=event.target.closest("[data-owner-edit-form]");
  if(!form)return;
  event.preventDefault();
  if(!form.reportValidity())return;
  const save=form.querySelector('button[type="submit"]');
  const status=form.querySelector("[data-owner-edit-status]");
  const value=name=>String(form.elements.namedItem(name)?.value||"").trim();
  const split=name=>value(name).split(/[,\n]/).map(item=>item.trim()).filter(Boolean);
  if(save){save.disabled=true;save.textContent="Saving…";}
  if(status){status.textContent="";status.style.color="";}
  try{
   const token=await getDiscoverToken();
   const response=await fetch("/api/owner/listings/"+encodeURIComponent(form.dataset.ownerEditForm),{
    method:"PATCH",
    headers:{"content-type":"application/json",authorization:"Bearer "+token,accept:"application/json"},
    body:JSON.stringify({
     website_name:value("website_name"),
     website_url:value("website_url"),
     category_slug:value("category_slug"),
     tagline:value("tagline"),
     short_description:value("short_description"),
     long_description:value("long_description"),
     logo_url:value("logo_url"),
     cover_url:value("cover_url"),
     pricing_model:value("pricing_model"),
     platforms:split("platforms"),
     tags:split("tags"),
     features:split("features")
    })
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.ok){
    throw new Error(ownerErrorMessage(new Error(payload?.error?.message||payload?.error?.code||""),"Your product could not be updated."));
   }
   await loadOwnerListingsPage();
  }catch(error){
   if(status){status.textContent=ownerErrorMessage(error,"Your product could not be updated. Check the information and try again.");status.style.color="#FFB4BD";}
   if(save){save.disabled=false;save.textContent="Save changes";}
  }
 });
}

async function loadOwnerListingsPage() {
 const root=document.querySelector("[data-owner-listings]");
 const claimRoot=document.querySelector("[data-claimable-listings]");
 const submissionsRoot=document.querySelector("[data-owner-submissions]");
 if(!root&&!claimRoot&&!submissionsRoot)return;
 const ownedList=root?.querySelector("[data-owned-list]");
 const ownedMessage=root?.querySelector("[data-owned-list-message]");
 const claimList=claimRoot?.querySelector("[data-claimable-list]");
 const claimMessage=claimRoot?.querySelector("[data-claim-list-message]");
 const submissionList=submissionsRoot?.querySelector("[data-owner-submission-list]");
 bindOwnerListingEditHandlers(ownedList);
 const setMessage=(node,value,isError=false)=>{
  if(!node)return;node.textContent=value;node.style.color=isError?"#FFB4BD":"";
 };
 try{
  const token=await getDiscoverToken();
  const response=await fetch("/api/owner/listings",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Your listing data could not be loaded."));
  const categoryResponse=await fetch("/api/categories",{headers:{accept:"application/json"},cache:"no-store"}).catch(()=>null);
  const categoryPayload=await categoryResponse?.json().catch(()=>({}));
  const categories=Array.isArray(categoryPayload?.categories)?categoryPayload.categories:[];
  const owned=Array.isArray(payload.listings)?payload.listings:[];
  if(ownedList){ownedList._ownerProducts=owned;ownedList._ownerCategories=categories;}
  const claimable=Array.isArray(payload.claimable_listings)?payload.claimable_listings:[];
  const submissions=Array.isArray(payload.submissions)?payload.submissions:[];
  if(ownedList){
   ownedList.replaceChildren();
   if(!owned.length){
    const empty=textNode("div","catalog-empty","");
    empty.append(textNode("h3","","No products connected yet"));
    empty.append(textNode("p","","Claim one of the eligible published products below, or prepare a new listing for review."));
    ownedList.append(empty);
   }else owned.forEach(item=>{
    const card=document.createElement("article");card.className="owner-listing-card";
    card.append(textNode("span","owner-listing-state","VERIFIED OWNER"));
    card.append(textNode("h3","",item.website_name));
    card.append(textNode("p","",item.website_url));
    const actions=document.createElement("div");actions.className="owner-listing-actions";
    const view=textNode("a","button button-secondary","View public page ↗");view.href="/item/"+encodeURIComponent(item.slug)+"/";
    const edit=textNode("button","button button-primary","Edit product");edit.type="button";edit.dataset.editListing=item.id;
    actions.append(view,edit);card.append(actions);ownedList.append(card);
   });
  }
  if(submissionList){
   submissionList.replaceChildren();
   if(!submissions.length){
    const empty=textNode("div","catalog-empty","");
    empty.append(textNode("h3","","No submissions waiting for review"));
    empty.append(textNode("p","","When you submit a product, its review status will appear here."));
    submissionList.append(empty);
   }else submissions.forEach(item=>{
    const card=document.createElement("article");card.className="owner-submission-card";
    const heading=document.createElement("div");heading.className="owner-submission-heading";
    heading.append(textNode("h3","",item.website_name||"Untitled listing"));
    const state=String(item.status||"pending");
    heading.append(textNode("span","owner-submission-status status-"+state,state==="rejected"?"Changes requested":"Under review"));
    card.append(heading);
    card.append(textNode("p","",item.website_url||""));
    if(state==="rejected"&&item.review_note)card.append(textNode("p","owner-submission-note",item.review_note));
    else card.append(textNode("p","owner-submission-note","Your submission is private. It will appear in Discover only after editorial approval."));
    submissionList.append(card);
   });
  }
  if(claimList){
   claimList.replaceChildren();
   if(!claimable.length){
    const empty=textNode("div","catalog-empty","");
    empty.append(textNode("h3","","No additional listings match this verified email"));
    empty.append(textNode("p","","Only listings whose approved submission contact email matches your Firebase-verified email can be self-claimed. Other ownership requests need manual review."));
    claimList.append(empty);
   }else claimable.forEach(item=>{
    const card=document.createElement("article");card.className="claimable-listing-card";
    const details=document.createElement("div");
    details.append(textNode("h3","",item.website_name));
    details.append(textNode("p","",item.website_url));
    const button=textNode("button","button button-primary","Claim listing");
    button.type="button";button.dataset.claimSiteId=item.id;
    card.append(details,button);claimList.append(card);
   });
  }
  if(ownedMessage)setMessage(ownedMessage,owned.length+" verified listing(s) linked to your account.");
  if(claimMessage)setMessage(claimMessage,claimable.length+" published listing(s) are eligible for email-match claiming.");
  if(claimList&&!claimList.dataset.claimHandlerBound){
   claimList.dataset.claimHandlerBound="true";
   claimList.addEventListener("click",async event=>{
    const button=event.target.closest("[data-claim-site-id]");
    if(!button)return;
    button.disabled=true;button.textContent="Verifying…";
    try{
     const currentToken=await getDiscoverToken();
     const claimResponse=await fetch("/api/owner/claims",{
      method:"POST",
      headers:{"content-type":"application/json",authorization:"Bearer "+currentToken,accept:"application/json"},
      body:JSON.stringify({site_id:button.dataset.claimSiteId})
     });
     const claimPayload=await claimResponse.json().catch(()=>({}));
     if(!claimResponse.ok||!claimPayload.ok)throw new Error(ownerErrorMessage(new Error(claimPayload?.error?.message || claimPayload?.error?.code || ""), "The listing could not be claimed."));
     setMessage(claimMessage,"Ownership verified. "+(claimPayload.listing?.name||"The listing")+" is now connected to Owner Studio.");
     await loadOwnerListingsPage();
    }catch(error){setMessage(claimMessage,ownerErrorMessage(error,"The listing could not be claimed."),true);button.disabled=false;button.textContent="Claim listing";}
   });
  }
 }catch(error){
  setMessage(ownedMessage,ownerErrorMessage(error,"Sign in with a verified Firebase account to manage listings."),true);
  setMessage(claimMessage,"Your verified owner session is required before claiming any product.",true);
  if(ownedList)ownedList.replaceChildren();
  if(claimList)claimList.replaceChildren();
  if(submissionList)submissionList.replaceChildren();
 }
}

async function loadOwnerCompetitors() {
 const form=document.querySelector("[data-competitor-form]");
 const panel=document.querySelector("[data-owner-competitors]");
 if(!form&&!panel)return;
 const formSelect=document.querySelector("#competitorOwnListing");
 const filterSelect=document.querySelector("[data-competitor-filter]");
 const list=document.querySelector("[data-competitor-list]");
 const message=document.querySelector("[data-competitor-list-message]");
 const formMessage=form?.querySelector("[data-competitor-message]");
 const setStatus=(node,value,isError=false)=>{
  if(!node)return;
  node.classList.add("show");
  node.textContent=value;
  node.style.color=isError?"#FFB4BD":"";
 };
 let token="";
 let ownedListings=[];
 try{
  token=await getDiscoverToken();
  const response=await fetch("/api/owner/listings",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Your verified listings could not be loaded."));
  ownedListings=Array.isArray(payload.listings)?payload.listings:[];
 }catch(error){
  if(formSelect){formSelect.replaceChildren(new Option("Sign in and verify ownership first",""));formSelect.disabled=true;}
  if(filterSelect)filterSelect.disabled=true;
  setStatus(formMessage,ownerErrorMessage(error,"Sign in with a verified owner account to manage competitors."),true);
  setStatus(message,"Your private competitor workspace requires a verified owner account and at least one claimed listing.",true);
  if(list)list.replaceChildren();
  return;
 }
 const fillSelect=(select,placeholder,includeAll=false)=>{
  if(!select)return;
  select.replaceChildren();
  if(includeAll)select.append(new Option("All listings",""));
  else select.append(new Option(placeholder,""));
  ownedListings.forEach(item=>select.append(new Option(item.website_name,item.id)));
  select.disabled=!ownedListings.length;
 };
 fillSelect(formSelect,"Choose one of your approved products");
 fillSelect(filterSelect,"All listings",true);
 if(!ownedListings.length){
  setStatus(formMessage,"No verified owner listing is linked to this account. Claim or verify a published listing before adding competitors.",true);
  setStatus(message,"No eligible owner listings yet. Competitor research becomes available after ownership is verified.");
  return;
 }
 if(message)message.textContent="Loading saved competitor research…";

 const loadList=async()=>{
  if(!list)return;
  if(message)message.textContent="Refreshing competitor records…";
  try{
   const params=new URLSearchParams();
   if(filterSelect?.value)params.set("site_id",filterSelect.value);
   const response=await fetch("/api/owner/competitors"+(params.size?"?"+params.toString():""),{
    headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Competitor research could not be loaded."));
   list.replaceChildren();
   const competitors=Array.isArray(payload.competitors)?payload.competitors:[];
   if(!competitors.length){
    const empty=textNode("div","catalog-empty","");
    empty.append(textNode("h3","","No competitors saved yet"));
    empty.append(textNode("p","","Add a competitor's public website and record what is visible about its positioning, pricing and offer."));
    list.append(empty);
   }else{
    competitors.forEach(item=>{
     const card=document.createElement("article");card.className="competitor-card";
     const top=document.createElement("div");top.className="competitor-card-top";
     const identity=document.createElement("div");
     identity.append(textNode("div","kicker","COMPARED WITH "+(item.own_listing_name||"YOUR LISTING")));
     identity.append(textNode("h3","",item.competitor_name));
     const link=textNode("a","competitor-domain",item.normalized_host||item.competitor_url);
     link.href=item.competitor_url;link.target="_blank";link.rel="noopener noreferrer";
     identity.append(link);
     const remove=textNode("button","competitor-delete","Remove");
     remove.type="button";remove.dataset.deleteCompetitor=item.id;
     top.append(identity,remove);card.append(top);
     const comparison=document.createElement("div");comparison.className="competitor-comparison";
     const ownPanel=document.createElement("section");ownPanel.className="competitor-side own-side";
     ownPanel.append(textNode("span","competitor-side-label","YOUR PRODUCT"));
     ownPanel.append(textNode("h4","",item.own_listing_name||"Your listing"));
     if(item.own_listing_url){
      const ownLink=textNode("a","competitor-domain",new URL(item.own_listing_url).hostname);
      ownLink.href=item.own_listing_url;ownLink.target="_blank";ownLink.rel="noopener noreferrer";ownPanel.append(ownLink);
     }
     ownPanel.append(textNode("span","competitor-data-label","Category"));
     ownPanel.append(textNode("p","",String(item.own_listing_category||"Not assigned").replaceAll("-"," ")));
     ownPanel.append(textNode("span","competitor-data-label","Public description"));
     ownPanel.append(textNode("p","",item.own_listing_summary||"No public summary available."));
     ownPanel.append(textNode("span","competitor-data-label","Pricing model"));
     ownPanel.append(textNode("p","",({free:"Free",freemium:"Freemium",paid:"Paid","open-source":"Open source",unknown:"Not specified"})[item.own_listing_pricing_model]||"Not specified"));
     const rivalPanel=document.createElement("section");rivalPanel.className="competitor-side rival-side";
     rivalPanel.append(textNode("span","competitor-side-label","PUBLIC COMPETITOR"));
     rivalPanel.append(textNode("h4","",item.competitor_name));
     const rivalLink=textNode("a","competitor-domain",item.normalized_host||item.competitor_url);
     rivalLink.href=item.competitor_url;rivalLink.target="_blank";rivalLink.rel="noopener noreferrer";rivalPanel.append(rivalLink);
     const rivalBlocks=[
      ["Pricing observation",item.pricing_notes],
      ["Visible strengths",item.strengths_notes],
      ["Positioning",item.positioning_notes],
      ["Opportunity for your product",item.opportunity_notes]
     ];
     rivalBlocks.forEach(([label,value])=>{
      rivalPanel.append(textNode("span","competitor-data-label",label));
      rivalPanel.append(textNode("p","",String(value||"Not recorded yet.")));
     });
     comparison.append(ownPanel,rivalPanel);
     card.append(comparison);
     const review=textNode("span","competitor-last-reviewed",item.last_reviewed_at?"Last reviewed "+item.last_reviewed_at:"Saved for research");
     card.append(review);list.append(card);
    });
   }
   if(message)message.textContent=competitors.length+" saved competitor record(s). Data is based on the public references and notes entered by your account.";
  }catch(error){if(message)message.textContent=ownerErrorMessage(error,"Competitor records could not be loaded.");}
 };
 filterSelect?.addEventListener("change",()=>void loadList());
 list?.addEventListener("click",async event=>{
  const button=event.target.closest("[data-delete-competitor]");
  if(!button)return;
  button.disabled=true;
  try{
   const response=await fetch("/api/owner/competitors/"+encodeURIComponent(button.dataset.deleteCompetitor),{
    method:"DELETE",headers:{authorization:"Bearer "+token,accept:"application/json"}
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Competitor could not be removed."));
   if(message)message.textContent="Competitor removed from your private comparison set.";
   await loadList();
  }catch(error){if(message)message.textContent=ownerErrorMessage(error,"Competitor could not be removed.");button.disabled=false;}
 });
 if(form){
  form.addEventListener("submit",async event=>{
   event.preventDefault();
   if(!form.reportValidity())return;
   const submit=form.querySelector('button[type="submit"]');
   if(submit)submit.disabled=true;
   try{
    const response=await fetch("/api/owner/competitors",{
     method:"POST",
     headers:{"content-type":"application/json",authorization:"Bearer "+token,accept:"application/json"},
     body:JSON.stringify({
      site_id:formSelect?.value||"",
      competitor_name:document.querySelector("#competitorName")?.value.trim()||"",
      competitor_url:document.querySelector("#competitorUrl")?.value.trim()||"",
      pricing_notes:document.querySelector("#competitorPricing")?.value.trim()||"",
      strengths_notes:document.querySelector("#competitorStrengths")?.value.trim()||"",
      opportunity_notes:document.querySelector("#competitorOpportunity")?.value.trim()||"",
      positioning_notes:document.querySelector("#competitorPositioning")?.value.trim()||""
     })
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Competitor could not be saved."));
    setStatus(formMessage,"Competitor saved to your private research workspace.");
    form.reset();
    await loadList();
   }catch(error){setStatus(formMessage,ownerErrorMessage(error,"Competitor could not be saved."),true);}
   finally{if(submit)submit.disabled=false;}
  });
 }
 await loadList();
}

async function loadStudioSession() {
 if(!path.startsWith("/studio/"))return;
 const state=document.querySelector("[data-studio-account-state]");
 const banner=document.querySelector("[data-studio-session-banner]");
 const signIn=document.querySelector("[data-studio-signin]");
 const signOut=document.querySelector("[data-studio-signout]");
 try{
  const token=await getDiscoverToken();
  const response=await fetch("/api/session",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Owner session could not be verified."));
  const label=payload.user?.display_name||payload.user?.email||"Verified account";
  if(state)state.textContent=label;
  if(banner)banner.textContent="Account connected";
  if(signIn)signIn.hidden=true;
  if(signOut)signOut.hidden=false;
  const overviewState=document.querySelector("[data-overview-session]");
  if(overviewState)overviewState.textContent="Your account is connected. Submit a listing or claim an eligible published product to begin managing your presence.";
 }catch{
  if(state)state.textContent="Sign-in required";
  if(banner)banner.textContent="Sign in to access your workspace";
  if(signIn)signIn.hidden=false;
  if(signOut)signOut.hidden=true;
  const overviewState=document.querySelector("[data-overview-session]");
  if(overviewState)overviewState.textContent="Sign in with your verified account to submit products and open your private workspace.";
 }
 if(signOut&&!signOut.dataset.bound){
  signOut.dataset.bound="true";
  signOut.addEventListener("click",async()=>{
   signOut.disabled=true;
   try{
    await signOutDiscover();
    location.href="/login/";
   }catch(error){
    toast(ownerErrorMessage(error,"Could not sign out."));
    signOut.disabled=false;
   }
  });
 }
}

function render(){
 let html;
 if(path==="/admin/") html=renderAdmin();
 else if(path.startsWith("/studio/")) html=renderStudio(path);
 else if(["/login/","/register/","/forgot-password/","/welcome/"].includes(path)) html='<div class="shell">'+publicHeader("")+renderAccount(path)+footer()+'</div>';
 else html='<div class="shell">'+publicHeader(path)+renderPublic(path)+footer()+'</div>';
 app.innerHTML=html;
 bindGlobal();
 if(path==="/admin/")void initAdmin();
}
function bindGlobal(){
 const menu=document.querySelector("[data-menu-toggle]");
 const menuLayer=document.querySelector("[data-mobile-menu]");
 const closeMenu=()=>{
  if(!menuLayer)return;
  menuLayer.hidden=true;
  document.body.classList.remove("mobile-menu-open");
  menu?.setAttribute("aria-expanded","false");
 };
 if(menu&&menuLayer){
  menu.addEventListener("click",()=>{
   const open=menuLayer.hidden;
   menuLayer.hidden=!open;
   document.body.classList.toggle("mobile-menu-open",open);
   menu.setAttribute("aria-expanded",String(open));
   if(open)menuLayer.querySelector(".mobile-menu-close")?.focus();
  });
  menuLayer.querySelectorAll("[data-menu-close]").forEach(button=>button.addEventListener("click",closeMenu));
  menuLayer.querySelectorAll("a").forEach(link=>link.addEventListener("click",closeMenu));
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!menuLayer.hidden)closeMenu();});
 }
 const studioMenu=document.querySelector("[data-studio-menu]");
 if(studioMenu){studioMenu.addEventListener("click",()=>document.querySelector("[data-studio-sidebar]")?.classList.toggle("open"));}
 document.querySelectorAll("[data-share]").forEach(btn=>btn.addEventListener("click",async()=>{
  const url=location.origin+(btn.dataset.share.includes("/")?btn.dataset.share:"/collection/"+btn.dataset.share+"/");
  try{if(navigator.share)await navigator.share({title:"Nexauren Discover",url});else if(navigator.clipboard){await navigator.clipboard.writeText(url);toast("Link copied.");}else toast("Copy this page URL from your browser.");}catch{}
 }));

 const authForms=[...document.querySelectorAll("[data-auth-form]")];
 const authStatus=document.querySelector("[data-auth-status]");
 const googleButtons=[...document.querySelectorAll("[data-google-signin]")];
 if(authForms.length||googleButtons.length){
  const setMessage=(form,message,isError=false)=>{
   const box=form.querySelector("[data-auth-message]");
   if(!box)return;
   box.classList.add("show");
   box.style.borderColor=isError?"rgba(240,113,128,.4)":"";
   box.style.color=isError?"#FFB4BD":"";
   box.textContent=message;
  };
  const explainAuthError=error=>{
   const code=String(error?.code||"");
   const messages={
    "auth/invalid-credential":"Email or password is incorrect.",
    "auth/invalid-login-credentials":"Email or password is incorrect.",
    "auth/account-exists-with-different-credential":"An account already exists for this email with a different sign-in method. Use your original method or link the accounts.",
    "auth/user-disabled":"This account is not currently enabled. Contact support for help.",
    "auth/user-not-found":"No account was found for this email.",
    "auth/wrong-password":"Email or password is incorrect.",
    "auth/email-already-in-use":"An account already exists for this email. Sign in instead.",
    "auth/weak-password":"Choose a stronger password with at least 8 characters.",
    "auth/invalid-email":"Enter a valid email address.",
    "auth/too-many-requests":"Too many attempts. Please try again later.",
    "auth/popup-blocked":"Your browser blocked the Google sign-in window. Try again and allow the sign-in prompt.",
    "auth/popup-closed-by-user":"Google sign-in was not completed. Choose your account and finish signing in.",
    "auth/unauthorized-domain":"Google sign-in is not authorized for this domain yet. Add discover.nexaurenstory.com to Firebase Authentication authorized domains and add https://discover.nexaurenstory.com/__/auth/handler to the Google OAuth redirect URIs.",
    "auth/redirect-uri-mismatch":"Google sign-in needs an authorization update before it can continue. No account changes were made.",
    "auth/operation-not-allowed":"This sign-in method is temporarily unavailable. Please use email sign-in.",
    "auth/network-request-failed":"Connection interrupted. Check your internet connection and try again.",
    "auth/initialization-timeout":"Secure sign-in is taking too long. Check your connection and try again.",
    "auth/config-unavailable":"Sign-in is temporarily unavailable. Please try again shortly.",
    "session/sign-in-required":"Sign in to continue.",
    "session/email-unverified":"Verify your email address before entering Owner Studio.",
    "verified_email_required":"Verify your email address before entering Owner Studio.",
    "account_not_active":"This account is not currently enabled. Contact support for help.",
    "account_sync_conflict":"This account needs assistance before it can access Owner Studio.",
    "identity_provider_unavailable":"Secure sign-in is temporarily unavailable. Please try again shortly.",
    "service_error":"We could not complete that request safely. Please try again."
   };
   return messages[code]||"We could not complete sign-in. Please try again or use email sign-in.";
  };
  checkFirebaseAvailability().then(result=>{
   if(result?.redirectCompleted||result?.authenticated){
    if(authStatus)authStatus.textContent="Account connected. Opening your workspace…";
    location.replace(postLoginDestination());
    return;
   }
   if(authStatus)authStatus.textContent="Sign-in options loaded. Choose the method linked to your account.";
  }).catch(error=>{
   if(authStatus)authStatus.textContent=explainAuthError(error);
  });
  authForms.forEach(form=>form.addEventListener("submit",async event=>{
   event.preventDefault();
   const mode=form.dataset.authMode;
   const submit=form.querySelector("button[type=submit]");
   const email=form.querySelector("#email")?.value.trim().toLowerCase()||"";
   const password=form.querySelector("#password")?.value||"";
   if(mode==="welcome"){setMessage(form,"Your interest profile will be available after secure account setup.");return;}
   if(submit)submit.disabled=true;
   try{
    if(mode==="register"){
     const name=form.querySelector("#fullName")?.value.trim()||"";
     const confirmation=form.querySelector("#confirmPassword")?.value||"";
     if(password!==confirmation)throw Object.assign(new Error("password_mismatch"),{code:"password_mismatch"});
     await registerWithEmail(name,email,password);
     setMessage(form,"Account created. Check your inbox and verify your email before signing in to Owner Studio.");
    }else if(mode==="reset"){
     await sendPasswordReset(email);
     setMessage(form,"A password reset link has been requested. Check your email if an account exists for this address.");
    }else{
     const result=await signInWithEmail(email,password);
     if(result.verification_required){
      setMessage(form,"Your email is not verified yet. A new verification email has been sent. Verify it, then sign in again.");
     }else{
      setMessage(form,"Sign-in verified. Opening Owner Studio…");
      location.assign(postLoginDestination());
     }
    }
   }catch(error){
    const message=error?.code==="password_mismatch"?"The passwords do not match.":explainAuthError(error);
    setMessage(form,message,true);
   }finally{if(submit)submit.disabled=false;}
  }));
  googleButtons.forEach(button=>button.addEventListener("click",async()=>{
   button.disabled=true;
   let redirecting=false;
   try{
    const result=await signInWithGoogle();
    if(result?.redirecting){
     redirecting=true;
     button.textContent="Returning from Google…";
     return;
    }
    button.textContent="Account connected — opening workspace…";
    location.assign(postLoginDestination());
   }catch(error){
    const form=document.querySelector("[data-auth-form]");
    if(form)setMessage(form,explainAuthError(error),true);
    else if(authStatus)authStatus.textContent=explainAuthError(error);
   }finally{
    if(!redirecting)button.disabled=false;
   }
  }));
 }
 const searchInput=document.querySelector(".hero-search input");
 if(searchInput){document.addEventListener("keydown",e=>{if(e.key==="/"&&document.activeElement.tagName!=="INPUT"&&document.activeElement.tagName!=="TEXTAREA"){e.preventDefault();searchInput.focus();}});}
 const listingForm=document.querySelector("[data-listing-form]");
 if(listingForm){
  listingForm.addEventListener("submit",async event=>{
   event.preventDefault();
   if(!listingForm.reportValidity())return;
   const submit=listingForm.querySelector('button[type="submit"]');
   const message=listingForm.querySelector("[data-listing-message]");
   const setListingMessage=(value,isError=false)=>{
    if(!message)return;
    message.classList.add("show");
    message.classList.toggle("is-error",isError);
    message.textContent=value;
   };
   const splitList=value=>String(value||"").split(/[,\n]/).map(item=>item.trim()).filter(Boolean);
   if(submit){submit.disabled=true;submit.textContent="Submitting…";}
   try{
    const token=await getDiscoverToken();
    const response=await fetch("/api/owner/listings",{
     method:"POST",
     headers:{"content-type":"application/json",authorization:"Bearer "+token,accept:"application/json"},
     body:JSON.stringify({
      website_name:document.querySelector("#listingName")?.value.trim()||"",
      product_type:document.querySelector("#listingType")?.value||"",
      category_slug:document.querySelector("#listingCategory")?.value||"",
      website_url:document.querySelector("#listingWebsite")?.value.trim()||"",
      short_description:document.querySelector("#listingShort")?.value.trim()||"",
      long_description:document.querySelector("#listingDescription")?.value.trim()||"",
      logo_url:document.querySelector("#listingLogoUrl")?.value.trim()||"",
      cover_url:document.querySelector("#listingCoverUrl")?.value.trim()||"",
      features:splitList(document.querySelector("#listingFeatures")?.value||""),
      tags:splitList(document.querySelector("#listingTags")?.value||""),
      consent:Boolean(document.querySelector("#listingConsent")?.checked)
     })
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Your listing could not be submitted. Please try again."));
    setListingMessage("Submitted for editorial review. Your listing is private until it is approved. No payment has been made.");
    listingForm.reset();
    const link=document.createElement("a");link.href="/studio/listings/";link.className="button button-secondary";link.textContent="View submission status";
    message?.append(document.createTextNode(" "),link);
   }catch(error){
    setListingMessage(ownerErrorMessage(error,"Your listing could not be submitted. Please try again."),true);
   }finally{
    if(submit){submit.disabled=false;submit.textContent="Submit for editorial review ↗";}
   }
  });
 }

 const budget=document.querySelector("#campaignBudget");
 const budgetInput=document.querySelector("#campaignBudgetInput");
 const budgetPresets=[...document.querySelectorAll("[data-budget-preset]")];
 const campaignTiers=[
  {id:"quick",name:"Quick Highlight",badge:"QUICK HIGHLIGHT",duration:3,articles:0,kit:"Not included",description:"A focused introductory highlight for a few days.",benefits:["Basic highlighted product card","Sponsored label on paid placements","Basic verified performance report"]},
  {id:"blue",name:"Blue Spotlight",badge:"BLUE GLOW",duration:7,articles:2,kit:"Not included",description:"A luminous blue identity plus two original blog articles.",benefits:["Blue luminous border and premium badge","Priority in paid Featured placements","2 original editorial blog articles","Expanded verified performance report"]},
  {id:"gold",name:"Gold Spotlight",badge:"GOLD PRESTIGE",duration:14,articles:2,kit:"Included",description:"A richer premium placement with the Blue editorial rewards and a Launch Kit.",benefits:["Gold premium badge and luminous border","Priority over Blue in paid Featured inventory","2 original editorial blog articles","Discover Launch Kit with tracked link and QR code","Advanced performance report"]},
  {id:"diamond",name:"Diamond Spotlight",badge:"DIAMOND ELITE",duration:30,articles:10,kit:"Full kit",description:"The highest paid package, with a diamond identity and a full editorial reward.",benefits:["Diamond crystal-blue badge and luminous border","Highest priority in eligible paid Featured inventory","10 original editorial blog articles","Full Launch Kit, tracked link, QR code and social card","Complete verified performance report"]}
 ];
 function activeTier(amount){return amount<5?campaignTiers[0]:amount<10?campaignTiers[1]:amount<20?campaignTiers[2]:campaignTiers[3];}
 function updateBudget(){
  if(!budget)return;
  const amount=Number(budget.value),tier=activeTier(amount);
  const value=document.querySelector("[data-budget-value]");
  const average=document.querySelector("[data-budget-average]");
  const duration=document.querySelector("[data-duration-summary]");
  const tierSummary=document.querySelector("[data-tier-summary]");
  const articlesSummary=document.querySelector("[data-articles-summary]");
  const kitSummary=document.querySelector("[data-kit-summary]");
  if(budgetInput&&Number(budgetInput.value)!==amount)budgetInput.value=amount.toFixed(2);
  if(value)value.textContent="US$"+amount.toFixed(2);
  if(average)average.textContent="US$"+(amount/tier.duration).toFixed(2);
  if(duration)duration.textContent=tier.duration+" days";
  if(tierSummary)tierSummary.textContent=tier.name;
  if(articlesSummary)articlesSummary.textContent=tier.articles===0?"None":String(tier.articles);
  if(kitSummary)kitSummary.textContent=tier.kit;
  const preview=document.querySelector("[data-tier-preview]");
  if(preview){
   preview.className="tier-preview tier-"+tier.id;
   preview.dataset.tier=tier.id;
   const name=preview.querySelector("[data-tier-name]");
   const badge=preview.querySelector("[data-tier-badge]");
   const description=preview.querySelector("[data-tier-description]");
   const days=preview.querySelector("[data-tier-duration]");
   const articles=preview.querySelector("[data-tier-articles]");
   const kit=preview.querySelector("[data-tier-kit]");
   const benefits=preview.querySelector("[data-tier-benefits]");
   if(name)name.textContent=tier.name;
   if(badge){badge.textContent=tier.badge;badge.className="tier-badge "+tier.id;}
   if(description)description.textContent=tier.description;
   if(days)days.textContent=tier.duration+" days";
   if(articles)articles.textContent=tier.articles===0?"No articles":tier.articles+" articles";
   if(kit)kit.textContent=tier.kit;
   if(benefits)benefits.innerHTML=tier.benefits.map(item=>"<li>"+item+"</li>").join("");
  }
  document.querySelectorAll("[data-package-card]").forEach(card=>{
   const selected=card.dataset.packageCard===tier.id;
   card.classList.toggle("selected",selected);
   if(selected)card.setAttribute("aria-current","true");else card.removeAttribute("aria-current");
  });
  budgetPresets.forEach(button=>{
   const selected=Number(button.dataset.budgetPreset)===amount;
   button.classList.toggle("selected",selected);
   button.setAttribute("aria-pressed",String(selected));
  });
 }
 function setCampaignBudget(raw){
  if(!budget)return;
  const amount=Number(raw);
  if(!Number.isFinite(amount))return;
  const bounded=Math.max(1,Math.min(50,amount));
  budget.value=String(Math.round(bounded*2)/2);
  updateBudget();
 }
 if(budget){
  budget.addEventListener("input",updateBudget);
  updateBudget();
 }
 if(budgetInput){
  budgetInput.addEventListener("change",()=>{
   if(budgetInput.value===""){budgetInput.value=budget?.value||"5";return;}
   setCampaignBudget(budgetInput.value);
  });
  budgetInput.addEventListener("keydown",event=>{
   if(event.key==="Enter"){event.preventDefault();setCampaignBudget(budgetInput.value);budgetInput.blur();}
  });
 }
 budgetPresets.forEach(button=>button.addEventListener("click",()=>setCampaignBudget(button.dataset.budgetPreset)));
 const campaignForm=document.querySelector("[data-campaign-form]");
 async function loadOwnedListings(){
  const select=document.querySelector("#campaignListing");
  if(!select)return;
  try{
   const token=await getDiscoverToken();
   const response=await fetch("/api/owner/listings",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Could not verify your listings."));
   select.innerHTML="";
   if(!payload.listings?.length){
    const option=document.createElement("option");option.value="";option.textContent="No verified owner listings available";select.append(option);select.disabled=true;return;
   }
   const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Choose a published product";select.append(placeholder);
   payload.listings.forEach(item=>{const option=document.createElement("option");option.value=item.id;option.textContent=item.website_name;select.append(option);});
  }catch(error){
   select.innerHTML='<option value="">Sign in and verify listing ownership first</option>';
   select.disabled=true;
  }
 }
 if(campaignForm){
  void loadOwnedListings();
  campaignForm.addEventListener("submit",async event=>{
   event.preventDefault();
   if(!campaignForm.reportValidity())return;
   const message=campaignForm.querySelector("[data-campaign-message]");
   const submit=campaignForm.querySelector('button[type="submit"]');
   const amount=Number(budget?.value||0);
   const tier=activeTier(amount);
   const siteId=document.querySelector("#campaignListing")?.value||"";
   if(!siteId){message.classList.add("show");message.textContent="No verified product is connected to this account yet. Sign in and claim or verify ownership of a published listing first.";return;}
   if(submit)submit.disabled=true;
   try{
    const token=await getDiscoverToken();
    const response=await fetch("/api/campaigns",{
     method:"POST",
     headers:{"content-type":"application/json",authorization:"Bearer "+token,accept:"application/json"},
     body:JSON.stringify({
      site_id:siteId,
      campaign_name:document.querySelector("#campaignName")?.value.trim()||"",
      budget:amount,
      objective:document.querySelector("#campaignObjective")?.value||"discovery",
      region:document.querySelector("#campaignRegion")?.value||"global",
      placement:"featured"
     })
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Campaign draft could not be saved."));
    message.classList.add("show");
    message.textContent=tier.name+" draft saved. Preparing PayPal checkout…";
    const paymentResponse=await fetch("/api/payments/create-order",{
     method:"POST",
     headers:{"content-type":"application/json",authorization:"Bearer "+token,accept:"application/json"},
     body:JSON.stringify({campaign_id:payload.campaign.id})
    });
    const payment=await paymentResponse.json().catch(()=>({}));
    if(!paymentResponse.ok||!payment.ok){
     const checkoutError=ownerErrorMessage(new Error(payment?.error?.message || payment?.error?.code || ""), "Secure checkout is temporarily unavailable. No payment has been taken.");
     message.textContent="Your campaign is saved. "+checkoutError+" You can return to your saved campaign and try again later.";
     const link=document.createElement("a");link.href="/studio/campaigns/";link.className="button button-secondary";link.textContent="Open saved campaigns";
     message.append(" ",link);
     await loadOwnedListings();
     return;
    }
    if(payment.approval_url){location.assign(payment.approval_url);return;}
    if(payment.payment?.status==="captured"){
     message.textContent="Payment was already verified and the campaign is active.";
     campaignForm.reset();
     if(budget){budget.value="5";updateBudget();}
     return;
    }
    throw new Error("PayPal did not return an approval link.");
   }catch(error){
    message.classList.add("show");
    message.textContent="We could not save this campaign. Check your account and connection, then try again.";
   }finally{if(submit)submit.disabled=false;}
  });
 }
}
const legacyRedirects={
 "/search/":"/explore/",
 "/saved/":"/explore/",
 "/categories/":"/explore/?view=categories",
 "/trending/":"/explore/?sort=trending",
 "/studio/payments/":"/studio/billing/",
 "/studio/settings/":"/studio/"
};
if(legacyRedirects[path]){
 const query=new URLSearchParams(location.search).toString();
 const separator=legacyRedirects[path].includes("?")?"&":"?";
 location.replace(legacyRedirects[path]+(query?separator+query:""));
}else{
 render();
 if(path!=="/admin/"){
  void loadStudioSession();
  initDiscoverAnalytics(document);
  void loadPublicCategories();
  void loadPublicCatalog();
  void loadRecentProducts();
  void loadPublicListing();
  void completePaypalReturn();
  void loadOwnerListingsPage();
  void loadOwnerAnalytics();
  void loadOwnerCampaigns();
  void loadOwnerCompetitors();
  void loadOwnerPayments();
 }
}