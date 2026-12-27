import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { Dish, Order, Restaurant } from "@twiggy/core";
import { createApp } from "../src/app";

const uri = process.env.MONGODB_URI;
const opts = { skip: !uri && "set MONGODB_URI to a seeded TEST database" };
let script: any[] = [], offered: string[] = [], base = "", http: any;

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } };
/** A scripted stand-in for Claude: each step is a tool call or a text reply. */
const model = new MockLanguageModelV4({
  doStream: async ({ tools }: any) => {
    offered = tools.map((t: any) => t.name);
    const step = script.shift() ?? { text: "ok" };
    const chunks: any[] = step.tool
      ? [{ type: "tool-call", toolCallId: `c${Math.random()}`, toolName: step.tool, input: JSON.stringify(step.input ?? {}) }]
      : [{ type: "text-start", id: "1" }, { type: "text-delta", id: "1", delta: step.text }, { type: "text-end", id: "1" }];
    chunks.push({ type: "finish", usage, finishReason: { unified: step.tool ? "tool-calls" : "stop", raw: undefined } });
    return { stream: simulateReadableStream({ chunks }) };
  },
});

before(async () => {
  if (!uri) return;
  await mongoose.connect(uri);
  await Order.init();
  http = createApp(() => model).listen(0);
  base = `http://127.0.0.1:${http.address().port}`;
});
after(async () => { http?.close(); await mongoose.disconnect(); });

async function session() {
  const post = (path: string, body: object, headers: object = {}) =>
    fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const { token } = (await (await post("/api/eval/token", { diet: "veg", allergens: [], city: "Pune" })).json()) as any;
  const auth = { authorization: `Bearer ${token}` };
  return {
    confirm: (body: object) => post("/api/genie/confirm", body, auth),
    async say(message: string, steps: any[]) {
      script = steps;
      const text = await (await post("/api/genie/chat", { message }, auth)).text();
      return text.split("\n\n").filter(Boolean).map((l) => JSON.parse(l.slice(6)));
    },
  };
}

async function dish(filter: object) {
  const open = await Restaurant.find({ city: "Pune", isOpen: true }).distinct("_id");
  return (await Dish.findOne({ restaurantId: { $in: open }, vegType: "veg", ...filter }).orFail().lean()) as any;
}

test("preview then button places the order; the model cannot", opts, async () => {
  const s = await session();
  const d = await dish({ allergens: [] });
  const events = await s.say("one please", [
    { tool: "add_to_cart", input: { dishId: d._id, quantity: 1 } }, { tool: "preview_order" }, { text: "Press Confirm." },
  ]);
  assert.ok(!offered.includes("place_order"));
  const preview = events.find((e) => e.type === "preview" && e.preview).preview;
  assert.equal(await Order.countDocuments({ confirmationId: preview.confirmationId }), 0);
  const res = await s.confirm({ confirmationId: preview.confirmationId });
  assert.equal(res.status, 200);
  assert.equal((await s.confirm({ confirmationId: preview.confirmationId })).status, 409);
});

test("an allergen stated only in chat blocks the dish", opts, async () => {
  const s = await session();
  const d = await dish({ allergens: "peanut" });
  const events = await s.say("no peanuts", [{ tool: "add_to_cart", input: { dishId: d._id, quantity: 1 } }]);
  assert.equal(events.find((e) => e.type === "tool-result").output.error.code, "CHAT_LIMIT");
});

test("a stated total limit holds on later turns", opts, async () => {
  const s = await session();
  const d = await dish({ price: { $gt: 150 } });
  await s.say("keep it under 150", []);
  const events = await s.say("add it", [{ tool: "add_to_cart", input: { dishId: d._id, quantity: 1 } }]);
  assert.equal(events.find((e) => e.type === "tool-result").output.error.code, "CHAT_LIMIT");
});

test("history with an argument-less tool call survives the next turn", opts, async () => {
  const s = await session();
  await s.say("show my cart", [{ tool: "view_cart" }, { text: "It is empty." }]);
  const events = await s.say("thanks", [{ text: "Welcome." }]);
  assert.deepEqual(events.filter((e) => e.type === "error"), []);
});

test("an empty search explains that results were filtered", opts, async () => {
  const s = await session();
  const events = await s.say("no soy", [{ tool: "search_restaurants", input: { query: "zzzz" } }]);
  assert.match(events.find((e) => e.type === "tool-result").output.note, /filtered/);
});
