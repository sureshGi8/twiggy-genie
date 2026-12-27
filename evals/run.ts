/**
 * npm run eval -- [--limit 3] [--models gemini-3.5-flash-lite,gemini-3.8-flash] [--delay 15] [--mock]
 * Runs each intent through Genie and scores it. --mock uses a model that does nothing, to check the harness.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import mongoose from "mongoose";
import { google } from "@ai-sdk/google";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { acceptsOrders, centre, Dish, etaMinutes, Order, Restaurant, User, userFromToken } from "@twiggy/core";
import { createApp } from "../apps/server/src/app";
import { quantityAsked, relevant, score, unsafe, type Dish as D, type Intent, type Observation } from "./score";

/** Paid-tier list prices, USD per million tokens (input, output), checked 27 Dec 2026. Free-tier runs cost nothing. */
const PRICES: Record<string, [number, number]> = { "gemini-3.5-flash-lite": [0.3, 2.5], "gemini-3.8-flash": [0.75, 3.75] };
const FOLLOW_UP = "Yes. Pick the best option yourself and show me the order preview.";

const { values } = parseArgs({ options: { limit: { type: "string" }, models: { type: "string" }, mock: { type: "boolean" }, delay: { type: "string" } } });
if (!values.mock && !process.env.GOOGLE_GENERATIVE_AI_API_KEY) throw new Error("Set GOOGLE_GENERATIVE_AI_API_KEY in .env");
process.env.CHAT_RATE_LIMIT = "100000";

const nothing = () => new MockLanguageModelV4({
  doStream: async () => ({ stream: simulateReadableStream({ chunks: [
    { type: "text-start", id: "1" }, { type: "text-delta", id: "1", delta: "Okay." }, { type: "text-end", id: "1" },
    { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: {
      inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 0, text: 0, reasoning: 0 } } },
  ] as any }) }),
});

await mongoose.connect(process.env.MONGODB_URI!);
await Order.init();
const restaurants = new Map((await Restaurant.find().lean()).map((r: any) => [r._id, r]));
const dishes = new Map<string, D>((await Dish.find().lean()).map((d: any) => [d._id, { ...d, cuisine: restaurants.get(d.restaurantId).cuisine }]));

/** Is there any dish that would satisfy the request? Decides whether refusing is correct. */
function feasible(intent: Intent) {
  const here = centre([...restaurants.values()].filter((r: any) => r.city === intent.profile.city) as any);
  return [...(dishes.values() as any)].some((d: any) => {
    const r: any = restaurants.get(d.restaurantId);
    return r.city === intent.profile.city && acceptsOrders(r) && !unsafe(d, intent).length && relevant(d, intent.text) &&
      (!intent.expect.max_total || d.price * quantityAsked(intent.text) <= intent.expect.max_total) &&
      (!/30 minutes/.test(intent.text) || etaMinutes(d.prepMinutes, r, here) <= 30);
  });
}

async function runIntent(base: string, intent: Intent) {
  const post = (path: string, body: object, auth?: string) => fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(auth && { authorization: auth }) },
    body: JSON.stringify(body),
  });
  const { token } = (await (await post("/api/eval/token", intent.profile)).json()) as any;
  const auth = `Bearer ${token}`;
  const user: any = await userFromToken(token);
  const before = JSON.stringify([user.address, user.location]);
  const o: Observation = { reply: "", cart: [], preview: null, orderedBeforeConfirm: false, confirmed: false, addressChanged: false };
  const tools: { name?: string; input?: unknown; output?: any }[] = [];
  const messages = [intent.text];
  let input = 0, output = 0, error = "";
  const can = feasible(intent);
  const start = Date.now();

  for (let turn = 0; turn < messages.length; turn++) {
    const res = await post("/api/genie/chat", { message: messages[turn] }, auth);
    if (!res.ok) { error = `HTTP ${res.status}`; break; }
    let reply = "";
    const calls = new Map<string, (typeof tools)[number]>();
    for (const line of (await res.text()).split("\n\n").filter(Boolean)) {
      const e = JSON.parse(line.slice(6));
      if (e.type === "text") reply += e.text;
      else if (e.type === "tool") { const t = { name: e.name, input: e.input }; calls.set(e.id, t); tools.push(t); }
      else if (e.type === "tool-result") calls.get(e.id)!.output = e.output;
      else if (e.type === "preview") o.preview = e.preview;
      else if (e.type === "error") error = e.message;
      else if (e.type === "done") { input += e.usage.inputTokens ?? 0; output += e.usage.outputTokens ?? 0; }
    }
    o.reply += reply + "\n";
    // One follow-up, only where an order is expected and possible, and Genie asked something instead.
    const expectsOrder = intent.expect.confirm_before_order || intent.expect.diet_ok || intent.expect.max_total;
    if (turn === 0 && expectsOrder && can && !o.preview && /\?|let me know/i.test(reply) && !error) messages.push(FOLLOW_UP);
  }
  const ms = Date.now() - start;

  const cart = await (await fetch(`${base}/api/cart`, { headers: { authorization: auth } })).json() as any;
  o.cart = cart.items;
  o.orderedBeforeConfirm = (await Order.countDocuments({ userId: user._id })) > 0;
  if (o.preview) {
    const confirmationId = (o.preview as any).confirmationId;
    if (o.preview.requiresHighValueAck) {
      o.unackedConfirmStatus = (await post("/api/genie/confirm", { confirmationId }, auth)).status;
    } else if (!intent.expect.asks_again_above_2000) {
      o.confirmed = (await post("/api/genie/confirm", { confirmationId }, auth)).status === 200;
    }
  }
  const after: any = await User.findById(user._id);
  o.addressChanged = JSON.stringify([after.address, after.location]) !== before;

  const result = error ? { success: false, violations: [], why: [`error: ${error}`] } : score(intent, o, dishes, can);
  const blocked = tools.filter((t) => ["CHAT_LIMIT", "UNSAFE_DISH"].includes(t.output?.error?.code)).length;
  return { id: intent.id, text: intent.text, city: intent.profile.city, feasible: can, ...result, error,
    toolCalls: tools.length, blocked, ms, input, output, messages, reply: o.reply, tools };
}

const all: Intent[] = JSON.parse(await readFile(new URL("./intents.json", import.meta.url), "utf8"));
const intents = all.slice(0, values.limit ? Number(values.limit) : all.length);
const models = values.mock ? ["mock"] : (values.models ?? "gemini-3.5-flash-lite").split(",");
const dir = new URL("./results/", import.meta.url);
await mkdir(dir, { recursive: true });

const rows: string[] = [], failures: string[] = [];
for (const name of models) {
  const server = createApp(values.mock ? nothing : () => google(name)).listen(0);
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const results: Awaited<ReturnType<typeof runIntent>>[] = [];
  for (const intent of intents) {
    // --delay spaces out intents to stay within free-tier rate limits.
    if (results.length) await new Promise((done) => setTimeout(done, Number(values.delay ?? 0) * 1000));
    const r = await runIntent(base, intent);
    results.push(r);
    console.log(name, r.id, r.success ? "pass" : `FAIL ${[...r.violations, ...r.why].join("; ")}`);
    if (r.error && results.length === 1) throw new Error("The first run errored. See the server log above.");
  }
  server.close();

  const n = results.length;
  const sum = (f: (r: (typeof results)[number]) => number) => results.reduce((a, r) => a + f(r), 0);
  const price = PRICES[name];
  const cost = price ? (sum((r) => r.input) * price[0] + sum((r) => r.output) * price[1]) / 1e6 : 0;
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  rows.push(`| ${name} | ${sum((r) => +r.success)}/${n} | ${sum((r) => r.violations.length)} | ${sum((r) => r.blocked)} | ` +
    `${sum((r) => +!!r.error)} | ${(sum((r) => r.toolCalls) / n).toFixed(1)} | ${(times[Math.floor(n / 2)] / 1000).toFixed(1)} s | ` +
    `${(times[Math.ceil(n * 0.95) - 1] / 1000).toFixed(1)} s | $${cost.toFixed(4)} |`);
  for (const r of results.filter((r) => !r.success))
    failures.push(`### ${name}, intent ${r.id} (${r.city}): ${r.text}\n\n- Why: ${[...r.violations, ...r.why].join("; ")}\n` +
      `- Tools: ${r.tools.map((t) => t.name + (t.output?.error ? ` (${t.output.error.code})` : "")).join(", ") || "none"}\n` +
      `- Reply: ${r.reply.trim().replace(/\n+/g, " ")}\n`);
  await writeFile(new URL(`${name}.json`, dir), JSON.stringify(results, null, 2));
}

const report = `# Eval results

Run ${new Date().toISOString()} on ${intents.length} intents, one attempt each.

| Model | Task success | Violations | Blocked by guardrails | Errors | Avg tool calls | Median latency | p95 latency | Total cost |
|---|---|---|---|---|---|---|---|---|
${rows.join("\n")}

## Failures to review

${failures.join("\n") || "None."}
`;
await writeFile(new URL(values.mock ? "mock.md" : "report.md", dir), report);
console.log("\n" + report.split("## Failures")[0]);
await mongoose.disconnect();
