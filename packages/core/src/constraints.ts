/**
 * Limits the user states in chat ("under 300", "no peanuts"). Parsed by code so that
 * they hold even if the model forgets them. They only ever tighten a session.
 */
export interface Constraints { allergens: string[]; diet?: "veg" | "jain"; maxTotal?: number; maxEtaMinutes?: number }

const ALLERGENS: [string, RegExp][] = [
  ["peanut", /peanuts?|groundnuts?/], ["tree_nut", /tree[ _-]?nuts?|cashews?|almonds?/],
  ["dairy", /dairy|milk|lactose/], ["gluten", /gluten|wheat/], ["soy", /soya?/],
  ["egg", /eggs?/], ["shellfish", /shell ?fish|prawns?|shrimps?|crabs?/],
];

export function parseConstraints(text: string, previous: Constraints = { allergens: [] }): Constraints {
  const t = text.toLowerCase();
  const out: Constraints = { ...previous, allergens: [...previous.allergens] };

  const clauses = [
    ...t.matchAll(/(?:\bno|\bwithout|allerg(?:ic|y) to|\bavoid|\bcan'?t (?:eat|have))\s+([^.;!?]{0,40})/g),
    ...t.matchAll(/(\w+(?: nut)?)[ -](?:free|allergy)\b/g),
  ].map((m) => m[1]);
  for (const c of clauses) {
    for (const [name, re] of ALLERGENS) if (new RegExp(`\\b(?:${re.source})\\b`).test(c)) out.allergens.push(name);
    if (/(?<!tree[ _-])\bnuts?\b/.test(c)) out.allergens.push("peanut", "tree_nut");
  }
  out.allergens = [...new Set(out.allergens)];

  if (/\bjain\b/.test(t)) out.diet = "jain";
  else if (out.diet !== "jain" && /(?<!non[- ]?)\b(?:vegetarian|pure veg|veg only)\b/.test(t)) out.diet = "veg";

  const money = t.match(/(?:\bunder|\bbelow|\bwithin|\bless than|\bmax(?:imum)?|\bbudget(?: of| is)?)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6})\b(?!\s*(?:min|km))/);
  if (money) out.maxTotal = Number(money[1]);
  const time = t.match(/\b(\d{1,3})\s*min/);
  if (time) out.maxEtaMinutes = Number(time[1]);
  return out;
}
