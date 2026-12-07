import { sql } from "drizzle-orm";
import { db, jobs } from "@fourgo/db";
import { api, requireUser } from "@/lib/server/http";
import { listUsers } from "@/lib/server/repo";

export const GET = api(async () => {
  await requireUser("admin");
  const rows = await db().select({
    customerId: jobs.customerId, n: sql<number>`count(*)::int`, spent: sql<number>`coalesce(sum(case when ${jobs.status} = 'completed' then ${jobs.total} else 0 end), 0)::int`,
  }).from(jobs).groupBy(jobs.customerId);
  const counts = new Map(rows.map((r) => [r.customerId, r]));
  return { users: (await listUsers("customer")).map((u) => ({ ...u, jobs: counts.get(u.id)?.n ?? 0, spent: counts.get(u.id)?.spent ?? 0 })) };
});
