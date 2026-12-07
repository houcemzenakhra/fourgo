import { and, eq, gte, inArray } from "drizzle-orm";
import { jobs } from "@fourgo/db";
import { haversineKm, roadKm } from "@fourgo/core/geo";
import { ACTIVE_STATUSES } from "@fourgo/core/types";
import { api, requireDriver } from "@/lib/server/http";
import { jobView } from "@/lib/server/engine";
import { getSettings, listJobs, listNotifications } from "@/lib/server/repo";

/** Everything the driver home screen needs in one call. Live changes arrive over the WebSocket. */
export const GET = api(async () => {
  const { user, driver } = await requireDriver();
  const now = Date.now();
  const [offerJob] = await listJobs(and(eq(jobs.status, "searching"), eq(jobs.offerDriverId, user.id)), { limit: 1 });
  const offer = offerJob && offerJob.offer && offerJob.offer.expiresAt > now ? offerJob : null;
  const [active] = await listJobs(and(eq(jobs.driverId, user.id), inArray(jobs.status, ACTIVE_STATUSES)), { limit: 1 });
  const assigned = await listJobs(and(eq(jobs.driverId, user.id), eq(jobs.status, "assigned")), { order: "scheduled" });
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const today = await listJobs(and(eq(jobs.driverId, user.id), eq(jobs.status, "completed"), gte(jobs.updatedAt, dayStart.getTime())));
  const anchor = active?.dropoff ?? null;
  const returnLoads = anchor
    ? (await Promise.all((await listJobs(and(eq(jobs.status, "open"), eq(jobs.mode, "flexible")), { limit: 200 }))
        .filter((j) => haversineKm(anchor, j.pickup) < 60)
        .map(async (j) => ({ ...(await jobView(j, null)), deadheadKm: roadKm(anchor, j.pickup) }))))
        .sort((a, b) => b.price.driverNet - a.price.driverNet)
        .slice(0, 4)
    : [];
  const s = await getSettings();
  return {
    driver, user,
    offer: offer ? { ...(await jobView(offer, null)), expiresAt: offer.offer!.expiresAt, pickupKm: roadKm(driver, offer.pickup) } : null,
    active: active ? await jobView(active, user.id) : null,
    assigned: await Promise.all(assigned.map((j) => jobView(j, user.id))),
    today: { jobs: today.length, earnings: today.reduce((a, j) => a + j.price.driverNet + j.tip, 0) },
    returnLoads,
    unread: (await listNotifications(user.id)).filter((n) => !n.read).length,
    freeWaitMin: s.freeWaitMin, cashLimit: s.cashLimit, serverTime: now,
  };
});
