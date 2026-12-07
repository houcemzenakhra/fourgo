import { and, eq, isNull } from "drizzle-orm";
import { jobs } from "@fourgo/db";
import { haversineKm, roadKm } from "@fourgo/core/geo";
import { SIZE_RANK, type Job } from "@fourgo/core/types";
import { api, requireDriver } from "@/lib/server/http";
import { jobView } from "@/lib/server/engine";
import { listJobs } from "@/lib/server/repo";

export const GET = api(async () => {
  const { driver } = await requireDriver();
  const fits = (j: Job) => SIZE_RANK[driver.vanSize] >= SIZE_RANK[j.vanSize];
  const scheduled = (await listJobs(and(eq(jobs.status, "scheduled"), isNull(jobs.driverId), eq(jobs.paymentStatus, "not_required")), { order: "scheduled", limit: 60 })).filter(fits);
  const flexible = (await listJobs(and(eq(jobs.status, "open"), eq(jobs.mode, "flexible")), { limit: 100 })).filter(fits);
  const view = async (j: Job) => ({ ...(await jobView(j, null)), pickupKm: roadKm(driver, j.pickup) });
  return {
    scheduled: await Promise.all(scheduled.map(view)),
    flexible: (await Promise.all(flexible.map(view))).sort((a, b) => haversineKm(driver, a.pickup) - haversineKm(driver, b.pickup)),
  };
});
