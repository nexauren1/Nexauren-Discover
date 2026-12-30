import test from "node:test";
import assert from "node:assert/strict";
import { calculatePromotionBenefits } from "../worker/directory/promotion-benefits.js";

test("promotion budget determines duration, badge and placement", () => {
  const cases = [
    [1,1,"","category"],[4,4,"","category"],[5,5,"blue","homepage_and_category"],
    [9,9,"blue","homepage_and_category"],[10,10,"gold","homepage_and_category"],
    [19,19,"gold","homepage_and_category"],[20,20,"diamond","homepage_and_category"],
    [60,60,"diamond","homepage_and_category"]
  ];
  for (const [amount,days,badge,placement] of cases) {
    const quote=calculatePromotionBenefits(amount*100);
    assert.equal(quote.amount_cents,amount*100);
    assert.equal(quote.duration_days,days);
    assert.equal(quote.badge,badge);
    assert.equal(quote.placement,placement);
  }
});

test("editorial article allowance follows all six budget bands", () => {
  for (const [amount,articles] of [[1,0],[4,0],[5,1],[9,1],[10,2],[19,2],[20,3],[29,3],[30,4],[39,4],[40,5],[60,5]]) {
    const quote=calculatePromotionBenefits(amount*100);
    assert.equal(quote.included_articles,articles,"budget $"+amount);
  }
});

test("promotion values are clamped to the supported budget range", () => {
  assert.equal(calculatePromotionBenefits(0).amount_cents,100);
  assert.equal(calculatePromotionBenefits(100000).amount_cents,6000);
});
