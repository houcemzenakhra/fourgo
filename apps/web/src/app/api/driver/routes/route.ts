import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { jobs, routes as routesT } from "@fourgo/db";
import { haversineKm, placeById } from "@fourgo/core/geo";
import type { PostedRoute } from "@fourgo/core/types";
import { api, HttpError, parse, requireDriver } from "@/lib/server/http";
import { getRoute, insertRoute, listJobs, listRoutes, lockJob, notify, reserveRouteSpace, saveJob, uid, updateRoute } from "@/lib/server/repo";
import { jobView, setStatus } from "@/lib/server/engine";
import { transaction } from "@/lib/server/live";

async function matches(r: PostedRoute) {
  const open = await listJobs(and(eq(jobs.status, "open"), eq(jobs.mode, "flexible")), { limit: 200 });
  return Promise.all(open
    .filter((j) => haversineKm(r.from, j.pickup) < 50 && haversineKm(r.to, j.dropoff) < 60)
    .filter((j) => (j.windowEnd ?? Infinity) >= r.departAt - 3_600_000 && (j.windowStart ?? 0) <= r.departAt + 86_400_000)
    .filter((j) => (j.volumeM3 || 1) <= r.freeM3)
    .map((j) => jobView(j, null)));
}

export const GET = api(async () => {
  const { user } = await requireDriver();
  const routes = await listRoutes(and(eq(routesT.driverId, user.id), ne(routesT.status, "done")));
  return {
    routes: await Promise.all(routes.map(async (r) => ({
      ...r, matches: await matches(r), booked: await Promise.all((await listJobs(eq(jobs.routeId, r.id))).map((j) => jobView(j, null))),
    }))),
  };
});

const post = z.object({ from: z.string(), to: z.string(), departAt: z.number(), freeM3: z.number().positive().max(30) });
export const POST = api(async (req) => {
  const { user, driver } = await requireDriver();
  const b = await parse(req, post);
  const from = placeById(b.from);
  const to = placeById(b.to);
  if (!from || !to || from.city === to.city) throw new HttpError(400, "Pick two different cities");
  if (!(b.departAt > Date.now())) throw new HttpError(400, "Pick a departure time in the future");
  const free = Math.min(driver.capacityM3, Math.max(0.5, b.freeM3));
  const id = uid("r_");
  const s = (p: NonNullable<typeof from>) => ({ lat: p.lat, lng: p.lng, label: p.name, area: p.area, floor: 0, lift: true, city: p.city });
  await insertRoute({ id, driverId: user.id, from: s(from), to: s(to), departAt: b.departAt, freeM3: free, status: "open", createdAt: Date.now() });
  return { id };
});

const patch = z.object({ routeId: z.string(), jobId: z.string().optional(), close: z.boolean().optional() });
export const PATCH = api(async (req) => {
  const { user, driver } = await requireDriver();
  const b = await parse(req, patch);
  const r = await getRoute(b.routeId);
  if (!r || r.driverId !== user.id) throw new HttpError(404, "Route not found");
  if (b.close) {
    await updateRoute(r.id, { status: "done" });
    return { ok: true };
  }
  await transaction(async (t) => {
    const job = await lockJob(String(b.jobId), t);
    if (!job || job.status !== "open" || job.driverId) throw new HttpError(409, "This job was just taken");
    if (!(await reserveRouteSpace(r.id, job.volumeM3 || 1, t))) throw new HttpError(400, "Not enough free space on this route");
    job.driverId = user.id;
    job.routeId = r.id;
    job.scheduledAt = Math.max(r.departAt, job.windowStart ?? 0);
    setStatus(job, "assigned", `Added to route ${r.from.city} → ${r.to.city}`);
    await saveJob(job, t);
    await notify(job.customerId, "Matched with a van heading your way", `${driver.name} leaves ${r.from.city} on ${new Date(job.scheduledAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}.`, `/app/track/${job.id}`, t);
  });
  return { ok: true };
});
