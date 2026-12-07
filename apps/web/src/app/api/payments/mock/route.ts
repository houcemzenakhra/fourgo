import { z } from "zod";
import { signMockWebhook } from "@fourgo/services/payments";
import { api, HttpError, parse, requireUser } from "@/lib/server/http";
import { getPayment } from "@/lib/server/payments";

/**
 * Development only: the mock checkout page posts here, and we send ourselves a signed webhook exactly like
 * Chargily would, so the real webhook route and its signature check are exercised.
 */
export const POST = api(async (req) => {
  if ((process.env.PAYMENTS_PROVIDER ?? "mock") !== "mock") throw new HttpError(404, "Not found");
  const u = await requireUser();
  const b = await parse(req, z.object({ paymentId: z.string(), result: z.enum(["paid", "failed"]) }));
  const p = await getPayment(b.paymentId);
  if (!p || p.userId !== u.id) throw new HttpError(404, "Payment not found");
  const body = JSON.stringify({ id: `evt_${Date.now()}`, type: b.result === "paid" ? "checkout.paid" : "checkout.failed", data: { id: p.providerRef, metadata: { payment_id: p.id } } });
  const origin = process.env.APP_URL ?? `http://${req.headers.get("host")}`;
  const res = await fetch(`${origin}/api/payments/webhook`, { method: "POST", headers: { "content-type": "application/json", signature: signMockWebhook(body) }, body });
  if (!res.ok) throw new HttpError(502, "Webhook failed");
  return { redirect: p.purpose === "job" ? `/app/track/${p.jobId}?paid=${p.id}` : `/app/account?paid=${p.id}` };
});
