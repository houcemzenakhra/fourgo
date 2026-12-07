import { and, eq, gte, inArray } from "drizzle-orm";
import { jobs } from "@fourgo/db";
import { api, requireDriver } from "@/lib/server/http";
import { listJobs, listPayouts } from "@/lib/server/repo";

export const GET = api(async () => {
  const { user, driver } = await requireDriver();
  const since = Date.now() - 14 * 86_400_000;
  const done = await listJobs(and(eq(jobs.driverId, user.id), eq(jobs.status, "completed"), gte(jobs.updatedAt, since)));
  const days: { date: string; earnings: number; jobs: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    const end = d.getTime() + 86_400_000;
    const js = done.filter((j) => j.updatedAt >= d.getTime() && j.updatedAt < end);
    days.push({ date: d.toISOString().slice(0, 10), earnings: js.reduce((a, j) => a + j.price.driverNet + j.tip, 0), jobs: js.length });
  }
  const all = await listJobs(and(eq(jobs.driverId, user.id), inArray(jobs.status, ["completed", "cancelled"])), { order: "old" });
  const rated = all.filter((j) => j.rating);
  return {
    days,
    jobs: done.slice(0, 30).map((j) => ({ id: j.id, code: j.code, at: j.updatedAt, from: j.pickup.label, to: j.dropoff.label, net: j.price.driverNet, tip: j.tip, total: j.total, payment: j.payment, rating: j.rating, km: j.price.distanceKm })),
    balance: driver.balance, cashOwed: driver.cashOwed,
    payouts: (await listPayouts(user.id)).map((p) => ({ ...p, driver_id: p.driverId, created_at: p.createdAt })),
    stats: {
      rating: user.rating, ratingCount: user.ratingCount, acceptance: driver.acceptance,
      completion: all.length ? all.filter((j) => j.status === "completed").length / all.length : 1, jobsDone: driver.jobsDone,
      recentReviews: rated.slice(-6).reverse().map((j) => ({ rating: j.rating, tags: j.ratingTags, at: j.updatedAt })),
    },
  };
});
