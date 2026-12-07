/**
 * Online card payments in Algeria: CIB and Edahabia through Chargily Pay V2.
 *
 * PAYMENTS_PROVIDER=chargily  CHARGILY_SECRET_KEY (test_sk_… or live_sk_…). Test keys hit the /test API.
 * PAYMENTS_PROVIDER=mock      Development: the checkout page is Fourgo's own /pay/mock/<id> page.
 *
 * Flow: create checkout → redirect the customer to checkout_url → Chargily calls our webhook
 * (`signature` header = hex HMAC-SHA256 of the raw body with the secret key) → we mark the payment paid.
 * The redirect back to success_url is never trusted on its own.
 */
import crypto from "node:crypto";

export type Method = "edahabia" | "cib";
export type CheckoutInput = {
  paymentId: string;
  amountDa: number;
  method: Method;
  locale: "ar" | "en" | "fr";
  successUrl: string;
  failureUrl: string;
  webhookUrl: string;
  description: string;
};
export type Checkout = { providerRef: string; checkoutUrl: string };
export type WebhookResult = { eventId: string; providerRef: string; paymentId: string | null; status: "paid" | "failed" | "canceled" | "ignored"; raw: unknown };

export interface PaymentProvider {
  readonly name: string;
  createCheckout(i: CheckoutInput): Promise<Checkout>;
  /** Verify and parse a webhook. Throws on a bad signature. */
  parseWebhook(rawBody: string, headers: Headers): WebhookResult;
}

class Chargily implements PaymentProvider {
  readonly name = "chargily";
  private key = process.env.CHARGILY_SECRET_KEY ?? "";
  private base = this.key.startsWith("live_") ? "https://pay.chargily.net/api/v2" : "https://pay.chargily.net/test/api/v2";

  async createCheckout(i: CheckoutInput): Promise<Checkout> {
    const res = await fetch(`${this.base}/checkouts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        amount: i.amountDa,
        currency: "dzd",
        payment_method: i.method,
        success_url: i.successUrl,
        failure_url: i.failureUrl,
        webhook_endpoint: i.webhookUrl,
        locale: i.locale,
        description: i.description,
        metadata: { payment_id: i.paymentId },
        chargily_pay_fees_allocation: "merchant",
      }),
      signal: AbortSignal.timeout(10000),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; checkout_url?: string; message?: string };
    if (!res.ok || !json.id || !json.checkout_url) {
      console.error("[payments:chargily]", res.status, json.message);
      throw new Error("The payment page couldn't be opened. Try again or pay by cash.");
    }
    return { providerRef: json.id, checkoutUrl: json.checkout_url };
  }

  parseWebhook(rawBody: string, headers: Headers): WebhookResult {
    const sig = headers.get("signature") ?? "";
    const expected = crypto.createHmac("sha256", this.key).update(rawBody).digest("hex");
    if (!sig || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      throw new Error("bad signature");
    }
    const evt = JSON.parse(rawBody) as { id: string; type: string; data: { id: string; status: string; metadata?: Record<string, string> | { payment_id?: string }[] } };
    const meta = Array.isArray(evt.data.metadata) ? Object.assign({}, ...evt.data.metadata) : evt.data.metadata;
    const status = evt.type === "checkout.paid" ? "paid" : evt.type === "checkout.failed" ? "failed" : evt.type === "checkout.canceled" ? "canceled" : "ignored";
    return { eventId: evt.id, providerRef: evt.data.id, paymentId: meta?.payment_id ?? null, status, raw: evt };
  }
}

/** Signs its own webhooks with PAYMENTS_MOCK_SECRET so the same verification path runs in development. */
class MockProvider implements PaymentProvider {
  readonly name = "mock";
  static secret = () => process.env.PAYMENTS_MOCK_SECRET ?? "mock-secret";
  async createCheckout(i: CheckoutInput): Promise<Checkout> {
    const ref = `mock_${i.paymentId}`;
    const appUrl = new URL(i.successUrl).origin;
    return { providerRef: ref, checkoutUrl: `${appUrl}/pay/mock/${i.paymentId}` };
  }
  parseWebhook(rawBody: string, headers: Headers): WebhookResult {
    const expected = crypto.createHmac("sha256", MockProvider.secret()).update(rawBody).digest("hex");
    if (headers.get("signature") !== expected) throw new Error("bad signature");
    const evt = JSON.parse(rawBody) as { id: string; type: string; data: { id: string; metadata: { payment_id: string } } };
    return { eventId: evt.id, providerRef: evt.data.id, paymentId: evt.data.metadata.payment_id, status: evt.type === "checkout.paid" ? "paid" : "failed", raw: evt };
  }
  static sign(body: string) {
    return crypto.createHmac("sha256", MockProvider.secret()).update(body).digest("hex");
  }
}
export const signMockWebhook = MockProvider.sign;

export function paymentProvider(): PaymentProvider {
  const p = process.env.PAYMENTS_PROVIDER ?? "mock";
  if (p === "chargily") {
    if (!process.env.CHARGILY_SECRET_KEY) throw new Error("CHARGILY_SECRET_KEY is not set");
    return new Chargily();
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_MOCK_PAYMENTS !== "1") {
    throw new Error("PAYMENTS_PROVIDER=mock is not allowed in production. Set PAYMENTS_PROVIDER=chargily.");
  }
  return new MockProvider();
}
