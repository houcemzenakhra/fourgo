import { eq } from "drizzle-orm";
import { z } from "zod";
import { jobs } from "@fourgo/db";
import { stop } from "@fourgo/core/contract";
import { PROMOS } from "@fourgo/core/pricing";
import { rateLimit } from "@fourgo/services/redis";
import { api, HttpError, parse, requireUser } from "@/lib/server/http";
import { createJob, jobView } from "@/lib/server/engine";
import { getDriver, getRoute, listJobs, reserveRouteSpace } from "@/lib/server/repo";
import { transaction } from "@/lib/server/live";
import { startCheckout } from "@/lib/server/payments";

const schema = z.object({
  mode: z.enum(["now", "scheduled", "flexible"]),
  vanSize: z.enum(["S", "M", "L"]),
  helpers: z.number().int().min(0).max(2),
  category: z.string().max(40),
  items: z.array(z.object({ id: z.string().max(30), label: z.string().max(60), qty: z.number().int().min(1).max(200), m3: z.number().min(0).max(10) })).max(50),
  photos: z.array(z.string().max(2048)).max(8),
  pickup: stop, dropoff: stop, stops: z.array(stop).max(5),
  scheduledAt: z.number().nullable(), windowStart: z.number().nullable(), windowEnd: z.number().nullable(),
  payment: z.enum(["cash", "card", "wallet"]),
  cardMethod: z.enum(["edahabia", "cib"]).default("edahabia"),
  promo: z.string().max(20).nullable(),
  shared: z.boolean().default(false),
  volumeM3: z.number().min(0).max(30).default(0),
  routeId: z.string().nullable().optional(),
});

export const GET = api(async () => {
  const u = await requireUser();
  const list = u.role === "admin" ? await listJobs(undefined, { limit: 100 }) : await listJobs(eq(jobs.customerId, u.id), { limit: 100 });
  return { jobs: await Promise.all(list.map((j) => jobView(j, u.id))) };
});

export const POST = api(async (req) => {
  const u = await requireUser(["customer", "admin"]);
  if (!(await rateLimit(`book:${u.id}`, 10, 3600))) throw new HttpError(429, "You've made a lot of bookings in the last hour. Contact support if you need more.");
  const b = await parse(req, schema);
  const now = Date.now();
  if (b.mode === "scheduled" && (!b.scheduledAt || b.scheduledAt < now + 20 * 60_000)) throw new HttpError(400, "Pick a time at least 30 minutes from now");
  if (b.mode === "scheduled" && b.scheduledAt! > now + 14 * 86_400_000) throw new HttpError(400, "You can schedule up to 14 days ahead");
  if (b.mode === "flexible" && (!b.windowStart || !b.windowEnd || b.windowEnd <= b.windowStart)) throw new HttpError(400, "Pick a pickup window");
  if (b.promo && !PROMOS[b.promo.toUpperCase()]) throw new HttpError(400, "This promo code isn't valid");
  if (b.payment === "wallet" && u.wallet <= 0) throw new HttpError(400, "Your wallet is empty. Top up or pay by cash or card.");

  const promo = b.promo ? b.promo.toUpperCase() : null;
  let job;
  if (b.routeId) {
    // Booking space on a van that already posted the trip: reserve space and assign in one transaction.
    const r = await getRoute(b.routeId);
    if (!r || r.status !== "open") throw new HttpError(409, "This van is no longer available on that route");
    const d = await getDriver(r.driverId);
    job = await transaction(async (t) => {
      if (!(await reserveRouteSpace(r.id, b.volumeM3 || 1, t))) throw new HttpError(400, `Only ${r.freeM3} m³ left on this van`);
      return createJob({ ...b, mode: "flexible", customerId: u.id, promo, driverId: d?.userId ?? null, routeId: r.id, windowStart: r.departAt, windowEnd: r.departAt + 86_400_000, scheduledAt: r.departAt }, t);
    });
  } else {
    job = await createJob({ ...b, customerId: u.id, promo, driverId: null, routeId: null });
  }
  const checkout = b.payment === "card" ? await startCheckout(job, u, b.cardMethod, req) : null;
  return { job: await jobView(job, u.id), checkoutUrl: checkout?.checkoutUrl ?? null };
});
