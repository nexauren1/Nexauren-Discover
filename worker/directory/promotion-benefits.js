export function calculatePromotionBenefits(amountCents) {
  const dollars=Math.max(1,Math.min(60,Math.floor(Number(amountCents)/100)));
  if(!Number.isFinite(dollars))throw new TypeError("Promotion amount must be a finite value.");
  const badge=dollars>=20?"diamond":dollars>=10?"gold":dollars>=5?"blue":"";
  const placement=dollars>=5?"homepage_and_category":"category";
  const level=dollars>=20?"Diamond priority":dollars>=10?"Gold priority":dollars>=5?"Blue featured":"Category spotlight";
  const includedArticles=dollars>=40?5:dollars>=30?4:dollars>=20?3:dollars>=10?2:dollars>=5?1:0;
  return {
    amount_cents:dollars*100,
    amount_usd:dollars.toFixed(2),
    duration_days:dollars,
    badge,
    badge_label:badge?badge[0].toUpperCase()+badge.slice(1):"No badge",
    placement,
    placement_label:dollars>=5?"Homepage rotation + category rotation":"Category rotation",
    included_articles:includedArticles,
    editorial_label:includedArticles?"Up to "+includedArticles+" editorial "+(includedArticles===1?"article":"articles"):"No included editorial articles",
    priority_label:level
  };
}
