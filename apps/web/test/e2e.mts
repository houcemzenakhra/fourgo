/**
 * End-to-end check against a running server (default http://localhost:3000):
 *   BASE=http://localhost:3200 pnpm --filter @fourgo/web e2e
 * A real driver (Yacine, the seeded non-demo driver) goes online over the WebSocket, a customer books,
 * the offer arrives live, the driver accepts, uploads proof photos, and completes with the PIN.
 * Then a card booking is paid through the mock Chargily flow and must start matching from the webhook.
 */
import WebSocket from "ws";

const BASE = process.env.BASE ?? "http://localhost:3000";
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex");
let ok = 0;
const check = (cond: unknown, msg: string) => { if (!cond) throw new Error(`✗ ${msg}`); ok++; console.log(`✓ ${msg}`); };

async function login(phone: string, transport: "cookie" | "token" = "token") {
  const send = () => fetch(`${BASE}/api/auth/otp`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone }) });
  if ((await send()).status === 429) { await new Promise((r) => setTimeout(r, 31_000)); await send(); } // one SMS per 30 s per number
  const r = await fetch(`${BASE}/api/auth/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, code: "123456", transport }) });
  const j = await r.json();
  if (!j.token) throw new Error(`login failed for ${phone}: ${JSON.stringify(j)}`);
  return j.token as string;
}
const api = (token: string) => async (path: string, body?: unknown, method = body ? "POST" : "GET") => {
  const r = await fetch(`${BASE}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${j.error}`);
  return j;
};
function socket(token: string) {
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/api/ws`, { headers: { authorization: `Bearer ${token}` } });
  const events: any[] = [];
  const waiters: { pred: (e: any) => boolean; res: (e: any) => void }[] = [];
  ws.on("message", (m) => {
    const e = JSON.parse(String(m));
    events.push(e);
    for (const w of [...waiters]) if (w.pred(e)) { waiters.splice(waiters.indexOf(w), 1); w.res(e); }
  });
  const ready = new Promise<void>((res, rej) => { ws.once("error", rej); waiters.push({ pred: (e) => e.type === "ready", res: () => res() }); });
  const wait = (pred: (e: any) => boolean, ms = 15000, label = "event") => {
    const hit = events.find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise<any>((res, rej) => {
      const t = setTimeout(() => rej(new Error(`timeout waiting for ${label}`)), ms);
      waiters.push({ pred, res: (e) => { clearTimeout(t); res(e); } });
    });
  };
  return { ws, ready, wait, send: (m: unknown) => ws.send(JSON.stringify(m)), events };
}
async function upload(token: string) {
  const form = new FormData();
  form.append("kind", "proof");
  form.append("file", new Blob([PNG], { type: "image/png" }), "p.png");
  const r = await fetch(`${BASE}/api/uploads`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: form });
  return (await r.json()).url as string;
}

const booking = (payment: "cash" | "card") => ({
  mode: "now", vanSize: "M", helpers: 1, category: "studio", items: [], photos: [],
  pickup: { lat: 36.7525, lng: 3.042, label: "Didouche Mourad", floor: 2, lift: false },
  dropoff: { lat: 36.7442, lng: 3.0372, label: "Hydra", floor: 0, lift: true },
  stops: [], scheduledAt: null, windowStart: null, windowEnd: null, payment, promo: null,
});

// --- driver online, near the pickup -----------------------------------------------------------
const dTok = await login("0660000001");
const driver = api(dTok);
const dws = socket(dTok);
await dws.ready;
check(true, "driver WebSocket connected and authenticated");
await driver("/api/driver/action", { action: "online" });
dws.send({ type: "gps", lat: 36.7528, lng: 3.0425, heading: 90 });
await driver("/api/driver/action", { action: "gps", lat: 36.7528, lng: 3.0425, heading: 90 });

// --- customer books ----------------------------------------------------------------------------
const cTok = await login("0550000001");
const customer = api(cTok);
const { job } = await customer("/api/jobs", booking("cash"));
check(job.status === "searching", `customer booked ${job.code} (${job.total} DA), searching`);
const cws = socket(cTok);
await cws.ready;
cws.send({ type: "subscribe", channels: [`job:${job.id}`] });
await cws.wait((e) => e.type === "subscribed", 5000, "subscribe ack");

// --- offer arrives live to the nearest driver ----------------------------------------------------
const offer = await dws.wait((e) => e.type === "offer.new" && e.jobId === job.id, 8000, "offer.new");
check(offer.expiresAt > Date.now(), `offer pushed to driver over the socket (${offer.km} km, earn ${offer.earn} DA)`);
await driver("/api/driver/action", { action: "accept", jobId: job.id });
await cws.wait((e) => e.type === "job.updated" && e.status === "arriving", 5000, "customer sees arriving");
check(true, "customer received status update live (arriving)");

// --- double accept is rejected -------------------------------------------------------------------
const again = await fetch(`${BASE}/api/driver/action`, { method: "POST", headers: { authorization: `Bearer ${dTok}`, "content-type": "application/json" }, body: JSON.stringify({ action: "accept", jobId: job.id }) });
check(again.status === 409, "second accept on the same job is refused (409)");

// --- GPS streams to the customer -------------------------------------------------------------------
dws.send({ type: "gps", lat: 36.7526, lng: 3.0423, heading: 180 });
const pos = await cws.wait((e) => e.type === "job.position" && e.jobId === job.id, 5000, "job.position");
check(pos.etaMin >= 1, `customer received live van position (ETA ${pos.etaMin} min)`);

// --- lifecycle with proof photos and PIN -----------------------------------------------------------
const photos = [await upload(dTok), await upload(dTok)];
check(photos.every((u) => u && (u.startsWith("/api/files/") || u.startsWith("https://"))), "proof photos uploaded to storage");
const bad = await fetch(`${BASE}/api/uploads`, { method: "POST", headers: { authorization: `Bearer ${dTok}` }, body: (() => { const f = new FormData(); f.append("file", new Blob(["<script>"], { type: "image/png" }), "x.png"); return f; })() });
check(bad.status === 400, "a fake image (wrong magic bytes) is rejected");
await driver("/api/driver/action", { action: "arrived", jobId: job.id });
await driver("/api/driver/action", { action: "start_loading", jobId: job.id, photos });
await driver("/api/driver/action", { action: "start_trip", jobId: job.id });
await driver("/api/driver/action", { action: "arrived_dropoff", jobId: job.id });
const full = await customer(`/api/jobs/${job.id}`);
const wrong = await fetch(`${BASE}/api/driver/action`, { method: "POST", headers: { authorization: `Bearer ${dTok}`, "content-type": "application/json" }, body: JSON.stringify({ action: "complete", jobId: job.id, pin: full.job.pin === "0000" ? "1111" : "0000", photos }) });
check(wrong.status === 400, "wrong delivery PIN is refused");
await driver("/api/driver/action", { action: "complete", jobId: job.id, pin: full.job.pin, photos });
await cws.wait((e) => e.type === "job.updated" && e.status === "completed", 5000, "completed");
check(true, "job completed; customer notified live");
await customer(`/api/jobs/${job.id}/action`, { action: "rate", rating: 5, tags: ["On time"], tip: 200 });
check(true, "customer rated 5★ with a 200 DA tip");

// --- card payment: matching waits for the signed webhook --------------------------------------------
const card = await customer("/api/jobs", booking("card"));
check(card.job.status === "scheduled" && card.checkoutUrl, `card booking waits for payment (${card.checkoutUrl})`);
const paymentId = new URL(card.checkoutUrl).pathname.split("/").pop();
const forged = await fetch(`${BASE}/api/payments/webhook`, { method: "POST", headers: { "content-type": "application/json", signature: "deadbeef" }, body: JSON.stringify({ id: "evt_x", type: "checkout.paid", data: { id: "x", metadata: { payment_id: paymentId } } }) });
check(forged.status === 403, "webhook with a forged signature is rejected");
await customer("/api/payments/mock", { paymentId, result: "paid" });
const offer2 = await dws.wait((e) => e.type === "offer.new" && e.jobId === card.job.id, 8000, "offer after payment");
check(!!offer2, "payment confirmed by webhook → job started matching → offer reached the driver");
await driver("/api/driver/action", { action: "decline", jobId: card.job.id });
check(true, "driver declined; dispatch moved on");
await customer(`/api/jobs/${card.job.id}/action`, { action: "cancel", reason: "test" });

await driver("/api/driver/action", { action: "offline" });
dws.ws.close(); cws.ws.close();
console.log(`\n${ok} checks passed`);
process.exit(0);
