import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import { ZodError } from "zod";
import * as s from "@twiggy/shared";
import * as core from "@twiggy/core";
import type { LanguageModel } from "ai";
import { handleMcp } from "./mcp";
import { chatHandler, confirmHandler, defaultModel, resetHandler, trackHandler } from "./genie";

const STATUS: Record<string, number> = { NOT_FOUND: 404, BAD_LOGIN: 401, UNKNOWN_CITY: 400 };

const readToken = (req: Request) =>
  req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1] ??
  req.headers.cookie?.match(/(?:^|;\s*)session=([^;]+)/)?.[1];

/** Keyed by IP unless told otherwise. Behind the Vercel proxy, web users share IPs. */
function rateLimit(max: number, key = (req: Request, _res: Response) => req.ip!) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, res: Response, next: () => void) => {
    const now = Date.now();
    const id = key(req, res);
    let h = hits.get(id);
    if (!h || h.reset < now) hits.set(id, (h = { n: 0, reset: now + 60_000 }));
    if (++h.n > max) return void res.status(429).json({ error: "Too many requests" });
    next();
  };
}

const profile = (u: any) => ({
  email: u.email, address: u.address, location: u.location, city: u.city,
  diet: u.diet, allergens: u.allergens, budget: u.budget,
});

export function createApp(model: () => LanguageModel = defaultModel) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "100kb" }));

  app.all("/mcp", (req, res, next) => {
    if (req.method !== "POST") return void res.status(405).set("Allow", "POST").end();
    handleMcp(req, res).catch(next);
  });

  const startSession = async (res: Response, user: any) => {
    res.cookie("session", await core.issueToken(user._id, "web"), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.json(profile(user));
  };
  const limit = rateLimit(20, (req) => `${req.ip} ${String(req.body?.email).toLowerCase()}`);
  app.post("/api/auth/signup", limit, async (req, res) =>
    startSession(res, await core.createUser(s.SignupInput.parse(req.body))));
  app.post("/api/auth/login", limit, async (req, res) => {
    const { email, password } = s.Credentials.parse(req.body);
    await startSession(res, await core.login(email, password));
  });
  app.post("/api/auth/logout", async (req, res) => {
    const token = readToken(req);
    if (token) await core.revokeToken(token);
    res.clearCookie("session").status(204).end();
  });
  // Higher limit: an eval run creates many users quickly.
  app.post("/api/eval/token", rateLimit(120), async (req, res) =>
    void res.json({ token: await core.createEvalToken(s.Profile.parse(req.body)) }));

  app.use("/api", async (req, res, next) => {
    const token = readToken(req);
    const user = token ? await core.userFromToken(token) : null;
    if (!user) return void res.status(401).json({ error: "Sign in first" });
    res.locals.user = user;
    next();
  });
  const me = (res: Response) => res.locals.user;

  app.get("/api/me", (_req, res) => void res.json(profile(me(res))));
  app.put("/api/me", async (req, res) => {
    const update: any = s.ProfileUpdate.parse(req.body);
    // ProfileUpdate inherits a default of [] for allergens; never erase them silently.
    if (!("allergens" in req.body)) delete update.allergens;
    if (update.city) {
      const place = await core.cityLocation(update.city);
      update.city = place.city;
      update.location ??= place.location;
    }
    me(res).set(update);
    await me(res).save();
    res.json(profile(me(res)));
  });
  app.post("/api/tokens", async (_req, res) =>
    void res.json({ token: await core.issueToken(me(res)._id, "mcp") }));

  app.get("/api/restaurants", async (req, res) => {
    const q = req.query as Record<string, string>;
    const num = (k: string) => (q[k] === undefined ? undefined : Number(q[k]));
    const input = s.SearchInput.parse({
      query: q.query, cuisine: q.cuisine, vegOnly: q.vegOnly === "true",
      maxPrice: num("maxPrice"), minRating: num("minRating"), minSpice: num("minSpice"),
      maxEtaMinutes: num("maxEtaMinutes"),
    });
    res.json(await core.searchRestaurants(me(res), input));
  });
  app.get("/api/restaurants/:id/menu", async (req, res) =>
    void res.json(await core.getMenu(me(res), String(req.params.id))));
  app.get("/api/cart", async (_req, res) => void res.json(await core.viewCart(me(res))));
  app.post("/api/cart/items", async (req, res) =>
    void res.json(await core.addToCart(me(res), s.AddToCartInput.parse(req.body))));
  app.patch("/api/cart/items/:dishId", async (req, res) =>
    void res.json(await core.updateCartItem(me(res),
      s.UpdateCartItemInput.parse({ ...req.body, dishId: req.params.dishId }))));
  app.post("/api/orders/preview", async (_req, res) => void res.json(await core.previewOrder(me(res)._id)));
  app.post("/api/orders", async (req, res) =>
    void res.json(await core.placeOrder(me(res)._id, s.PlaceOrderInput.parse(req.body))));
  app.get("/api/orders", async (_req, res) => void res.json(await core.listOrders(me(res)._id)));
  app.get("/api/orders/:id", async (req, res) =>
    void res.json(await core.trackOrder(me(res)._id, String(req.params.id))));
  app.post("/api/orders/:id/cancel", async (req, res) =>
    void res.json(await core.cancelOrder(me(res)._id, String(req.params.id))));

  app.post("/api/genie/chat", rateLimit(Number(process.env.CHAT_RATE_LIMIT ?? 20), (_req, res) => String(res.locals.user._id)),
    chatHandler(model));
  app.post("/api/genie/confirm", confirmHandler);
  app.delete("/api/genie", resetHandler);
  app.get("/api/orders/:id/stream", trackHandler);

  const onError: ErrorRequestHandler = (e, _req, res, _next) => {
    if (e instanceof ZodError) return void res.status(400).json({ error: "Invalid input", issues: e.issues });
    if (e instanceof core.DomainError)
      return void res.status(STATUS[e.code] ?? 409).json({ code: e.code, error: e.message });
    if (e.status === 400) return void res.status(400).json({ error: "Invalid JSON" });
    console.error(e);
    res.status(500).json({ error: "Something went wrong" });
  };
  app.use(onError);
  return app;
}
