import { and, eq, ilike, notInArray, or, sql, type SQL } from "drizzle-orm";
import { jobs as jobsT } from "@fourgo/db";
import { api, requireUser } from "@/lib/server/http";
import { jobView } from "@/lib/server/engine";
import { getUser, listJobs } from "@/lib/server/repo";

export const GET = api(async (req) => {
  await requireUser("admin");
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const mode = url.searchParams.get("mode");
  const q = (url.searchParams.get("q") ?? "").trim();
  const where: (SQL | undefined)[] = [];
  if (status === "live") where.push(notInArray(jobsT.status, ["completed", "cancelled", "open", "scheduled", "assigned"]));
  else if (status && status !== "all") where.push(eq(jobsT.status, status as never));
  if (mode && mode !== "all") where.push(eq(jobsT.mode, mode as "now"));
  if (q) where.push(or(ilike(jobsT.code, `%${q}%`), sql`${jobsT.pickup}->>'label' ilike ${`%${q}%`}`, sql`${jobsT.dropoff}->>'label' ilike ${`%${q}%`}`));
  const list = await listJobs(and(...where), { limit: 200 });
  return {
    jobs: await Promise.all(list.map(async (j) => ({ ...(await jobView(j, null)), customerName: (await getUser(j.customerId))?.name ?? "—" }))),
    total: list.length,
  };
});
