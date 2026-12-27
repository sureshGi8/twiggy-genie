import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { Cart, Confirmation, Dish, Order, Restaurant, User, type UserId } from "./models";
import { violations } from "./safety";
import { acceptsOrders, etaMinutes, type Point } from "./delivery";
import { DomainError } from "./errors";

export const HIGH_VALUE_LIMIT = 2000;
const CONFIRMATION_MS = 10 * 60 * 1000;
const CANCELLABLE = ["PLACED", "ACCEPTED"];

/** Re-reads everything and re-applies every rule, so nothing stale is trusted. */
async function checkCart(userId: UserId, session?: mongoose.ClientSession) {
  const s = session ?? null;
  const user = await User.findById(userId).session(s).orFail();
  const cart = await Cart.findOne({ userId }).session(s);
  if (!cart || !cart.items.length) throw new DomainError("EMPTY_CART", "Cart is empty");

  const restaurant = await Restaurant.findById(cart.restaurantId).session(s).orFail();
  if (restaurant.city !== user.city)
    throw new DomainError("OUT_OF_AREA", "Restaurant does not deliver to your city");
  if (!acceptsOrders(restaurant as any)) throw new DomainError("CLOSED", "Restaurant is closed");

  const dishes = await Dish.find({ _id: { $in: cart.items.map((i) => i.dishId!) } }).session(s).lean();
  let prep = 0;
  const items = cart.items.map((i) => {
    const d: any = dishes.find((x: any) => x._id === i.dishId);
    if (!d) throw new DomainError("NOT_FOUND", "A dish is no longer available");
    const why = violations({ diet: user.diet, allergens: user.allergens }, d);
    if (why.length) throw new DomainError("UNSAFE_DISH", `${d.name}: ${why.join(", ")}`);
    prep = Math.max(prep, d.prepMinutes);
    return { dishId: d._id as string, name: d.name as string, price: d.price as number, quantity: i.quantity! };
  });
  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  return { user, cart, restaurant, items, total, prep };
}

export async function previewOrder(userId: UserId) {
  const { user, cart, restaurant, items, total, prep } = await checkCart(userId);
  const confirmation = await Confirmation.create({
    _id: randomUUID(),
    userId,
    cartVersion: cart.version,
    items,
    total,
    expiresAt: new Date(Date.now() + CONFIRMATION_MS),
  });
  const warnings: string[] = [];
  if (user.budget && total > user.budget)
    warnings.push(`Total ₹${total} is above your usual budget of ₹${user.budget}`);
  return {
    confirmationId: confirmation._id as string,
    items,
    total,
    etaMinutes: etaMinutes(prep, restaurant as any, user.location as Point),
    deliveryAddress: user.address || `${user.city} (city centre)`,
    requiresHighValueAck: total > HIGH_VALUE_LIMIT,
    warnings,
    expiresAt: confirmation.expiresAt.toISOString(),
  };
}

export function toOrder(o: any) {
  return {
    orderId: String(o._id),
    status: o.status as string,
    items: o.items.map((i: any) => ({ dishId: i.dishId, name: i.name, price: i.price, quantity: i.quantity })),
    total: o.total as number,
    history: o.history.map((h: any) => ({ status: h.status, at: h.at.toISOString() })),
  };
}

export async function placeOrder(
  userId: UserId,
  input: { confirmationId: string; acknowledgeHighValue?: boolean },
) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      // Claiming first means a failed check below rolls the claim back.
      const confirmation = await Confirmation.findOneAndUpdate(
        { _id: input.confirmationId, userId, usedAt: null, expiresAt: { $gt: new Date() } },
        { usedAt: new Date() },
        { session, returnDocument: "after" },
      );
      if (!confirmation)
        throw new DomainError("INVALID_CONFIRMATION", "Confirmation is invalid, expired or already used. Preview again.");

      const { cart, items, total } = await checkCart(userId, session);
      if (cart.version !== confirmation.cartVersion || total !== confirmation.total)
        throw new DomainError("STALE_CONFIRMATION", "Cart or price changed. Preview again.");
      if (total > HIGH_VALUE_LIMIT && input.acknowledgeHighValue !== true)
        throw new DomainError("HIGH_VALUE", `Total ₹${total} is above ₹${HIGH_VALUE_LIMIT}. Ask the user to confirm the amount.`);

      const [order] = await Order.create(
        [{
          userId,
          confirmationId: confirmation._id as string,
          restaurantId: cart.restaurantId!,
          items,
          total,
          history: [{ status: "PLACED", at: new Date() }],
        }],
        { session },
      );
      cart.set({ items: [], restaurantId: null });
      cart.version += 1;
      await cart.save({ session });
      return toOrder(order);
    });
  } finally {
    await session.endSession();
  }
}

export async function trackOrder(userId: UserId, orderId: string) {
  const order = mongoose.isValidObjectId(orderId) && (await Order.findOne({ _id: orderId, userId }));
  if (!order) throw new DomainError("NOT_FOUND", "Order not found");
  return toOrder(order);
}

export async function listOrders(userId: UserId) {
  return (await Order.find({ userId: userId }).sort({ createdAt: -1 }).limit(20)).map(toOrder);
}

export async function cancelOrder(userId: UserId, orderId: string) {
  await trackOrder(userId, orderId);
  const order = await Order.findOneAndUpdate(
    { _id: orderId, userId, status: { $in: CANCELLABLE as any } },
    { status: "CANCELLED", $push: { history: { status: "CANCELLED", at: new Date() } } },
    { returnDocument: "after" },
  );
  if (!order) throw new DomainError("NOT_CANCELLABLE", "Too late to cancel this order");
  return toOrder(order);
}
