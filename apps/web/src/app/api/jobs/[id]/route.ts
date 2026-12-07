import { api, HttpError, requireUser } from "@/lib/server/http";
import { jobView } from "@/lib/server/engine";
import { getJob, getSettings, listMessages } from "@/lib/server/repo";

export const GET = api(async (_req, ctx: RouteContext<"/api/jobs/[id]">) => {
  const u = await requireUser();
  const { id } = await ctx.params;
  const job = await getJob(id);
  if (!job) throw new HttpError(404, "Job not found");
  if (u.role !== "admin" && job.customerId !== u.id && job.driverId !== u.id) throw new HttpError(403, "You don't have access to this job");
  const msgs = await listMessages(job.id);
  return { job: await jobView(job, u.id), messages: msgs.length, lastMessage: msgs.at(-1) ?? null, freeWaitMin: (await getSettings()).freeWaitMin, serverTime: Date.now() };
});
