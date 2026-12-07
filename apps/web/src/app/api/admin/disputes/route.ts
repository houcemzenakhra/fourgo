import { eq } from "drizzle-orm";
import { z } from "zod";
import { disputes } from "@fourgo/db";
import { api, HttpError, parse, requireUser } from "@/lib/server/http";
import { addToWallet, adjustDriverMoney, audit, getJob, getUser, listDisputes, notify, updateDispute } from "@/lib/server/repo";
import { transaction } from "@/lib/server/live";

export const GET = api(async () => {
  await requireUser("admin");
  const list = await listDisputes();
  return {
    disputes: await Promise.all(list.map(async (d) => {
      const job = await getJob(d.jobId);
      return {
        ...d,
        job: job ? { id: job.id, code: job.code, total: job.total, proof: job.proof, pickup: job.pickup.label, dropoff: job.dropoff.label, driverId: job.driverId, driverName: job.driverId ? (await getUser(job.driverId))?.name : null } : null,
        userName: (await getUser(d.userId))?.name,
      };
    })),
  };
});

const schema = z.object({ id: z.string(), status: z.enum(["investigating", "resolved", "rejected"]), resolution: z.string().max(500).optional(), refund: z.number().min(0).max(100_000).optional(), deductDriver: z.boolean().optional() });

export const POST = api(async (req) => {
  const admin = await requireUser("admin");
  const b = await parse(req, schema);
  const [d] = await listDisputes(eq(disputes.id, b.id));
  if (!d) throw new HttpError(404, "Dispute not found");
  if (d.status === "resolved" || d.status === "rejected") throw new HttpError(400, "This dispute is already closed");
  const amount = Math.round(b.refund ?? 0);
  await transaction(async (t) => {
    if (b.status === "resolved" && amount) {
      await addToWallet(d.userId, amount, t);
      const job = await getJob(d.jobId, t);
      if (b.deductDriver && job?.driverId) await adjustDriverMoney(job.driverId, { balance: -amount }, t);
    }
    await updateDispute(d.id, b.status, b.resolution ?? null, amount);
    await notify(d.userId, b.status === "resolved" ? "Your report was resolved" : b.status === "rejected" ? "Your report was reviewed" : "We're looking into your report", b.resolution || "Our team will update you shortly.", "/app/moves", t);
    await audit(admin.id, `dispute.${b.status}`, d.id, { refund: amount, deductDriver: b.deductDriver }, t);
  });
  return { ok: true };
});
