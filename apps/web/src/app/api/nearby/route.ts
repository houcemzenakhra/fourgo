import { and, eq, sql } from "drizzle-orm";
import { drivers } from "@fourgo/db";
import { cached } from "@fourgo/services/redis";
import { listDrivers } from "@/lib/server/repo";
import { api } from "@/lib/server/http";

/** Public: online vans near a point. Positions rounded to ~200 m and ids shortened for privacy; cached 5 s. */
export const GET = api(async (req: Request) => {
  const url = new URL(req.url);
  const lat = Math.round(Number(url.searchParams.get("lat") ?? 36.7538) * 100) / 100;
  const lng = Math.round(Number(url.searchParams.get("lng") ?? 3.0588) * 100) / 100;
  return cached(`nearby:${lat},${lng}`, 5, async () => {
    const p = sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)`;
    const list = await listDrivers(and(eq(drivers.status, "approved"), eq(drivers.online, true), sql`ST_DWithin(${drivers.location}::geography, ${p}::geography, 25000)`));
    const vans = list
      .map((d) => ({ id: d.userId.slice(-6), lat: Math.round(d.lat * 500) / 500, lng: Math.round(d.lng * 500) / 500, heading: Math.round(d.heading), size: d.vanSize, km: Math.hypot((d.lat - lat) * 111, (d.lng - lng) * 89) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 25);
    const etaMin = vans.length ? Math.max(3, Math.round(vans[0].km * 2.6 + 2)) : null;
    return { vans, etaMin };
  });
});
