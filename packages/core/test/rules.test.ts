import { test } from "node:test";
import assert from "node:assert/strict";
import { violations } from "../src/safety";
import { acceptsOrders, distanceKm, etaMinutes, withinHours } from "../src/delivery";

const dish = { vegType: "veg" as const, jainFriendly: false, allergens: ["peanut"] };

test("blocks profile and request allergens", () => {
  assert.equal(violations({ diet: "veg", allergens: ["peanut"] }, dish).length, 1);
  assert.equal(violations({ diet: "veg", allergens: [] }, dish, ["peanut"]).length, 1);
});

test("applies each diet", () => {
  const egg = { vegType: "egg" as const, jainFriendly: false, allergens: [] };
  assert.equal(violations({ diet: "veg", allergens: [] }, egg).length, 1);
  assert.equal(violations({ diet: "eggetarian", allergens: [] }, egg).length, 0);
  assert.equal(violations({ diet: "jain", allergens: [] }, { ...dish, allergens: [] }).length, 1);
});

test("ETA adds travel time to prep time", () => {
  const a = { lat: 12.9, lng: 77.6 };
  assert.equal(etaMinutes(20, a, a), 20);
  assert.ok(Math.abs(distanceKm(a, { lat: 13.9, lng: 77.6 }) - 111.2) < 0.5);
});

test("hours across midnight, in IST", () => {
  assert.ok(withinHours("18:00-02:00", new Date("2026-12-24T19:30:00Z"))); // 01:00 IST
  assert.ok(!withinHours("18:00-02:00", new Date("2026-12-24T06:30:00Z"))); // 12:00 IST
});

test("the closed flag always wins", () => {
  assert.ok(!acceptsOrders({ isOpen: false, openHours: "00:00-23:59" }));
});
