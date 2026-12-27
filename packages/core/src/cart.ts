import type { AddToCartInput } from "@twiggy/shared";
import { Cart, Dish, Restaurant, type AuthUser } from "./models";
import { violations } from "./safety";
import { acceptsOrders } from "./delivery";
import { DomainError } from "./errors";

type StoredUser = AuthUser;

export async function viewCart(user: StoredUser) {
  const cart = await Cart.findOne({ userId: user._id });
  const lines = cart?.items ?? [];
  const dishes = await Dish.find({ _id: { $in: lines.map((l) => l.dishId!) } }).lean();
  const items = lines.map((l) => {
    const d: any = dishes.find((x: any) => x._id === l.dishId);
    return { dishId: l.dishId!, name: d.name as string, price: d.price as number, quantity: l.quantity! };
  });
  return {
    restaurantId: cart?.restaurantId ?? null,
    items,
    total: items.reduce((s, i) => s + i.price * i.quantity, 0),
    version: cart?.version ?? 0,
  };
}

export async function addToCart(user: StoredUser, { dishId, quantity }: AddToCartInput) {
  const dish: any = await Dish.findById(dishId).lean();
  if (!dish) throw new DomainError("NOT_FOUND", "Dish not found");
  const restaurant: any = await Restaurant.findById(dish.restaurantId).lean();
  if (!restaurant || restaurant.city !== user.city)
    throw new DomainError("OUT_OF_AREA", "Restaurant does not deliver to your city");
  if (!acceptsOrders(restaurant)) throw new DomainError("CLOSED", "Restaurant is closed");

  const why = violations({ diet: user.diet, allergens: user.allergens }, dish);
  if (why.length) throw new DomainError("UNSAFE_DISH", `${dish.name}: ${why.join(", ")}`);

  const cart = (await Cart.findOne({ userId: user._id })) ?? new Cart({ userId: user._id });
  if (cart.items.length && cart.restaurantId !== dish.restaurantId)
    throw new DomainError("OTHER_RESTAURANT", "Cart already has items from another restaurant");

  cart.restaurantId = dish.restaurantId;
  const line = cart.items.find((i) => i.dishId === dishId);
  const next = (line?.quantity ?? 0) + quantity;
  if (next > 50) throw new DomainError("QUANTITY_LIMIT", "At most 50 of one dish");
  if (line) line.quantity = next;
  else cart.items.push({ dishId, quantity });
  cart.version += 1;
  await cart.save();
  return viewCart(user);
}

export async function updateCartItem(user: StoredUser, { dishId, quantity }: { dishId: string; quantity: number }) {
  const cart = await Cart.findOne({ userId: user._id });
  const line = cart?.items.find((i) => i.dishId === dishId);
  if (!cart || !line) throw new DomainError("NOT_IN_CART", "That dish is not in the cart");
  // Increases go through addToCart so every safety check runs again.
  if (quantity > line.quantity!) return addToCart(user, { dishId, quantity: quantity - line.quantity! });
  if (quantity === 0) cart.items.pull({ dishId });
  else line.quantity = quantity;
  if (!cart.items.length) cart.restaurantId = null;
  cart.version += 1;
  await cart.save();
  return viewCart(user);
}
