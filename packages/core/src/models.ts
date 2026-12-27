import mongoose, { Schema, type InferSchemaType } from "mongoose";

const point = {
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
};
const line = { dishId: String, name: String, price: Number, quantity: Number };

const userSchema = new Schema({
  email: { type: String, unique: true, sparse: true, lowercase: true },
  passwordHash: String,
  address: String,
  location: point,
  city: { type: String, required: true },
  diet: { type: String, enum: ["veg", "jain", "eggetarian", "nonveg"], required: true },
  allergens: [String],
  budget: Number,
});

const tokenSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  tokenHash: { type: String, required: true, unique: true },
  type: { type: String, enum: ["web", "mcp"], required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

const restaurantSchema = new Schema({
  _id: String,
  name: String,
  city: { type: String, index: true },
  cuisine: String,
  description: String,
  lat: Number,
  lng: Number,
  rating: Number,
  openHours: String,
  isOpen: Boolean,
  priceBand: Number,
});

const dishSchema = new Schema({
  _id: String,
  restaurantId: { type: String, index: true },
  name: String,
  vegType: { type: String, enum: ["veg", "egg", "nonveg"] },
  jainFriendly: Boolean,
  spiceLevel: Number,
  allergens: [String],
  price: Number,
  prepMinutes: Number,
  rating: Number,
});

const cartSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    restaurantId: String,
    items: [{ _id: false, dishId: String, quantity: Number }],
    version: { type: Number, default: 0 },
  },
  { optimisticConcurrency: true },
);

const confirmationSchema = new Schema({
  _id: String,
  userId: { type: Schema.Types.ObjectId, required: true },
  cartVersion: Number,
  items: [line],
  total: Number,
  expiresAt: { type: Date, required: true },
  usedAt: Date,
});

const orderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    confirmationId: { type: String, required: true, unique: true },
    restaurantId: String,
    items: [line],
    total: Number,
    status: {
      type: String,
      enum: ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
      default: "PLACED",
    },
    history: [{ _id: false, status: String, at: Date }],
  },
  { timestamps: true },
);

export const User = mongoose.model("User", userSchema);
export const Token = mongoose.model("Token", tokenSchema);
export const Restaurant = mongoose.model("Restaurant", restaurantSchema);
export const Dish = mongoose.model("Dish", dishSchema);
export const Cart = mongoose.model("Cart", cartSchema);
export const Confirmation = mongoose.model("Confirmation", confirmationSchema);
export const Order = mongoose.model("Order", orderSchema);
export type UserDoc = InferSchemaType<typeof userSchema>;
/** A signed-in user as the services need it. */
export type AuthUser = UserDoc & { _id: mongoose.Types.ObjectId };
export type UserId = mongoose.Types.ObjectId;

/** Server-side chat history, so the client cannot forge earlier turns or a preview. */
const chatSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  messages: { type: [Schema.Types.Mixed], default: [] },
  constraints: { type: Schema.Types.Mixed },
  pendingConfirmationId: String,
});
export const Chat = mongoose.model("Chat", chatSchema);
