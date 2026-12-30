import test from "node:test";
import assert from "node:assert/strict";
import { promotionBenefits } from "../worker/directory/owners.js";

test("the server keeps the category-only entry budget below the sponsored threshold", () => {
  const quote = promotionBenefits(400);
  assert.equal(quote.amount_usd, "4.00");
  assert.equal(quote.duration_days, 4);
  assert.equal(quote.badge, "");
  assert.equal(quote.placement, "category");
});

test("the Blue entry point starts at 5 USD for 7 days", () => {
  const quote = promotionBenefits(500);
  assert.equal(quote.amount_usd, "5.00");
  assert.equal(quote.badge, "blue");
  assert.equal(quote.duration_days, 7);
  assert.equal(quote.placement, "homepage_and_category");
});

test("the budget progressively increases Blue duration up to the Gold threshold", () => {
  const low = promotionBenefits(500);
  const high = promotionBenefits(1900);
  assert.equal(high.badge, "blue");
  assert.equal(high.duration_days, 14);
  assert.ok(high.duration_days > low.duration_days);
});

test("the Gold entry point starts at 20 USD for 14 days", () => {
  const quote = promotionBenefits(2000);
  assert.equal(quote.amount_usd, "20.00");
  assert.equal(quote.badge, "gold");
  assert.equal(quote.duration_days, 14);
});

test("the Diamond maximum budget is 60 USD for 30 days", () => {
  const quote = promotionBenefits(6000);
  assert.equal(quote.amount_usd, "60.00");
  assert.equal(quote.badge, "diamond");
  assert.equal(quote.duration_days, 30);
});

test("the quote always reports its supported budget bounds", () => {
  const quote = promotionBenefits(1200);
  assert.equal(quote.budget_min_usd, 1);
  assert.equal(quote.budget_max_usd, 60);
  assert.equal(typeof quote.priority_label, "string");
  assert.ok(quote.priority_label.length > 0);
});
