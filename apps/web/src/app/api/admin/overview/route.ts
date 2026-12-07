import { and, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { disputes, drivers as driversT, jobs } from "@fourgo/db";
import { ACTIVE_STATUSES } from "@fourgo/core/types";
import { api, requireUser } from "@/lib/server/http";
import { jobView, livePosition } from "@/lib/server/engine";
import { listDisputes, listDrivers, listJobs } from "@/lib/server/repo";

export const GET = api(async () => {
  await requireUser("admin");
  const now = Date.now();
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const [live, drivers, today, week, rated, open, pending] = await Promise.all([
    listJobs(inArray(jobs.status, ["searching", "no_driver", ...ACTIVE_STATUSES])),
    listDrivers(eq(driversT.status, "approved")),
    listJobs(gte(jobs.createdAt, dayStart.getTime())),
    listJobs(and(gte(jobs.createdAt, now - 7 * 86_400_000), eq(jobs.mode, "now"))),
    listJobs(and(isNotNull(jobs.rating), gte(jobs.createdAt, now - 30 * 86_400_000))),
    listDisputes(inArray(disputes.status, ["open", "investigating"])),
    listDrivers(eq(driversT.status, "pending")),
  ]);
  const busy = new Set(live.filter((j) => j.driverId && ACTIVE_STATUSES.includes(j.status)).map((j) => j.driverId));
  const todayDone = today.filter((j) => j.status === "completed");
  const searched = week.filter((j) => j.statusLog.some((s) => s.status === "searching"));
  const matched = searched.filter((j) => {
    const s = j.statusLog.find((x) => x.status === "searching");
    const a = j.statusLog.find((x) => x.status === "accepted");
    return s && a && a.at - s.at <= 180_000;
  });
  const heat = (await listJobs(gte(jobs.createdAt, now - 7 * 86_400_000), { limit: 2000 })).map((j) => [j.pickup.lat, j.pickup.lng] as [number, number]);
  return {
    kpis: {
      liveJobs: live.filter((j) => ACTIVE_STATUSES.includes(j.status)).length,
      searching: live.filter((j) => j.status === "searching").length,
      onlineDrivers: drivers.filter((d) => d.online).length,
      busyDrivers: busy.size,
      bookingsToday: today.length,
      gmvToday: todayDone.reduce((a, j) => a + j.total, 0),
      commissionToday: todayDone.reduce((a, j) => a + (j.total - j.price.driverNet), 0),
      matchRate: searched.length ? matched.length / searched.length : 1,
      avgRating: rated.length ? rated.reduce((a, j) => a + (j.rating ?? 0), 0) / rated.length : 0,
      openDisputes: open.length,
      pendingDrivers: pending.length,
    },
    drivers: drivers.map((d) => ({ id: d.userId, name: d.name, lat: d.lat, lng: d.lng, heading: d.heading, online: d.online, busy: busy.has(d.userId), vanSize: d.vanSize, sim: d.sim, rating: d.rating })),
    jobs: await Promise.all(live.map(async (j) => ({
      ...(await jobView(j, null)),
      position: j.driverId ? livePosition(j, drivers.find((d) => d.userId === j.driverId) ?? null) : null,
      stuck: j.status === "searching" && now - (j.statusLog.findLast((s) => s.status === "searching")?.at ?? now) > 180_000,
    }))),
    heat,
  };
});
