import mongoose from "mongoose";
import { Dish, Restaurant } from "../packages/core/src";
import restaurants from "./restaurants.json";
import dishes from "./dishes.json";

await mongoose.connect(process.env.MONGODB_URI!);
await Restaurant.bulkWrite(
  restaurants.map(({ id, open_hours, is_open, price_band, ...r }) => ({
    replaceOne: {
      filter: { _id: id },
      replacement: { ...r, openHours: open_hours, isOpen: is_open, priceBand: price_band },
      upsert: true,
    },
  })),
);
await Dish.bulkWrite(
  dishes.map(({ id, restaurant_id, veg_type, jain_friendly, spice_level, prep_minutes, ...d }) => ({
    replaceOne: {
      filter: { _id: id },
      replacement: {
        ...d,
        restaurantId: restaurant_id,
        vegType: veg_type as "veg" | "egg" | "nonveg",
        jainFriendly: jain_friendly,
        spiceLevel: spice_level,
        prepMinutes: prep_minutes,
      },
      upsert: true,
    },
  })),
);
console.log(`Seeded ${restaurants.length} restaurants and ${dishes.length} dishes`);
await mongoose.disconnect();
