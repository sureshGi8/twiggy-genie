import { createHash, randomBytes, randomUUID } from "node:crypto";
import argon2 from "argon2";
import type { Diet } from "@twiggy/shared";
import { Restaurant, Token, User, type UserId } from "./models";
import { centre, type Point } from "./delivery";
import { DomainError } from "./errors";

const DAY = 24 * 60 * 60 * 1000;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function issueToken(userId: UserId, type: "web" | "mcp", ttlMs?: number) {
  const token = randomBytes(32).toString("base64url");
  const days = type === "web" ? 7 : 30;
  await Token.create({ userId, type, tokenHash: hash(token), expiresAt: new Date(Date.now() + (ttlMs ?? days * DAY)) });
  return token;
}

export async function userFromToken(token: string) {
  const row = await Token.findOne({ tokenHash: hash(token), expiresAt: { $gt: new Date() } });
  return row ? User.findById(row.userId) : null;
}

export const revokeToken = (token: string) => Token.deleteOne({ tokenHash: hash(token) });

export async function cityLocation(city: string): Promise<{ city: string; location: Point }> {
  const all = await Restaurant.find().lean();
  const inCity = all.filter((r: any) => r.city.toLowerCase() === city.toLowerCase()) as any[];
  if (!inCity.length) {
    const cities = [...new Set(all.map((r: any) => r.city))].join(", ");
    throw new DomainError("UNKNOWN_CITY", `We deliver only in: ${cities}`);
  }
  return { city: inCity[0].city, location: centre(inCity) };
}

export async function createUser(input: {
  city: string; diet: Diet; allergens: string[]; budget?: number;
  email?: string; password?: string; address?: string; location?: Point;
}) {
  const { password, city, location, ...rest } = input;
  const place = await cityLocation(city);
  try {
    return await User.create({
      ...rest,
      city: place.city,
      location: location ?? place.location,
      passwordHash: password ? await argon2.hash(password) : undefined,
    });
  } catch (e: any) {
    if (e.code === 11000) throw new DomainError("EMAIL_TAKEN", "Email is already registered");
    throw e;
  }
}

export async function login(email: string, password: string) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user?.passwordHash || !(await argon2.verify(user.passwordHash, password)))
    throw new DomainError("BAD_LOGIN", "Wrong email or password");
  return user;
}

/** Fresh, password-less user for the automated tests. */
export async function createEvalToken(profile: Parameters<typeof createUser>[0]) {
  const user = await createUser({ ...profile, email: `eval-${randomUUID()}@eval.invalid` });
  return issueToken(user._id, "mcp");
}
