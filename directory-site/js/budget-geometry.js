const slider=document.querySelector("#owner-budget");
if(slider){
  const budget=document.querySelector("#owner-budget-value");
  const days=document.querySelector("#owner-promotion-days");
  const badge=document.querySelector("#owner-promotion-badge");
  const placement=document.querySelector("#owner-promotion-placement");
  const articles=document.querySelector("#owner-promotion-articles");
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  function renderBudget(){
    const min=Number(slider.min||1);
    const max=Number(slider.max||60);
    const amount=clamp(Math.round(Number(slider.value)||5),min,max);
    const progress=((amount-min)/(max-min))*100;
    slider.style.setProperty("--budget-progress",progress.toFixed(2)+"%");
    if(budget)budget.textContent="$"+amount;
    if(days)days.textContent=amount+" "+(amount===1?"day":"days");
    if(badge)badge.textContent=amount>=20?"Diamond":amount>=10?"Gold":amount>=5?"Blue":"No badge";
    if(placement)placement.textContent=amount>=5?"Homepage + category":"Category rotation";
    const included=amount>=40?5:amount>=30?4:amount>=20?3:amount>=10?2:amount>=5?1:0;
    if(articles)articles.textContent=included?"Up to "+included+" "+(included===1?"article":"articles"):"Not included";
    slider.setAttribute("aria-valuetext",amount+" US dollars, "+amount+" days");
  }
  slider.addEventListener("input",renderBudget);
  slider.addEventListener("change",renderBudget);
  renderBudget();
}
