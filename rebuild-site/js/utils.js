export function esc(value){return String(value??"").replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
export function slugPath(path){return path.replace(/\/{2,}/g,"/")}
export function savedIds(){try{return JSON.parse(localStorage.getItem("nd_saved")||"[]")}catch{return []}}
export function saveIds(ids){localStorage.setItem("nd_saved",JSON.stringify(ids))}
export function money(value,currency){return new Intl.NumberFormat("en-US",{style:"currency",currency:currency||"USD",maximumFractionDigits:0}).format(Number(value)||0)}