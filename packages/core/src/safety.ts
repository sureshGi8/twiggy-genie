import type { Diet, VegType } from "@twiggy/shared";

export interface SafetyProfile { diet: Diet; allergens: string[] }
export interface SafetyDish { vegType: VegType; jainFriendly: boolean; allergens: string[] }

/** Returns why a dish is unsafe for this user. An empty list means allowed. */
export function violations(profile: SafetyProfile, dish: SafetyDish, extraAllergens: string[] = []): string[] {
  const out: string[] = [];
  const blocked = new Set([...profile.allergens, ...extraAllergens]);
  for (const a of dish.allergens) if (blocked.has(a)) out.push(`contains ${a}`);

  const dietOk = {
    veg: dish.vegType === "veg",
    jain: dish.vegType === "veg" && dish.jainFriendly,
    eggetarian: dish.vegType !== "nonveg",
    nonveg: true,
  }[profile.diet];
  if (!dietOk) out.push(`not allowed on a ${profile.diet} diet`);
  return out;
}
