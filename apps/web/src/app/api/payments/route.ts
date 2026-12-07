import { z } from "zod";
import { api, HttpError, parse, requireUser } from "@/lib/server/http";
import { getJob } from "@/lib/server/repo";
import { getPayment, startCheckout, startTopUp } from "@/lib/server/payments";

const schema = z.discriminatedUnion("purpose", [
  z.object({ purpose: z.literal("job"), jobId: z.string(), method: z.enum(["edahabia", "cib"]).default("edahabia") }),
  z.object({ purpose: z.literal("topup"), amount: z.number().int(), method: z.enum(["edahabia", "cib"]).default("edahabia") }),
]);

/** Start (or retry) a card payment for a job, or a wallet top-up. Returns the hosted checkout page. */
export const POST = api(async (req) => {
  const u = await requireUser();
  const b = await parse(req, schema);
  if (b.purpose === "topup") return startTopUp(u, b.amount, b.method, req);
  const job = await getJob(b.jobId);
  if (!job || job.customerId !== u.id) throw new HttpError(404, "Job not found");
  if (job.paymentStatus === "paid") throw new HttpError(400, "This move is already paid");
  if (["cancelled", "completed"].includes(job.status)) throw new HttpError(400, "This move can't be paid now");
  return startCheckout(job, u, b.method, req);
});

/** Payment status, for the page the customer returns to. */
export const GET = api(async (req) => {
  const u = await requireUser();
  const p = await getPayment(new URL(req.url).searchParams.get("id") ?? "");
  if (!p || p.userId !== u.id) throw new HttpError(404, "Payment not found");
  return { id: p.id, status: p.status, amount: p.amount, purpose: p.purpose, jobId: p.jobId };
});
