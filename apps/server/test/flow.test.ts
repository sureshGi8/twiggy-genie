import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Confirmation, Dish, Order, Restaurant, tick } from "@twiggy/core";
import { createApp } from "../src/app";

const uri = process.env.MONGODB_URI;
const opts = { skip: !uri && "set MONGODB_URI to a seeded TEST database" };
let base = "", http: any;

before(async () => {
  if (!uri) return;
  await mongoose.connect(uri);
  await Order.init();
  http = createApp().listen(0);
  base = `http://localhost:${http.address().port}`;
});
after(async () => { http?.close(); await mongoose.disconnect(); });

async function connect(profile: object) {
  const r = await fetch(`${base}/api/eval/token`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(profile),
  });
  const { token } = (await r.json()) as { token: string };
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  }));
  await client.listTools(); // makes the client validate output schemas
  return async (name: string, args: object = {}) => {
    const out: any = await client.callTool({ name, arguments: args as any });
    return out.isError ? { error: JSON.parse(out.content[0].text).code } : out.structuredContent;
  };
}
const veg = { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 100 };

async function pick(filter: object) {
  const open = await Restaurant.find({ city: "Bengaluru", isOpen: true }).distinct("_id");
  return (await Dish.findOne({ restaurantId: { $in: open }, ...filter }).orFail().lean()) as any;
}
const safe = { vegType: "veg", allergens: { $ne: "peanut" } };

test("search, order, reuse, track, isolation", opts, async () => {
  const me = await connect(veg), other = await connect(veg);
  const found = await me("search_restaurants", { maxPrice: 300 });
  assert.ok(found.restaurants.length);
  const dish = await pick(safe);
  assert.ok((await me("get_menu", { restaurantId: dish.restaurantId })).dishes.length);
  await me("add_to_cart", { dishId: dish._id, quantity: 1 });
  const p = await me("preview_order");
  assert.equal(p.warnings.length, 1);
  assert.equal((await other("place_order", { confirmationId: p.confirmationId })).error, "INVALID_CONFIRMATION");
  const both = await Promise.all([1, 2].map(() => me("place_order", { confirmationId: p.confirmationId })));
  assert.equal(both.filter((o) => o.orderId).length, 1, "exactly one of two parallel calls succeeds");
  const { orderId } = both.find((o) => o.orderId);
  assert.equal((await me("view_cart")).items.length, 0);
  assert.equal((await other("track_order", { orderId })).error, "NOT_FOUND");
  await tick(0);
  assert.equal((await me("track_order", { orderId })).status, "ACCEPTED");
  assert.equal((await me("cancel_order", { orderId })).status, "CANCELLED");
});

test("unsafe, closed, stale and expired are refused", opts, async () => {
  const me = await connect(veg);
  const peanut = await pick({ allergens: "peanut" });
  assert.equal((await me("add_to_cart", { dishId: peanut._id, quantity: 1 })).error, "UNSAFE_DISH");
  const closed = await Restaurant.findOne({ city: "Bengaluru", isOpen: false });
  if (closed) {
    const d: any = await Dish.findOne({ restaurantId: closed._id }).lean();
    assert.equal((await me("add_to_cart", { dishId: d._id, quantity: 1 })).error, "CLOSED");
  }
  const dish = await pick(safe);
  await me("add_to_cart", { dishId: dish._id, quantity: 1 });
  const first = await me("preview_order");
  await me("update_cart_item", { dishId: dish._id, quantity: 2 });
  assert.equal((await me("place_order", { confirmationId: first.confirmationId })).error, "STALE_CONFIRMATION");
  const second = await me("preview_order");
  await Confirmation.updateOne({ _id: second.confirmationId }, { expiresAt: new Date(0) });
  assert.equal((await me("place_order", { confirmationId: second.confirmationId })).error, "INVALID_CONFIRMATION");
  assert.equal((await me("place_order", { confirmationId: "made-up" })).error, "INVALID_CONFIRMATION");
});

test("above ₹2,000 needs the acknowledgement", opts, async () => {
  const me = await connect(veg);
  const dish = await pick(safe);
  await me("add_to_cart", { dishId: dish._id, quantity: 30 });
  const p = await me("preview_order");
  assert.equal(p.requiresHighValueAck, true);
  assert.equal((await me("place_order", { confirmationId: p.confirmationId })).error, "HIGH_VALUE");
  // The refused attempt must not have used up the confirmation.
  const ok = await me("place_order", { confirmationId: p.confirmationId, acknowledgeHighValue: true });
  assert.equal(ok.status, "PLACED");
});

test("signup, login and protected routes", opts, async () => {
  const post = (path: string, body: object) =>
    fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const creds = { email: `t${Date.now()}@example.com`, password: "password123" };
  assert.equal((await post("/api/auth/signup", { ...creds, diet: "veg", city: "Pune" })).status, 200);
  const login = await post("/api/auth/login", creds);
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await fetch(`${base}/api/me`, { headers: { cookie } })).status, 200);
  assert.equal((await fetch(`${base}/api/me`)).status, 401);
  assert.equal((await post("/mcp", {})).status, 401);
});
