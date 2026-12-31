import {renderPublic} from "./pages/public.js";
import {renderStudio} from "./pages/studio.js";
import {renderAccount} from "./pages/account.js";
import {publicHeader,footer,toast} from "./components.js";
import {listings} from "./data.js";
import {savedIds,saveIds} from "./utils.js";
import {checkFirebaseAvailability,signInWithGoogle,signInWithEmail,registerWithEmail,sendPasswordReset,getDiscoverToken} from "./firebase-auth.js";

const app=document.getElementById("app");
const path=(location.pathname.endsWith("/")?location.pathname:location.pathname+"/").replace(/\/{2,}/g,"/");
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
 if(menu){menu.addEventListener("click",()=>{const drawer=document.querySelector("[data-mobile-drawer]");const open=drawer.hidden;drawer.hidden=!open;menu.setAttribute("aria-expanded",String(open));});}
 const studioMenu=document.querySelector("[data-studio-menu]");
 if(studioMenu){studioMenu.addEventListener("click",()=>document.querySelector("[data-studio-sidebar]")?.classList.toggle("open"));}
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
 document.querySelectorAll("[data-random-discovery]").forEach(btn=>btn.addEventListener("click",()=>{const item=listings[Math.floor(Math.random()*listings.length)];location.href="/item/"+item.slug+"/";}));
 const authForms=[...document.querySelectorAll("[data-auth-form]")];
 const authStatus=document.querySelector("[data-auth-status]");
 const googleButtons=[...document.querySelectorAll("[data-google-signin]")];
 if(authForms.length||googleButtons.length){
  const setMessage=(form,message,isError=false)=>{const box=form.querySelector("[data-auth-message]");if(!box)return;box.classList.add("show");box.style.borderColor=isError?"rgba(240,113,128,.4)":"";box.style.color=isError?"#FFB4BD":"";box.textContent=message;};
  const explainAuthError=error=>{
   const code=String(error?.code||"");
   const messages={
    "auth/invalid-credential":"Email or password is incorrect.",
    "auth/user-not-found":"No account was found for this email.",
    "auth/wrong-password":"Email or password is incorrect.",
    "auth/email-already-in-use":"An account already exists for this email. Sign in instead.",
    "auth/weak-password":"Choose a stronger password with at least 8 characters.",
    "auth/invalid-email":"Enter a valid email address.",
    "auth/too-many-requests":"Too many attempts. Please try again later.",
    "auth/popup-blocked":"The Google sign-in window was blocked by your browser.",
    "auth/unauthorized-domain":"This test domain must be added to Firebase Authentication's authorized domains."
   };
   return messages[code]||error?.message||"Sign-in could not be completed. Please try again.";
  };
  checkFirebaseAvailability().then(()=>{
   if(authStatus){authStatus.textContent="Firebase is connected. Sign in with Google or email and password. Verified email is required for Owner Studio.";}
  }).catch(error=>{
   if(authStatus){authStatus.textContent=error?.message||"Firebase client configuration is missing on the staging Worker. Sign-in is unavailable until it is configured.";}
   authForms.forEach(form=>{form.querySelectorAll("button[type=submit],input").forEach(control=>control.disabled=true);});
   googleButtons.forEach(button=>{button.disabled=true;button.title="Firebase client configuration is not connected in this staging environment.";});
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
     if(password!==confirmation)throw new Error("The passwords do not match.");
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
   }catch(error){setMessage(form,explainAuthError(error),true);}
   finally{if(submit)submit.disabled=false;}
  }));
  googleButtons.forEach(button=>button.addEventListener("click",async()=>{
   button.disabled=true;
   try{
    await signInWithGoogle();
    button.textContent="Signed in — opening Owner Studio…";
    location.href="/studio/";
   }catch(error){const form=document.querySelector("[data-auth-form]");if(form)setMessage(form,explainAuthError(error),true);else if(authStatus)authStatus.textContent=explainAuthError(error);}
   finally{button.disabled=false;}
  }));
 }
 const searchInput=document.querySelector(".hero-search input");
 if(searchInput){document.addEventListener("keydown",e=>{if(e.key==="/"&&document.activeElement.tagName!=="INPUT"&&document.activeElement.tagName!=="TEXTAREA"){e.preventDefault();searchInput.focus();}});}
 document.querySelectorAll("[data-wizard-next]").forEach(btn=>btn.addEventListener("click",()=>{
  const form=btn.closest("[data-listing-wizard]"),steps=[...form.querySelectorAll("[data-wizard-step]")],current=steps.findIndex(s=>!s.hidden);
  const inputs=[...steps[current].querySelectorAll("input[required],select[required],textarea[required]")];
  for(const input of inputs){if(!input.reportValidity())return;}
  if(current<steps.length-1){steps[current].hidden=true;steps[current+1].hidden=false;const bars=form.querySelectorAll(".wizard-progress span");bars.forEach((b,i)=>b.classList.toggle("active",i<=current+1));form.querySelector("[data-wizard-back]").disabled=false;form.querySelector("[data-wizard-count]").textContent="STEP "+(current+2)+" / "+steps.length;btn.textContent=current+1===steps.length-1?"Finish review":"Continue ↗";}
  else{const box=form.querySelector("[data-wizard-message]");box.classList.add("show");box.textContent="Review complete. Sign in to save this listing as a private draft. No listing has been created or submitted in this preview.";btn.disabled=true;}
 }));
 document.querySelectorAll("[data-wizard-back]").forEach(btn=>btn.addEventListener("click",()=>{
  const form=btn.closest("[data-listing-wizard]"),steps=[...form.querySelectorAll("[data-wizard-step]")],current=steps.findIndex(s=>!s.hidden);if(current<=0)return;steps[current].hidden=true;steps[current-1].hidden=false;const bars=form.querySelectorAll(".wizard-progress span");bars.forEach((b,i)=>b.classList.toggle("active",i<=current-1));form.querySelector("[data-wizard-count]").textContent="STEP "+current+" / "+steps.length;form.querySelector("[data-wizard-next]").textContent="Continue ↗";
 }));
 const budget=document.querySelector("#campaignBudget");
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
  const money="$"+amount.toFixed(2);
  const value=document.querySelector("[data-budget-value]");
  const daily=document.querySelector("[data-budget-daily]");
  const duration=document.querySelector("[data-duration-summary]");
  const tierSummary=document.querySelector("[data-tier-summary]");
  if(value)value.textContent=money;
  if(daily)daily.textContent="$"+(amount/tier.duration).toFixed(2);
  if(duration)duration.textContent=tier.duration+" days";
  if(tierSummary)tierSummary.textContent=tier.name;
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
 }
 if(budget){budget.addEventListener("input",updateBudget);updateBudget();}
 const campaignForm=document.querySelector("[data-campaign-form]");
 async function loadOwnedListings(){
  const select=document.querySelector("#campaignListing");
  if(!select)return;
  try{
   const token=await getDiscoverToken();
   const response=await fetch("/api/owner/listings",{headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store"});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.ok)throw new Error(payload?.error?.message||"Could not verify your listings.");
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
    if(!response.ok||!payload.ok)throw new Error(payload?.error?.message||"Campaign draft could not be saved.");
    message.classList.add("show");
    message.textContent=tier.name+" draft saved for "+payload.campaign.listing_name+". "+payload.campaign.articles_entitled+" article entitlement(s) recorded. No payment has been created or taken.";
    campaignForm.reset();
    if(budget){budget.value="5";updateBudget();}
    await loadOwnedListings();
   }catch(error){
    message.classList.add("show");
    message.textContent=error?.message||"Campaign draft could not be saved.";
   }finally{if(submit)submit.disabled=false;}
  });
 }
}
render();