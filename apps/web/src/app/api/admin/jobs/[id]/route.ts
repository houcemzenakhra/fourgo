import { z } from "zod";
import { api, HttpError, parse, requireUser } from "@/lib/server/http";
import { cancelByCustomer, completeJob, dispatch, forceAssign, jobView, setStatus } from "@/lib/server/engine";
import { addToWallet, audit, getDriver, getJob, getUser, listMessages, lockJob, notify, saveJob } from "@/lib/server/repo";
import { transaction } from "@/lib/server/live";

export const GET = api(async (_req, ctx: RouteContext<"/api/admin/jobs/[id]">) => {
  await requireUser("admin");
  const { id } = await ctx.params;
  const job = await getJob(id);
  if (!job) throw new HttpError(404, "Job not found");
  return { job: await jobView(job, job.customerId), customer: await getUser(job.customerId), messages: await listMessages(id) };
});

const schema = z.object({ action: z.enum(["cancel", "reassign", "refund", "complete"]), driverId: z.string().optional(), amount: z.number().optional(), reason: z.string().max(200).optional() });

export const POST = api(async (req, ctx: RouteContext<"/api/admin/jobs/[id]">) => {
  const admin = await requireUser("admin");
  const { id } = await ctx.params;
  const job = await getJob(id);
  if (!job) throw new HttpError(404, "Job not found");
  const b = await parse(req, schema);
  switch (b.action) {
    case "cancel":
      await cancelByCustomer(id, `Cancelled by ops: ${b.reason ?? ""}`);
      break;
    case "reassign":
      if (b.driverId) {
        const d = await getDriver(b.driverId);
        if (!d || d.status !== "approved") throw new HttpError(400, "Pick an approved driver");
        await forceAssign(id, d);
      } else {
        await transaction(async (t) => {
          const j = await lockJob(id, t);
          if (!j) return;
          j.driverId = null;
          j.offer = null;
          setStatus(j, "searching", "Re-dispatched by ops");
          await saveJob(j, t);
        });
        await dispatch(id, "retry");
      }
      break;
    case "refund": {
      const amount = Math.max(0, Math.min(job.total, Math.round(b.amount ?? 0)));
      if (!amount) throw new HttpError(400, "Enter a refund amount");
      await addToWallet(job.customerId, amount);
      await notify(job.customerId, "Refund issued", `${amount} DA was added to your Fourgo wallet for ${job.code}.`, `/app/account`);
      break;
    }
    case "complete":
      await transaction(async (t) => {
        const j = await lockJob(id, t);
        const d = j?.driverId ? await getDriver(j.driverId, t) : null;
        if (!j || !d) throw new HttpError(400, "No driver on this job");
        await completeJob(j, d, t);
      });
      break;
  }
  await audit(admin.id, `job.${b.action}`, id, { driverId: b.driverId, amount: b.amount, reason: b.reason });
  return { job: await jobView((await getJob(id))!, null) };
});
