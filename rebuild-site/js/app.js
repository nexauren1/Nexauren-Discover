import {renderPublic} from "./pages/public.js";
import {renderStudio} from "./pages/studio.js";
import {renderAccount} from "./pages/account.js";
import {publicHeader,footer,toast,icon} from "./components.js";
// Product photos stay clear; sponsored labels and tier seals render below the artwork.
import {savedIds,saveIds} from "./utils.js";
import {checkFirebaseAvailability,signInWithGoogle,signInWithEmail,registerWithEmail,sendPasswordReset,getDiscoverToken,signOutDiscover} from "./firebase-auth.js";
import {initDiscoverAnalytics,recordDiscoverEvent} from "./analytics.js";

const app=document.getElementById("app");
const path=(location.pathname.endsWith("/")?location.pathname:location.pathname+"/").replace(/\/{2,}/g,"/");

function safeHttpUrl(value) {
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
 if(code==="PENDING_REVIEW")return "PayPal Sandbox has placed this capture under manual review. Check the Business (seller) Sandbox account used by this REST app and turn Payment Review off for normal checkout tests. Discover checks this capture automatically. Do not pay again; the campaign activates only after PayPal reports COMPLETED.";
 if(code==="ECHECK")return "PayPal is waiting for the eCheck to clear. Do not pay again. Discover will activate the campaign only after PayPal confirms the capture.";
 if(code==="ANOTHER_CAMPAIGN_ORDER_IS_PENDING")return "Another PayPal order for this campaign is still unresolved. Do not start another payment.";
 return "PayPal is still processing this capture. The campaign will stay inactive until PayPal confirms settlement. Do not pay again.";
}
function renderCatalogCard(item,isSponsored=false) {
 const siteId=item.site_id||item.id||"";
 const campaignId=isSponsored&&!item.test_visual_simulation?(item.campaign_id||item.id||""):"";
 const badge=String(item.badge||"").toLowerCase();
 const tierName={blue:"Blue Spotlight",gold:"Gold Spotlight",diamond:"Diamond Spotlight"}[badge]||"";
 const article=document.createElement("article");
 article.className="discovery-card live-discovery-card"+(isSponsored?" sponsored-discovery-card tier-"+(badge||"quick"):"");
 article.dataset.siteId=siteId;
 article.dataset.resultSiteId=siteId;
 if(campaignId)article.dataset.campaignId=campaignId;
 const detail="/item/"+encodeURIComponent(item.slug)+"/"+(campaignId?"?campaign="+encodeURIComponent(campaignId):"");
 const artwork=document.createElement("a");
 artwork.className="card-art live-card-art";
 artwork.href=detail;
 artwork.setAttribute("aria-label","Open "+(item.name||"discovery"));
 const imageUrl=safeHttpUrl(item.image);
 const placeholder=textNode("span","live-card-placeholder",String(item.name||"N").trim().slice(0,1).toUpperCase());
 artwork.append(placeholder);
 if(imageUrl){
  const image=document.createElement("img");
  image.src=imageUrl;image.alt="";image.loading=isSponsored?"eager":"lazy";image.fetchPriority=isSponsored?"high":"auto";image.decoding="async";image.referrerPolicy="strict-origin-when-cross-origin";
  image.addEventListener("load",()=>{placeholder.remove();},{once:true});
  image.addEventListener("error",()=>{image.remove();placeholder.textContent=String(item.name||"N").trim().slice(0,1).toUpperCase();},{once:true});
  artwork.append(image);
  if(image.complete&&image.naturalWidth>0)placeholder.remove();
 }
 const ribbon=textNode("span","live-card-ribbon",isSponsored?(item.test_visual_simulation?"SPONSORED · TEST PREVIEW":"SPONSORED"):item.confidence==="measured"?"MEASURED INTEREST":"APPROVED DISCOVERY");
 const body=document.createElement("div");body.className="card-body";
 const badges=document.createElement("div");badges.className="card-badges";
 badges.append(ribbon);
 if(isSponsored&&tierName){
  const seal=textNode("span","live-tier-badge "+badge,(badge==="diamond"?"◇ ":badge==="gold"?"✦ ":"● ")+tierName.toUpperCase());
  badges.append(seal);
 }
 const meta=document.createElement("div");meta.className="card-meta";
 const categoryName=(item.category||"Discovery").replaceAll("-"," ");
 meta.append(textNode("span","card-type",categoryName));
 const save=document.createElement("button");
 save.type="button";save.className="save-button";save.dataset.saveId=siteId;
 save.setAttribute("aria-label","Save "+(item.name||"discovery"));save.setAttribute("aria-pressed","false");save.textContent="♡";
 const ids=savedIds();if(ids.includes(siteId)){save.setAttribute("aria-pressed","true");save.textContent="♥";}
 save.addEventListener("click",()=>{
  const current=savedIds(),exists=current.includes(siteId);
  saveIds(exists?current.filter(value=>value!==siteId):current.concat(siteId));
  save.setAttribute("aria-pressed",String(!exists));save.textContent=exists?"♡":"♥";
  toast(exists?"Removed from saved discoveries.":"Saved to your library on this device.");
 });
 meta.append(save);
 const title=textNode("h3","");
 const titleLink=textNode("a","",item.name||"Untitled discovery");titleLink.href=detail;title.append(titleLink);
 const description=textNode("p","",item.description||"An approved public discovery.");
 const foot=document.createElement("div");foot.className="card-foot";
 if(isSponsored){
  foot.append(textNode("span","","Priority paid placement"));
 }else{
  const signal=document.createElement("span");
  signal.className="card-signal";
  signal.setAttribute("aria-label","Saves in the last 30 days");
  const saves=Math.max(0,Math.floor(Number(item.metrics?.saves_30d)||0));
  signal.innerHTML=icon("bookmark");
  signal.append(document.createTextNode(String(saves)));
  foot.append(signal);
 }
 const actions=document.createElement("div");actions.className="card-actions";
 const details=textNode("a","button button-secondary button-small card-action-button","Open listing ↗");
 details.href=detail;details.setAttribute("aria-label","Open listing for "+(item.name||"discovery"));
 actions.append(details);
 const destination=safeHttpUrl(item.url);
 if(destination){
  const outbound=textNode("a","button button-primary button-small card-action-button live-outbound-button","Visit website ↗");
  outbound.href=destination;outbound.target="_blank";outbound.rel="noopener noreferrer";
  outbound.dataset.outboundSiteId=siteId;
  if(campaignId)outbound.dataset.campaignId=campaignId;
  actions.append(outbound);
 }
 body.append(badges,meta,title,description,foot,actions);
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
 const placeholder=textNode("span","live-detail-placeholder",String(listing.name||"N").trim().slice(0,1).toUpperCase());
 artwork.append(placeholder);
 if(imageUrl){const image=document.createElement("img");image.src=imageUrl;image.alt="";image.loading="eager";image.referrerPolicy="strict-origin-when-cross-origin";image.addEventListener("load",()=>{placeholder.hidden=true;},{once:true});image.addEventListener("error",()=>{image.remove();placeholder.hidden=false;},{once:true});artwork.append(image);}
 const content=document.createElement("div");content.className="detail-copy";
 content.append(textNode("div","kicker","APPROVED DISCOVERY · "+String(listing.category||"").replaceAll("-"," ").toUpperCase()));
 if(listing.promotion?.sponsored){
  const names={blue:"Blue Spotlight",gold:"Gold Spotlight",diamond:"Diamond Spotlight"};
  const badge=String(listing.promotion.badge||"").toLowerCase();
  const promo=textNode("div","detail-promotion-label tier-"+badge,listing.promotion.test_visual_simulation?"SPONSORED · TEST PREVIEW":"SPONSORED · "+(names[badge]||"Featured"));
  content.append(promo);
 }
 content.append(textNode("h1","",listing.name));
 if(listing.tagline)content.append(textNode("p","detail-tagline",listing.tagline));
 content.append(textNode("p","",listing.description||""));
 const actions=document.createElement("div");actions.className="detail-actions";
 const promotionCampaignId=listing.promotion?.test_visual_simulation?"":(listing.promotion?.campaign_id||"");
 const save=document.createElement("button");save.type="button";save.className="button button-secondary";save.dataset.saveId=listing.id;save.dataset.campaignId=promotionCampaignId;save.textContent="♡ Save discovery";
 save.addEventListener("click",()=>{
  const ids=savedIds(),exists=ids.includes(listing.id);
  saveIds(exists?ids.filter(id=>id!==listing.id):ids.concat(listing.id));
  save.textContent=exists?"♡ Save discovery":"♥ Saved";
  save.setAttribute("aria-pressed",String(!exists));
  toast(exists?"Removed from saved discoveries.":"Saved to your library on this device.");
 });
 actions.append(save);
 const share=document.createElement("button");share.type="button";share.className="button button-secondary";share.dataset.share="/item/"+listing.slug+"/";share.dataset.shareSiteId=listing.id;share.dataset.campaignId=promotionCampaignId;share.textContent="Share ↗";
 share.addEventListener("click",async()=>{
  const shareTarget=new URL(share.dataset.share,location.origin);
  if(promotionCampaignId){
   shareTarget.searchParams.set("campaign",promotionCampaignId);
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
 const back=document.createElement("a");back.className="text-link";back.href="/explore/";back.textContent="← Back to Discover";main.append(back);
 return main;
}
async function loadPublicCatalog() {
 const organicGrids=[...document.querySelectorAll("[data-catalog-organic]")];
 const featuredGrids=[...document.querySelectorAll("[data-catalog-featured]")];
 if(!organicGrids.length&&!featuredGrids.length)return;
 const filterGrid=organicGrids[0]||featuredGrids[0];
 const url=new URL("/api/catalog",location.origin);
 const params=new URLSearchParams(location.search);
 const query=params.get("q")||"";
 const category=filterGrid.dataset.categoryFilter||params.get("category")||"";
 const sort=params.get("sort")||(path==="/"?"trending":"recommended");
 if(query)url.searchParams.set("q",query);
 if(category)url.searchParams.set("category",category);
 if(sort)url.searchParams.set("sort",sort);
 if(params.get("limit"))url.searchParams.set("limit",params.get("limit"));
 try{
  const response=await fetch(url,{headers:{accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Discover catalogue unavailable"));
  const organic=Array.isArray(payload.organic)?payload.organic:[];
  const featured=Array.isArray(payload.featured)?payload.featured:[];
  featuredGrids.forEach(target=>{
   target.replaceChildren();
   target.setAttribute("aria-busy","false");
   const showcase=target.classList.contains("featured-showcase");
   const usedIds=new Set();
   let position=0;
   if(featured.length){
    featured.forEach(item=>{
     const card=renderCatalogCard(item,true);
     if(showcase){
      card.classList.add(position===0?"featured-primary-card":"featured-secondary-card");
      card.dataset.featuredPosition=String(position+1);
     }
     target.append(card);
     usedIds.add(item.site_id||item.id||"");
     position++;
    });
   }
   // Fill unused Featured positions with real organic listings, clearly marked as organic.
   if(showcase && position<2){
    const organicPicks=organic.filter(item=>!usedIds.has(item.site_id||item.id||"")).slice(0,2-position);
    organicPicks.forEach(item=>{
     const card=renderCatalogCard(item,false);
     card.classList.add(position===0?"featured-primary-card":"featured-secondary-card","featured-organic-card");
     card.dataset.featuredPosition=String(position+1);
     const ribbon=card.querySelector(".live-card-ribbon");
     if(ribbon)ribbon.textContent="ORGANIC PICK";
     target.append(card);
     usedIds.add(item.site_id||item.id||"");
     position++;
    });
   }
   if(showcase && position<3){
    const invite=document.createElement("aside");
    invite.className="featured-invite-card";
    invite.append(textNode("span","featured-invite-kicker","YOUR PROJECT, NEXT"));
    invite.append(textNode("strong","","Put a useful discovery in the spotlight."));
    invite.append(textNode("p","","Submit your product for review or explore the campaign options."));
    const actions=document.createElement("div");actions.className="featured-invite-actions";
    const submit=textNode("a","button button-primary button-small","Submit a project ↗");submit.href="/studio/listings/new/";
    const packages=textNode("a","featured-invite-link","Promotion options");packages.href="/pricing/";
    actions.append(submit,packages);invite.append(actions);
    target.append(invite);
   }
   if(!target.children.length){
    const empty=textNode("div","featured-empty","");
    empty.append(textNode("strong","","Featured products will appear here"));
    empty.append(textNode("p","","Approved paid campaigns are shown first. There are no active paid placements for this filter yet."));
    target.append(empty);
   }
  });
  organicGrids.forEach(target=>{
   target.replaceChildren();
   const count=document.querySelector("[data-catalog-count]");
   if(count)count.textContent=organic.length+" approved discoveries";
   organic.forEach(item=>{
    const card=renderCatalogCard(item,false);
    if(target.classList.contains("home-directory-grid"))card.classList.add("directory-product-card");
    target.append(card);
   });
   target.setAttribute("aria-busy","false");
   if(!organic.length){
    const empty=textNode("div","catalog-empty","");
    empty.append(textNode("h3","","No approved discoveries found yet"));
    empty.append(textNode("p","","Try another search or category. New listings appear after approval."));
    target.append(empty);
   }
  });
  initDiscoverAnalytics(document);
 }catch(error){
  [...featuredGrids,...organicGrids].forEach(target=>{
   target.replaceChildren();
   const empty=textNode("div","catalog-empty","");
   empty.append(textNode("h3","","Discover is reconnecting"));
   empty.append(textNode("p","","The live catalogue could not be loaded. No preview products are being shown as real listings."));
   target.append(empty);target.setAttribute("aria-busy","false");
  });
  const count=document.querySelector("[data-catalog-count]");if(count)count.textContent="Catalogue temporarily unavailable";
 }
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

async function loadSavedListings(){
 const target=document.querySelector("[data-saved-list]");
 if(!target)return;
 target.replaceChildren();
 const ids=savedIds();
 if(!ids.length){
  const empty=textNode("div","catalog-empty","");
  empty.append(textNode("h3","","Your saved list is empty"));
  empty.append(textNode("p","","Save a product from Discover and it will appear here on this device."));
  target.append(empty);target.setAttribute("aria-busy","false");return;
 }
 const results=await Promise.all(ids.slice(0,48).map(async id=>{
  try{
   const response=await fetch("/api/listing?id="+encodeURIComponent(id),{headers:{accept:"application/json"},cache:"no-store"});
   if(!response.ok)return null;
   const payload=await response.json();return payload?.listing||null;
  }catch{return null;}
 }));
 results.filter(Boolean).forEach(item=>target.append(renderCatalogCard({
  id:item.id,site_id:item.id,slug:item.slug,name:item.name,url:item.url,category:item.category,
  description:item.description,image:item.image,confidence:"approved"
 },false)));
 target.setAttribute("aria-busy","false");
 if(!target.children.length){
  const empty=textNode("div","catalog-empty","");
  empty.append(textNode("h3","","Saved products are no longer available"));
  empty.append(textNode("p","","Some listings may have been removed or hidden. You can explore the catalogue again."));
  target.append(empty);
 }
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
  status.textContent="Sandbox payment verified. Campaign "+payload.payment.campaign_id+" is now active in Discover.";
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
   const simulation=Number(campaign.test_visual_simulation)===1;
   const paymentState=String(campaign.payment_status||"");
   const visibleState=simulation?"TEST PREVIEW":paymentState==="captured"?(campaign.status||"active"):paymentState==="review"?"AWAITING PAYMENT":String(campaign.status||"draft").replaceAll("_"," ");
   const visibleClass=simulation?"status-preview":paymentState==="review"?"status-review":"status-"+String(campaign.status||"draft");
   const status=textNode("span","campaign-status "+visibleClass,visibleState);
   top.append(detail,status);
   const amount=(Number(campaign.budget_cents||0)/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
   const meta=document.createElement("div");meta.className="owner-campaign-meta";
   meta.append(textNode("span","",amount),textNode("span","",Number(campaign.duration_days||0)+" days"));
   card.append(top,meta);
   if(simulation)card.append(textNode("p","owner-campaign-note","Visual test only. PayPal has not confirmed this payment."));
   else if(paymentState==="review"&&campaign.status==="active")card.append(textNode("p","owner-campaign-note","Payment is awaiting confirmation. The promotion starts after payment is confirmed."));
   if(campaign.status==="draft"||campaign.status==="pending_payment"){
    const pendingAtLoad=campaign.payment_status==="review";
    let isPaymentPending=pendingAtLoad;
    card.append(textNode("p","owner-campaign-note",pendingAtLoad
      ?paypalPendingMessage("")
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
      :"Preparing secure PayPal Sandbox checkout. No payment is submitted by this check.");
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
        setCheckoutFeedback("PayPal reported that this payment failed. The campaign remains inactive. Review the Sandbox transaction before taking any further action.",true);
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
 const list=root.querySelector("[data-payment-list]");
 if(!list)return;
 try{
  const token=await getDiscoverToken();
  const response=await fetch("/api/owner/payments",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message||payload?.error?.code||""),"Payment history could not be loaded."));
  list.replaceChildren();
  const payments=Array.isArray(payload.payments)?payload.payments:[];
  if(!payments.length){list.append(textNode("div","catalog-empty","No payments yet."));return;}
  payments.forEach(payment=>{
   const card=document.createElement("article");card.className="owner-payment-card";
   const title=textNode("strong","",payment.campaign_name||payment.website_name||"Promotion");
   const state=String(payment.status||"created");
   const labels={captured:"Paid",review:"Awaiting confirmation",failed:"Not completed",created:"Pending"};
   const status=textNode("span","payment-status status-"+state,labels[state]||"Pending");
   const amount=textNode("b","",new Intl.NumberFormat("en-US",{style:"currency",currency:payment.currency||"USD"}).format(Number(payment.amount||0)));
   const date=payment.captured_at||payment.created_at||"Date pending";
   const meta=textNode("small","",String(payment.package_id||"").toUpperCase()+" · "+date);
   card.append(title,status,amount,meta);
   list.append(card);
  });
 }catch(error){
  list.replaceChildren(textNode("div","catalog-empty",ownerErrorMessage(error,"Sign in to view payment history.")));
 }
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
 const setMessage=(node,value,isError=false)=>{
  if(!node)return;node.textContent=value;node.style.color=isError?"#FFB4BD":"";
 };
 try{
  const token=await getDiscoverToken();
  const response=await fetch("/api/owner/listings",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.ok)throw new Error(ownerErrorMessage(new Error(payload?.error?.message || payload?.error?.code || ""),"Your listing data could not be loaded."));
  const owned=Array.isArray(payload.listings)?payload.listings:[];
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
    actions.append(view);card.append(actions);ownedList.append(card);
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
 if(path.startsWith("/studio/")) html=renderStudio(path);
 else if(["/login/","/register/","/forgot-password/","/welcome/"].includes(path)) html='<div class="shell">'+publicHeader("")+renderAccount(path)+footer()+'</div>';
 else html='<div class="shell">'+publicHeader(path)+renderPublic(path)+footer()+'</div>';
 app.innerHTML=html;
 bindGlobal();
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
 const studioSidebar=document.querySelector("[data-studio-sidebar]");
 const studioBackdrop=document.querySelector("[data-studio-menu-close]");
 const closeStudioMenu=()=>{
  studioSidebar?.classList.remove("open");
  studioMenu?.setAttribute("aria-expanded","false");
  if(studioBackdrop)studioBackdrop.hidden=true;
 };
 if(studioMenu&&studioSidebar){
  studioMenu.addEventListener("click",()=>{
   const open=!studioSidebar.classList.contains("open");
   studioSidebar.classList.toggle("open",open);
   studioMenu.setAttribute("aria-expanded",String(open));
   if(studioBackdrop)studioBackdrop.hidden=!open;
  });
  studioBackdrop?.addEventListener("click",closeStudioMenu);
  studioSidebar.querySelectorAll("a").forEach(link=>link.addEventListener("click",closeStudioMenu));
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&studioSidebar.classList.contains("open"))closeStudioMenu();});
 }
 document.querySelectorAll("[data-save-id]").forEach(btn=>{
  const id=btn.dataset.saveId,ids=savedIds(),saved=ids.includes(id);
  btn.setAttribute("aria-pressed",String(saved));btn.textContent=saved?"♥":"♡";
  btn.addEventListener("click",()=>{
   const current=savedIds(),has=current.includes(id),next=has?current.filter(x=>x!==id):current.concat(id);
   saveIds(next);btn.setAttribute("aria-pressed",String(!has));btn.textContent=has?"♡":"♥";
   toast(has?"Removed from saved discoveries.":"Saved to your library on this device.");
  });
 });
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
    "auth/unauthorized-domain":"Google sign-in is not authorized for this address yet. Contact the Discover team.",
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
    location.replace("/studio/");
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
      location.href="/studio/";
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
    location.href="/studio/";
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
 void loadStudioSession();
 initDiscoverAnalytics(document);
 void loadPublicCategories();
 void loadPublicCatalog();
 void loadPublicListing();
 void completePaypalReturn();
 void loadSavedListings();
 void loadOwnerListingsPage();
 void loadOwnerAnalytics();
 void loadOwnerCampaigns();
 void loadOwnerCompetitors();
 void loadOwnerPayments();
}