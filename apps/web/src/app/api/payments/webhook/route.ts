import { paymentProvider } from "@fourgo/services/payments";
import { applyWebhook } from "@/lib/server/payments";

/** Chargily Pay webhook. The raw body is verified against the `signature` header before anything is read. */
export async function POST(req: Request) {
  const raw = await req.text();
  const provider = paymentProvider();
  let evt;
  try {
    evt = provider.parseWebhook(raw, req.headers);
  } catch {
    return new Response("invalid signature", { status: 403 });
  }
  try {
    await applyWebhook(provider.name, evt);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[payments:webhook]", e);
    return new Response("retry", { status: 500 }); // the provider retries
  }
}
