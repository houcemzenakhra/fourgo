import { z } from "zod";
import { stop } from "@fourgo/core/contract";
import { quote } from "@fourgo/core/pricing";
import type { VanSize } from "@fourgo/core/types";
import { route } from "@fourgo/services/routing";
import { rateLimit } from "@fourgo/services/redis";
import { api, clientIp, HttpError, parse } from "@/lib/server/http";
import { getSettings } from "@/lib/server/repo";

const point = stop.partial({ label: true }).extend({ label: z.string().default("") });
const schema = z.object({
  pickup: point, dropoff: point, stops: z.array(point).max(5).default([]),
  helpers: z.number().int().min(0).max(2).default(0),
  mode: z.enum(["now", "scheduled", "flexible"]).default("now"),
  windowDays: z.number().min(0).max(14).optional(),
  shared: z.boolean().optional(), volumeM3: z.number().min(0).max(30).optional(),
  promo: z.string().max(20).nullable().optional(),
  vanSize: z.enum(["S", "M", "L"]).optional(),
});

/** Prices for every van size on the measured road route, plus the flexible-date prices. */
export const POST = api(async (req) => {
  if (!(await rateLimit(`quote:${await clientIp()}`, 60, 60))) throw new HttpError(429, "Too many requests. Slow down a little.");
  const b = await parse(req, schema);
  const s = await getSettings();
  const r = await route([b.pickup, ...b.stops, b.dropoff]);
  const sizes: VanSize[] = ["S", "M", "L"];
  const base = { ...b, route: r, vanSize: b.vanSize ?? "M" };
  const quotes = Object.fromEntries(sizes.map((v) => [v, quote({ ...base, vanSize: v }, s)]));
  const flexible = quote({ ...base, mode: "flexible", windowDays: 2 }, s);
  const flexibleWide = quote({ ...base, mode: "flexible", windowDays: 4 }, s);
  return { quotes, flexible, flexibleWide, route: { km: r.km, minutes: r.minutes, line: r.line, provider: r.provider }, lockedUntil: Date.now() + 10 * 60_000, freeWaitMin: s.freeWaitMin, rateCards: s.rateCards };
});
