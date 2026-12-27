import mongoose from "mongoose";
import { tick } from "@twiggy/core";
import { createApp } from "./app";

await mongoose.connect(process.env.MONGODB_URI!);
const step = Number(process.env.ORDER_STEP_MS ?? 30_000);
setInterval(() => tick(step).catch(console.error), Math.min(step, 5000));
const port = Number(process.env.PORT ?? 4000);
createApp().listen(port, () => console.log(`Twiggy server on :${port}`));
