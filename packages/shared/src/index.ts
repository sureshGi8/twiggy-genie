import { z } from "zod";

export const Diet = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export const Allergen = z.enum(["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"]);
export const VegType = z.enum(["veg", "egg", "nonveg"]);

export const Profile = z.object({
  diet: Diet,
  allergens: z.array(Allergen).default([]),
  city: z.string().min(1),
  budget: z.number().positive().optional(),
});

export const SearchInput = z.object({
  query: z.string().max(80).optional().describe("Matches dish or restaurant name"),
  cuisine: z.string().max(40).optional(),
  vegOnly: z.boolean().optional(),
  maxPrice: z.number().positive().optional(),
  minRating: z.number().min(0).max(5).optional(),
  minSpice: z.number().int().min(0).max(5).optional(),
  maxEtaMinutes: z.number().positive().optional(),
  excludeAllergens: z.array(Allergen).optional(),
});

export const AddToCartInput = z.object({
  dishId: z.string(),
  quantity: z.number().int().min(1).max(50),
});

export type Diet = z.infer<typeof Diet>;
export type Allergen = z.infer<typeof Allergen>;
export type VegType = z.infer<typeof VegType>;
export type Profile = z.infer<typeof Profile>;
export type SearchInput = z.infer<typeof SearchInput>;
export type AddToCartInput = z.infer<typeof AddToCartInput>;

export const UpdateCartItemInput = z.object({
  dishId: z.string(),
  quantity: z.number().int().min(0).max(50).describe("New quantity; 0 removes the item"),
});
export const PlaceOrderInput = z.object({
  confirmationId: z.string().min(1).describe("Id returned by preview_order"),
  acknowledgeHighValue: z.boolean().optional()
    .describe("Required above ₹2,000. Set only after the user explicitly agrees to the amount."),
});
export const OrderIdInput = z.object({ orderId: z.string() });

export const Credentials = z.object({ email: z.string().email(), password: z.string().min(8).max(128) });
export const ProfileUpdate = Profile.partial().extend({
  address: z.string().max(200).optional(),
  location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
});
export const SignupInput = Credentials.merge(Profile).merge(ProfileUpdate.pick({ address: true, location: true }));

const Line = z.object({ dishId: z.string(), name: z.string(), price: z.number(), quantity: z.number() });

export const SearchOutput = z.object({
  restaurants: z.array(z.object({
    restaurantId: z.string(), name: z.string(), cuisine: z.string(), rating: z.number(),
    dishes: z.array(z.object({
      dishId: z.string(), name: z.string(), price: z.number(), spiceLevel: z.number(),
      rating: z.number(), etaMinutes: z.number(),
    })),
  })),
});
export const MenuOutput = z.object({
  restaurantId: z.string(), name: z.string(), acceptingOrders: z.boolean(),
  dishes: z.array(z.object({
    dishId: z.string(), name: z.string(), price: z.number(), spiceLevel: z.number(),
    etaMinutes: z.number(), blockedReasons: z.array(z.string()),
  })),
});
export const CartOutput = z.object({
  restaurantId: z.string().nullable(), items: z.array(Line), total: z.number(), version: z.number(),
});
export const PreviewOutput = z.object({
  confirmationId: z.string(), items: z.array(Line), total: z.number(), etaMinutes: z.number(),
  deliveryAddress: z.string(), requiresHighValueAck: z.boolean(), warnings: z.array(z.string()),
  expiresAt: z.string(),
});
export const OrderOutput = z.object({
  orderId: z.string(), status: z.string(), items: z.array(Line), total: z.number(),
  history: z.array(z.object({ status: z.string(), at: z.string() })),
});
