import { z } from "zod";
import { api, HttpError, parse, requireUser } from "@/lib/server/http";
import { applyExtra, cancelByCustomer, jobView, retrySearch } from "@/lib/server/engine";
import { adjustDriverMoney, applyRating, getJob, getSettings, insertDispute, insertIncident, lockJob, notify, saveJob } from "@/lib/server/repo";
import { transaction } from "@/lib/server/live";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), reason: z.string().max(200).default("") }),
  z.object({ action: z.literal("retry"), vanSize: z.enum(["S", "M", "L"]).optional() }),
  z.object({ action: z.literal("schedule"), scheduleAt: z.number() }),
  z.object({ action: z.literal("extra"), extraId: z.string(), approve: z.boolean() }),
  z.object({ action: z.literal("rate"), rating: z.number().int().min(1).max(5), tags: z.array(z.string().max(40)).max(5).default([]), tip: z.number().int().min(0).max(5000).default(0) }),
  z.object({ action: z.literal("report"), kind: z.string().max(30).default("other"), body: z.string().trim().min(10, "Describe what happened in a few words (10+ characters)").max(2000), photos: z.array(z.string().max(2048)).max(4).default([]) }),
  z.object({ action: z.literal("sos"), lat: z.number().optional(), lng: z.number().optional() }),
]);

export const POST = api(async (req, ctx: RouteContext<"/api/jobs/[id]/action">) => {
  const u = await requireUser();
  const { id } = await ctx.params;
  const job = await getJob(id);
  if (!job) throw new HttpError(404, "Job not found");
  if (job.customerId !== u.id && u.role !== "admin") throw new HttpError(403, "Not your job");
  const b = await parse(req, schema);
  const result: Record<string, unknown> = {};
  switch (b.action) {
    case "cancel":
      result.fee = await cancelByCustomer(id, b.reason);
      break;
    case "retry":
      await retrySearch(id, { vanSize: b.vanSize });
      break;
    case "schedule":
      await retrySearch(id, { scheduleAt: b.scheduleAt });
      break;
    case "extra": {
      const s = await getSettings();
      await transaction(async (t) => {
        const j = await lockJob(id, t);
        const x = j?.extras.find((e) => e.id === b.extraId);
        if (!j || !x || x.status !== "pending") throw new HttpError(400, "This request was already answered");
        x.status = b.approve ? "approved" : "declined";
        if (b.approve) applyExtra(j, x.amount, s.commission);
        await saveJob(j, t);
        if (j.driverId) await notify(j.driverId, b.approve ? "Price change approved" : "Price change declined", `${x.label}: ${x.amount} DA`, "/driver", t);
      });
      break;
    }
    case "rate":
      await transaction(async (t) => {
        const j = await lockJob(id, t);
        if (!j || j.status !== "completed") throw new HttpError(400, "You can rate after the job is completed");
        if (j.rating) throw new HttpError(400, "You already rated this job");
        j.rating = b.rating;
        j.ratingTags = b.tags;
        j.tip = b.tip;
        await saveJob(j, t);
        if (j.driverId) {
          await applyRating(j.driverId, b.rating, t);
          if (b.tip) await adjustDriverMoney(j.driverId, { balance: b.tip }, t);
          await notify(j.driverId, `You got ${b.rating}★${b.tip ? ` and a ${b.tip} DA tip` : ""}`, b.tags.join(", ") || "Thanks for a great job", "/driver/earnings", t);
        }
      });
      break;
    case "report":
      result.disputeId = await insertDispute({ jobId: id, userId: u.id, kind: b.kind, body: b.body, photos: b.photos });
      break;
    case "sos":
      await insertIncident({ jobId: id, userId: u.id, kind: "sos", lat: b.lat ?? null, lng: b.lng ?? null });
      break;
  }
  return { ...result, job: await jobView((await getJob(id))!, u.id) };
});
