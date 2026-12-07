import { gte } from "drizzle-orm";
import { jobs as jobsT } from "@fourgo/db";
import { api, requireUser } from "@/lib/server/http";
import { listJobs } from "@/lib/server/repo";

export const GET = api(async () => {
  await requireUser("admin");
  const since = Date.now() - 21 * 86400000;
  const jobs = await listJobs(gte(jobsT.createdAt, since), { limit: 20000 });
  const days: Record<string, { date: string; bookings: number; completed: number; cancelled: number; gmv: number; commission: number; ratingSum: number; rated: number; matchSec: number[] }> = {};
  for (let i = 20; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    const k = d.toISOString().slice(0, 10);
    days[k] = { date: k, bookings: 0, completed: 0, cancelled: 0, gmv: 0, commission: 0, ratingSum: 0, rated: 0, matchSec: [] };
  }
  const bySize = { S: 0, M: 0, L: 0 } as Record<string, number>;
  const byPayment = { cash: 0, card: 0, wallet: 0 } as Record<string, number>;
  const funnel = { booked: 0, matched: 0, completed: 0, rated: 0 };
  const byMode = { now: 0, scheduled: 0, flexible: 0 } as Record<string, number>;
  for (const j of jobs) {
    const d = new Date(j.createdAt); d.setHours(0, 0, 0, 0);
    const day = days[d.toISOString().slice(0, 10)];
    if (!day) continue;
    day.bookings++;
    bySize[j.vanSize]++;
    byPayment[j.payment] = (byPayment[j.payment] ?? 0) + 1;
    funnel.booked++;
    if (j.driverId) funnel.matched++;
    if (j.status === "completed") funnel.completed++;
    if (j.rating) funnel.rated++;
    byMode[j.mode]++;
    if (j.status === "completed") {
      day.completed++;
      day.gmv += j.total;
      day.commission += j.total - j.price.driverNet;
    }
    if (j.status === "cancelled") day.cancelled++;
    if (j.rating) { day.ratingSum += j.rating; day.rated++; }
    const s = j.statusLog.find((x) => x.status === "searching");
    const a = j.statusLog.find((x) => x.status === "accepted");
    if (s && a) day.matchSec.push((a.at - s.at) / 1000);
  }
  const series = Object.values(days).map((d) => ({
    date: d.date, bookings: d.bookings, completed: d.completed, cancelled: d.cancelled, gmv: d.gmv, commission: d.commission,
    rating: d.rated ? Math.round((d.ratingSum / d.rated) * 100) / 100 : null,
    matchSec: d.matchSec.length ? Math.round(d.matchSec.sort((a, b) => a - b)[Math.floor(d.matchSec.length / 2)]) : null,
  }));
  return { series, bySize, byMode, byPayment, funnel };
});
