import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { decodePolyline, route } from "../src/routing";
import { paymentProvider, signMockWebhook } from "../src/payments";
import { sniff } from "../src/storage";
import { kv, rateLimit } from "../src/redis";
import { checkCode, sendCode } from "../src/sms";

describe("routing", () => {
  it("decodes polyline6", () => {
    // (38.5, -120.2), (40.7, -120.95) at precision 6
    const pts = decodePolyline("_izlhA~rlgdF_{geC~ywl@", 6);
    expect(pts[0][0]).toBeCloseTo(38.5, 4);
    expect(pts[1][1]).toBeCloseTo(-120.95, 4);
  });
  it("falls back to an estimate without a provider", async () => {
    const r = await route([{ lat: 36.75, lng: 3.05 }, { lat: 35.69, lng: -0.63 }]);
    expect(r.provider).toBe("estimate");
    expect(r.km).toBeGreaterThan(350); // Algiers → Oran by road
  });
});

describe("payments", () => {
  it("accepts a correctly signed webhook and rejects a forged one", () => {
    const p = paymentProvider();
    const body = JSON.stringify({ id: "evt_1", type: "checkout.paid", data: { id: "mock_pay_1", metadata: { payment_id: "pay_1" } } });
    const ok = p.parseWebhook(body, new Headers({ signature: signMockWebhook(body) }));
    expect(ok.status).toBe("paid");
    expect(ok.paymentId).toBe("pay_1");
    expect(() => p.parseWebhook(body, new Headers({ signature: crypto.randomBytes(32).toString("hex") }))).toThrow();
  });
});

describe("storage", () => {
  it("checks magic bytes, not just the declared type", () => {
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    expect(sniff(new TextEncoder().encode("<script>"), "image/png")).toBe(false);
  });
});

describe("sms + rate limits", () => {
  it("verifies the dev code once and locks after 5 wrong tries", async () => {
    const phone = `+2135500${Math.floor(Math.random() * 1e5).toString().padStart(5, "0")}`;
    await sendCode(phone, "1.2.3.4");
    await expect(sendCode(phone, "1.2.3.4")).rejects.toThrow(/30 seconds/);
    for (let i = 0; i < 5; i++) await expect(checkCode(phone, "000000")).rejects.toThrow(/Wrong/);
    await expect(checkCode(phone, "123456")).rejects.toThrow(/15 minutes/);
    await kv.del(`otp:fail:${phone}`);
    expect(await checkCode(phone, "123456")).toBe(true);
    await expect(checkCode(phone, "123456")).rejects.toThrow(/Wrong/); // single use
  });
  it("rate limits in a fixed window", async () => {
    const key = `t:${Math.random()}`;
    expect(await rateLimit(key, 2, 60)).toBe(true);
    expect(await rateLimit(key, 2, 60)).toBe(true);
    expect(await rateLimit(key, 2, 60)).toBe(false);
  });
});
