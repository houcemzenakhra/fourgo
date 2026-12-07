import { and, eq } from "drizzle-orm";
import { db, payments, uid, webhookEvents } from "@fourgo/db";
import type { Job, User } from "@fourgo/core/types";
import { paymentProvider, type Method } from "@fourgo/services/payments";
import { addToWallet, notify, setPaymentStatus } from "./repo";
import { onPaid } from "./engine";
import { publish, transaction } from "./live";
import { HttpError } from "./http";

/** Public base URL for return links and webhooks. Set APP_URL in production (e.g. https://fourgo.dz). */
const appUrl = (req: Request) => process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : `http://${req.headers.get("host")}`);

async function checkout(o: { purpose: "job" | "topup"; jobId: string | null; user: User; amount: number; method: Method; req: Request; returnPath: string; description: string }) {
  const provider = paymentProvider();
  const id = uid("pay_");
  const now = Date.now();
  await db().insert(payments).values({ id, purpose: o.purpose, jobId: o.jobId, userId: o.user.id, provider: provider.name, method: o.method, amount: o.amount, status: "pending", createdAt: now, updatedAt: now });
  const base = appUrl(o.req);
  const c = await provider.createCheckout({
    paymentId: id, amountDa: o.amount, method: o.method, locale: o.user.lang, description: o.description,
    successUrl: `${base}${o.returnPath}?paid=${id}`, failureUrl: `${base}${o.returnPath}?payment_failed=${id}`, webhookUrl: `${base}/api/payments/webhook`,
  });
  await db().update(payments).set({ providerRef: c.providerRef, checkoutUrl: c.checkoutUrl, updatedAt: Date.now() }).where(eq(payments.id, id));
  return { paymentId: id, checkoutUrl: c.checkoutUrl };
}

export function startCheckout(job: Job, user: User, method: Method, req: Request) {
  return checkout({ purpose: "job", jobId: job.id, user, amount: job.total, method, req, returnPath: `/app/track/${job.id}`, description: `Fourgo ${job.code}: ${job.pickup.label} → ${job.dropoff.label}` });
}

export function startTopUp(user: User, amount: number, method: Method, req: Request) {
  if (!(amount >= 500 && amount <= 50_000)) throw new HttpError(400, "Top up between 500 and 50,000 DA");
  return checkout({ purpose: "topup", jobId: null, user, amount, method, req, returnPath: "/app/account", description: "Fourgo wallet top-up" });
}

/**
 * Apply a verified webhook exactly once. The event id goes into webhook_events in the same transaction,
 * so a redelivered webhook is ignored even if two arrive at the same moment.
 */
export async function applyWebhook(provider: string, evt: { eventId: string; providerRef: string; paymentId: string | null; status: "paid" | "failed" | "canceled" | "ignored"; raw: unknown }) {
  if (evt.status === "ignored") return { ok: true, ignored: true };
  const status = evt.status;
  const result = await transaction(async (t) => {
    const inserted = await t.insert(webhookEvents).values({ id: `${provider}:${evt.eventId}`, provider, receivedAt: Date.now() }).onConflictDoNothing().returning({ id: webhookEvents.id });
    if (!inserted.length) return null; // duplicate delivery
    const where = evt.paymentId ? eq(payments.id, evt.paymentId) : and(eq(payments.provider, provider), eq(payments.providerRef, evt.providerRef));
    const [p] = await t.select().from(payments).where(where).for("update");
    if (!p || p.status !== "pending") return null;
    await t.update(payments).set({ status, raw: evt.raw as object, updatedAt: Date.now() }).where(eq(payments.id, p.id));
    if (p.purpose === "topup" && evt.status === "paid") {
      await addToWallet(p.userId, p.amount, t);
      await notify(p.userId, "Wallet topped up", `${p.amount} DA added to your Fourgo wallet.`, "/app/account", t);
    }
    if (p.purpose === "job" && p.jobId) {
      await setPaymentStatus(p.jobId, evt.status === "paid" ? "paid" : "failed", t);
      await publish(`job:${p.jobId}`, { type: "payment.updated", jobId: p.jobId, status: evt.status, at: Date.now() });
      if (evt.status !== "paid") await notify(p.userId, "Payment didn't go through", "Try another card or switch to cash in the app.", `/app/track/${p.jobId}`, t);
    }
    return p;
  });
  if (result?.purpose === "job" && result.jobId && evt.status === "paid") await onPaid(result.jobId);
  return { ok: true };
}

export async function getPayment(id: string) {
  const [p] = await db().select().from(payments).where(eq(payments.id, id));
  return p ?? null;
}
