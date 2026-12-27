import { test } from "node:test";
import assert from "node:assert/strict";
import { parseConstraints as p } from "../src/constraints";

test("reads limits stated in chat", () => {
  const c = p("order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian");
  assert.deepEqual(c, { allergens: ["peanut"], diet: "veg", maxTotal: 300, maxEtaMinutes: 30 });
});

test("handles other phrasings", () => {
  assert.deepEqual(p("jain food, gluten free").allergens, ["gluten"]);
  assert.deepEqual(p("I am allergic to soy").allergens, ["soy"]);
  assert.deepEqual(p("dinner without dairy").allergens, ["dairy"]);
  assert.deepEqual(p("no nuts please").allergens.sort(), ["peanut", "tree_nut"]);
});

test("does not over-read", () => {
  assert.deepEqual(p("peanut chikki and a non-veg roll within 30 min"), { allergens: [], maxEtaMinutes: 30 });
});

test("limits accumulate across turns", () => {
  assert.deepEqual(p("also no egg", p("no soy")).allergens.sort(), ["egg", "soy"]);
});
