import type { SearchInput } from "@twiggy/shared";
import { Dish, Restaurant, type UserDoc } from "./models";
import { violations } from "./safety";
import { acceptsOrders, etaMinutes, type Point } from "./delivery";
import { DomainError } from "./errors";

const safety = (u: UserDoc) => ({ diet: u.diet, allergens: u.allergens });

/** Restaurant descriptions are deliberately never returned: they are untrusted text. */
export async function searchRestaurants(user: UserDoc, input: SearchInput) {
  const all = await Restaurant.find({ city: user.city }).lean();
  const open = all.filter(
    (r: any) =>
      acceptsOrders(r) &&
      (!input.cuisine || r.cuisine.toLowerCase() === input.cuisine.toLowerCase()) &&
      (!input.minRating || r.rating >= input.minRating),
  );
  const dishes = await Dish.find({ restaurantId: { $in: open.map((r) => r._id) } }).lean();
  const q = input.query?.toLowerCase();

  return open
    .map((r: any) => {
      const matches = dishes
        .filter(
          (d: any) =>
            d.restaurantId === r._id &&
            violations(safety(user), d, input.excludeAllergens).length === 0 &&
            (!input.vegOnly || d.vegType === "veg") &&
            (!input.maxPrice || d.price <= input.maxPrice) &&
            (input.minSpice === undefined || d.spiceLevel >= input.minSpice) &&
            (!q || r.name.toLowerCase().includes(q) || d.name.toLowerCase().includes(q)),
        )
        .map((d: any) => ({
          dishId: d._id as string,
          name: d.name as string,
          price: d.price as number,
          spiceLevel: d.spiceLevel as number,
          rating: d.rating as number,
          etaMinutes: etaMinutes(d.prepMinutes, r, user.location as Point),
        }))
        .filter((d) => !input.maxEtaMinutes || d.etaMinutes <= input.maxEtaMinutes)
        .sort((a, b) => b.rating - a.rating);
      return {
        restaurantId: r._id as string,
        name: r.name as string,
        cuisine: r.cuisine as string,
        rating: r.rating as number,
        dishes: matches.slice(0, 5),
      };
    })
    .filter((r) => r.dishes.length)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 10);
}

/** Lists every dish, marking unsafe ones so the agent can explain why. */
export async function getMenu(user: UserDoc, restaurantId: string) {
  const r: any = await Restaurant.findById(restaurantId).lean();
  if (!r) throw new DomainError("NOT_FOUND", "Restaurant not found");
  const dishes = await Dish.find({ restaurantId }).lean();
  return {
    restaurantId,
    name: r.name as string,
    acceptingOrders: acceptsOrders(r),
    dishes: dishes.map((d: any) => ({
      dishId: d._id as string,
      name: d.name as string,
      price: d.price as number,
      spiceLevel: d.spiceLevel as number,
      etaMinutes: etaMinutes(d.prepMinutes, r, user.location as Point),
      blockedReasons: violations(safety(user), d),
    })),
  };
}
