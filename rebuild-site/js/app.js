import {renderPublic} from "./pages/public.js";
import {renderStudio} from "./pages/studio.js";
import {renderAccount} from "./pages/account.js";
import {publicHeader,footer,toast} from "./components.js";
import {listings} from "./data.js";
import {savedIds,saveIds} from "./utils.js";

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
 document.querySelectorAll("[data-auth-form]").forEach(form=>form.addEventListener("submit",event=>{
  event.preventDefault();const box=form.querySelector("[data-auth-message]")||document.createElement("div");box.className="inline-message show";box.textContent="Authentication is not enabled in this staging build. No account was created, no password was sent and no changes were saved.";if(!box.parentNode)form.append(box);
 }));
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
 function updateBudget(){if(!budget)return;const amount=Number(budget.value),currency=document.querySelector("#campaignCurrency")?.value||"USD",duration=Number(document.querySelector("#campaignDuration")?.value||7),symbol=currency==="EUR"?"€":currency==="GBP"?"£":"$";document.querySelector("[data-budget-value]").textContent=symbol+amount.toLocaleString("en-US");document.querySelector("[data-budget-daily]").textContent=symbol+(amount/duration).toFixed(2);document.querySelector("[data-duration-summary]").textContent=duration+" days";}
 if(budget){budget.addEventListener("input",updateBudget);document.querySelector("#campaignDuration")?.addEventListener("change",updateBudget);document.querySelector("#campaignCurrency")?.addEventListener("change",updateBudget);updateBudget();}
 const campaignForm=document.querySelector("[data-campaign-form]");
 if(campaignForm)campaignForm.addEventListener("submit",event=>{event.preventDefault();if(!campaignForm.reportValidity())return;const msg=campaignForm.querySelector("[data-campaign-message]");msg.classList.add("show");msg.textContent="Your budget and campaign summary are ready for review. To continue to payment, Nexauren must first connect your verified owner session and activate the server-side PayPal Sandbox order workflow. No campaign was created and no payment was taken.";});
}
render();