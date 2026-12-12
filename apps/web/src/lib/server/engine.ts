import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db, jobs as jobsT, type Tx } from "@fourgo/db";
import { cityOf, driveMinutes, haversineKm, type LatLng } from "@fourgo/core/geo";
import { quote } from "@fourgo/core/pricing";
import type { Driver, Job, JobStatus, Stop } from "@fourgo/core/types";
import { ACTIVE_STATUSES, VAN_SPECS } from "@fourgo/core/types";
import { route } from "@fourgo/services/routing";
import { schedule } from "@fourgo/services/scheduler";
import { kv } from "@fourgo/services/redis";
import {
  addMessage, addToWallet, getUser, adjustDriverMoney, applyRating, getDriver, getJob, getSettings, insertJob, insertRoute, listJobs,
  listRoutes, lockJob, nearestFreeDrivers, notify, saveJob, uid, updateDriver, type StoredJob,
} from "./repo";
import { publish, transaction } from "./live";
import { HttpError } from "./http";

/* Dispatch tuning */
export const OFFER_MS = 20_000; // a driver has 20 s to accept
const NO_DRIVER_MS = 5 * 60_000; // give up after 5 min and offer to widen / schedule
const RETRY_EMPTY_S = 10; // nobody in range: look again in 10 s with a wider radius
const GPS_STALE_MS = 3 * 60_000; // drivers without a fix in 3 min are not offered jobs
const radiusKm = (elapsedMs: number) => Math.min(40, 6 + (elapsedMs / 1000) * 0.15); // 6 km → 40 km over ~4 min

function lastAt(job: Job, status: JobStatus) {
  for (let i = job.statusLog.length - 1; i >= 0; i--) if (job.statusLog[i].status === status) return job.statusLog[i].at;
  return null;
}

export function setStatus(job: Job, status: JobStatus, note?: string, at = Date.now()) {
  job.status = status;
  job.statusLog.push({ status, at, note });
}

/* ================================================================================================
 * Dispatch: offer a "now" job to the nearest free driver, one at a time, 20 s each.
 * Runs on: job creation, a driver's decline, the delayed check after each offer (Vercel Queues),
 * and the periodic sweep. Each run locks the job row, so concurrent runs can't double-offer.
 * ============================================================================================== */
export async function dispatch(jobId: string, reason: "new" | "declined" | "expired" | "sweep" | "retry" = "new") {
  const next = await transaction(async (t) => {
    const job = await lockJob(jobId, t);
    if (!job || job.status !== "searching") return null;
    const now = Date.now();
    const s = await getSettings();

    if (job.offer?.driverId && job.offer.expiresAt > now) return null; // a live offer is still out
    if (job.offer?.driverId) {
      // offer timed out: count it against the driver's acceptance rate, remember not to ask again
      const lapsed = job.offer.driverId;
      await t.execute(sql`update drivers set acceptance = greatest(0.5, acceptance - 0.01) where user_id = ${lapsed}`);
      job.offer = { driverId: "", expiresAt: 0, declined: [...job.offer.declined, lapsed] };
      await publish(`driver:${lapsed}`, { type: "offer.revoked", jobId, at: now });
    }

    const started = lastAt(job, "searching") ?? job.createdAt;
    const elapsed = now - started;
    if (elapsed > NO_DRIVER_MS) {
      job.offer = null;
      setStatus(job, "no_driver", "No driver accepted within 5 minutes", now);
      await saveJob(job, t);
      await notify(job.customerId, "No van available right now", "Widen the search, schedule for later, or try a different van size.", `/app/track/${job.id}`, t);
      return null;
    }

    const declined = job.offer?.declined ?? [];
    const candidates = await nearestFreeDrivers({
      at: job.pickup, radiusKm: radiusKm(elapsed), minSize: job.vanSize, exclude: declined, cashLimit: s.cashLimit, staleAfterMs: GPS_STALE_MS, limit: 8,
    });
    // Cash jobs skip drivers who owe too much cash commission. Real drivers get a 3 km head start over demo drivers.
    const pick = candidates
      .filter((c) => job.payment !== "cash" || c.cashOk)
      .sort((a, b) => a.km + (a.d.sim ? 3 : 0) - (b.km + (b.d.sim ? 3 : 0)))[0];

    if (!pick) {
      job.offer = { driverId: "", expiresAt: 0, declined };
      await saveJob(job, t);
      return { delay: RETRY_EMPTY_S, seq: job.version };
    }
    const expiresAt = now + OFFER_MS;
    job.offer = { driverId: pick.d.userId, expiresAt, declined };
    await saveJob(job, t);
    await publish(`driver:${pick.d.userId}`, {
      type: "offer.new", jobId, expiresAt, earn: job.price.driverNet, pickup: job.pickup.label, dropoff: job.dropoff.label, km: Math.round(pick.km * 10) / 10, at: now,
    });
    await notify(pick.d.userId, "New job offer", `${job.pickup.label} → ${job.dropoff.label} · ${job.price.driverNet} DA`, "/driver", t);
    return { delay: OFFER_MS / 1000 + 0.5, seq: job.version };
  });
  if (next) await schedule({ topic: "dispatch", jobId, seq: next.seq }, next.delay);
  void reason;
}

/** Delayed check from the scheduler. Idempotent: does nothing if the job moved on since the message was sent. */
export async function onDispatchTask(task: { jobId: string; seq: number }) {
  const job = await getJob(task.jobId);
  if (!job || job.status !== "searching") return;
  if (job.version !== task.seq) return; // superseded by a newer offer or decline
  await dispatch(task.jobId, "expired");
}

export async function acceptOffer(jobId: string, d: Driver) {
  return transaction(async (t) => {
    const job = await lockJob(jobId, t);
    const s = await getSettings();
    if (!job || job.status !== "searching" || job.offer?.driverId !== d.userId || job.offer.expiresAt < Date.now()) {
      throw new HttpError(409, "This offer has expired");
    }
    if (job.payment === "cash" && d.cashOwed >= s.cashLimit) throw new HttpError(403, `Settle your cash balance (${d.cashOwed} DA) to accept cash jobs`);
    if (job.payment === "card" && job.paymentStatus !== "paid") throw new HttpError(409, "The customer hasn't finished paying yet");
    await assignDriver(job, d, t);
    await t.execute(sql`update drivers set acceptance = least(1, acceptance + 0.005) where user_id = ${d.userId}`);
    return job;
  });
}

export async function declineOffer(jobId: string, driverId: string) {
  const changed = await transaction(async (t) => {
    const job = await lockJob(jobId, t);
    if (!job || job.offer?.driverId !== driverId) return false;
    job.offer = { driverId: "", expiresAt: 0, declined: [...job.offer.declined, driverId] };
    await saveJob(job, t);
    return true;
  });
  if (changed) await dispatch(jobId, "declined");
}

async function assignDriver(job: StoredJob, d: Driver, t: Tx, now = Date.now()) {
  job.driverId = d.userId;
  job.offer = null;
  job.startPos = { lat: d.lat, lng: d.lng };
  setStatus(job, "accepted", undefined, now);
  setStatus(job, "arriving", undefined, now + 1);
  await saveJob(job, t); // the partial unique index rejects a second active job for this driver
  await notify(job.customerId, "Driver found", `${d.name} is on the way in a ${d.vanColor.toLowerCase()} ${d.vanModel}.`, `/app/track/${job.id}`, t);
}

/** Admin "assign manually". */
export async function forceAssign(jobId: string, d: Driver) {
  return transaction(async (t) => {
    const job = await lockJob(jobId, t);
    if (!job || !["searching", "no_driver", "scheduled", "open"].includes(job.status)) throw new HttpError(400, "This job can't be reassigned now");
    await assignDriver(job, d, t);
    return job;
  });
}

/* ================================================================================================
 * Positions. Drivers stream GPS over the WebSocket (or POST /api/driver/action gps when the socket is down).
 * ============================================================================================== */
export type LivePos = LatLng & { heading: number; progress: number; etaMin: number | null };

export function livePosition(job: Job, d: Driver | null): LivePos | null {
  if (!d) return null;
  const etaTo = (target: LatLng) => Math.max(1, Math.round(driveMinutes(haversineKm(d, target) * 1.35)));
  const progressTo = (from: LatLng, target: LatLng) => {
    const total = haversineKm(from, target);
    return total < 0.05 ? 1 : Math.max(0, Math.min(0.99, 1 - haversineKm(d, target) / total));
  };
  if (job.status === "arriving" || job.status === "accepted") {
    return { lat: d.lat, lng: d.lng, heading: d.heading, progress: progressTo(job.startPos ?? d, job.pickup), etaMin: etaTo(job.pickup) };
  }
  if (job.status === "in_transit") return { lat: d.lat, lng: d.lng, heading: d.heading, progress: progressTo(job.pickup, job.dropoff), etaMin: etaTo(job.dropoff) };
  if (job.status === "arrived" || job.status === "loading") return { lat: job.pickup.lat, lng: job.pickup.lng, heading: 0, progress: 1, etaMin: null };
  if (job.status === "unloading" || job.status === "completed") return { lat: job.dropoff.lat, lng: job.dropoff.lng, heading: 0, progress: 1, etaMin: null };
  return { lat: d.lat, lng: d.lng, heading: d.heading, progress: 0, etaMin: null };
}

/**
 * Store a GPS fix and fan it out: to the active job's customer (job:<id>) and to the ops map.
 * Writes to Postgres at most every 5 s per driver; every fix is published live.
 */
export async function recordGps(driverId: string, p: LatLng & { heading?: number }) {
  const now = Date.now();
  if (await kv.setNx(`gpsw:${driverId}`, "1", 5)) await updateDriver(driverId, { lat: p.lat, lng: p.lng, heading: p.heading ?? 0 });
  const [active] = await listJobs(and(eq(jobsT.driverId, driverId), inArray(jobsT.status, ACTIVE_STATUSES)), { limit: 1 });
  const d = await getDriver(driverId);
  if (!d) return;
  const live = { ...d, lat: p.lat, lng: p.lng, heading: p.heading ?? d.heading };
  if (active) {
    const pos = livePosition(active, live);
    if (pos) await publish(`job:${active.id}`, { type: "job.position", jobId: active.id, ...pos, at: now });
  }
  await publish("ops", { type: "driver.position", driverId, lat: p.lat, lng: p.lng, heading: live.heading, busy: !!active, at: now });
}

/* ================================================================================================
 * Lifecycle
 * ============================================================================================== */
export async function completeJob(job: StoredJob, d: Driver, t: Tx, at = Date.now()) {
  setStatus(job, "completed", undefined, at);
  const fourgoShare = job.total - job.price.driverNet;
  await adjustDriverMoney(d.userId, {
    jobsDone: 1,
    balance: job.payment === "cash" ? 0 : job.price.driverNet,
    cashOwed: job.payment === "cash" ? fourgoShare : 0,
  }, t);
  await updateDriver(d.userId, { lat: job.dropoff.lat, lng: job.dropoff.lng }, t);
  if (job.payment === "wallet") await addToWallet(job.customerId, -job.total, t);
  await saveJob(job, t);
  await notify(job.customerId, "Delivered", `Your move ${job.code} is complete. Rate ${d.name.split(" ")[0]} and get your receipt.`, `/app/track/${job.id}`, t);
}

export async function cancelByCustomer(jobId: string, reason: string) {
  return transaction(async (t) => {
    const job = await lockJob(jobId, t);
    if (!job || ["completed", "cancelled"].includes(job.status)) throw new HttpError(400, "This job can no longer be cancelled");
    const acceptedAt = lastAt(job, "accepted");
    const fee = acceptedAt && Date.now() - acceptedAt > 2 * 60_000 && ACTIVE_STATUSES.includes(job.status) ? 300 : 0;
    const offeredTo = job.offer?.driverId;
    job.cancelReason = reason || "Cancelled by customer";
    job.offer = null;
    setStatus(job, "cancelled", fee ? `Cancellation fee ${fee} DA paid to driver` : "Free cancellation");
    await saveJob(job, t);
    if (offeredTo) await publish(`driver:${offeredTo}`, { type: "offer.revoked", jobId, at: Date.now() });
    if (job.driverId) {
      if (fee) await adjustDriverMoney(job.driverId, { balance: fee }, t);
      await notify(job.driverId, "Job cancelled", fee ? `The customer cancelled. You receive a ${fee} DA fee.` : "The customer cancelled before you arrived.", "/driver", t);
    }
    return fee;
  });
}

export async function retrySearch(jobId: string, opts: { vanSize?: Job["vanSize"]; scheduleAt?: number }) {
  const searching = await transaction(async (t) => {
    const job = await lockJob(jobId, t);
    if (!job || !["no_driver", "searching"].includes(job.status)) throw new HttpError(400, "Search is not active");
    if (opts.vanSize && opts.vanSize !== job.vanSize) {
      job.vanSize = opts.vanSize;
      job.price = quote({ pickup: job.pickup, dropoff: job.dropoff, stops: job.stops, vanSize: job.vanSize, helpers: job.helpers, mode: job.mode, promo: job.promo, route: { km: job.price.distanceKm, minutes: job.price.durationMin } }, await getSettings());
      job.total = job.price.total;
    }
    job.offer = null;
    if (opts.scheduleAt) {
      if (opts.scheduleAt < Date.now() + 20 * 60_000) throw new HttpError(400, "Pick a time at least 30 minutes from now");
      job.mode = "scheduled";
      job.scheduledAt = opts.scheduleAt;
      setStatus(job, "scheduled", "Scheduled after no driver was found");
    } else setStatus(job, "searching", "Search widened");
    await saveJob(job, t);
    return job.status === "searching";
  });
  if (searching) await dispatch(jobId, "retry");
}

export function applyExtra(job: Job, amount: number, commission: number) {
  const fee = Math.round((amount * commission) / 10) * 10;
  job.price = { ...job.price, extras: job.price.extras + amount, driverNet: job.price.driverNet + amount - fee, commission: job.price.commission + fee, total: job.price.total + amount };
  job.total = job.price.total;
}

/* ---------------- driver steps ---------------- */
export async function driverAdvance(jobId: string, d: Driver, action: string, payload: Record<string, unknown>) {
  const s = await getSettings();
  let redispatch = false;
  const job = await transaction(async (t) => {
    const job = await lockJob(jobId, t);
    if (!job || job.driverId !== d.userId) throw new HttpError(403, "Not your job");
    const need = (st: JobStatus[]) => {
      if (!st.includes(job.status)) throw new HttpError(400, `Can't do that while the job is ${job.status.replace("_", " ")}`);
    };
    switch (action) {
      case "arrived":
        need(["arriving", "accepted"]);
        setStatus(job, "arrived");
        job.waitingStartedAt = Date.now();
        await notify(job.customerId, "Your driver has arrived", `${d.name.split(" ")[0]} is at ${job.pickup.label}. Free waiting: ${s.freeWaitMin} min.`, `/app/track/${job.id}`, t);
        break;
      case "start_loading": {
        need(["arrived"]);
        const photos = (payload.photos as string[]) ?? [];
        if (photos.length < 2) throw new HttpError(400, "Take at least 2 photos of the items before loading");
        job.proof.pickup = photos.slice(0, 6);
        const waited = job.waitingStartedAt ? Math.floor((Date.now() - job.waitingStartedAt) / 60_000) : 0;
        const billable = waited - s.freeWaitMin;
        if (billable > 0) {
          const amount = billable * s.rateCards[job.vanSize].waitPerMin;
          job.extras.push({ id: uid("x_"), kind: "waiting", label: `Waiting ${billable} min`, amount, status: "approved", at: Date.now() });
          applyExtra(job, amount, s.commission);
        }
        setStatus(job, "loading");
        break;
      }
      case "start_trip":
        need(["loading"]);
        setStatus(job, "in_transit");
        await notify(job.customerId, "On the way", `Your items are on the way to ${job.dropoff.label}.`, `/app/track/${job.id}`, t);
        break;
      case "arrived_dropoff":
        need(["in_transit"]);
        setStatus(job, "unloading");
        break;
      case "complete": {
        need(["unloading"]);
        const photos = (payload.photos as string[]) ?? [];
        if (photos.length < 2) throw new HttpError(400, "Take at least 2 photos at drop-off");
        if (String(payload.pin ?? "") !== job.pin) throw new HttpError(400, "The PIN doesn't match. Ask the customer for the 4-digit code in their app.");
        if (job.extras.some((x) => x.status === "pending")) throw new HttpError(400, "Wait for the customer to answer your price change request");
        job.proof.dropoff = photos.slice(0, 6);
        await completeJob(job, d, t);
        return job;
      }
      case "request_extra": {
        if (!ACTIVE_STATUSES.includes(job.status)) throw new HttpError(400, "Extras can only be added during a job");
        const amount = Math.round(Number(payload.amount) / 10) * 10;
        if (!(amount > 0 && amount <= 20_000)) throw new HttpError(400, "Enter an amount between 10 and 20,000 DA");
        const label = String(payload.label || "Extra item");
        job.extras.push({ id: uid("x_"), kind: (payload.kind as "item" | "stop") ?? "item", label, amount, status: "pending", at: Date.now() });
        await notify(job.customerId, "Approve a price change", `${label}: +${amount} DA`, `/app/track/${job.id}`, t);
        break;
      }
      case "cancel": {
        need(["accepted", "arriving", "arrived"]);
        job.driverId = null;
        job.offer = { driverId: "", expiresAt: 0, declined: [d.userId] };
        setStatus(job, "searching", `Driver ${d.name} cancelled: ${String(payload.reason ?? "")}`);
        await t.execute(sql`update drivers set acceptance = greatest(0.5, acceptance - 0.03) where user_id = ${d.userId}`);
        await notify(job.customerId, "Finding you another driver", "Your driver had to cancel. We're matching you with the next nearest van.", `/app/track/${job.id}`, t);
        redispatch = true;
        break;
      }
      case "rate_customer": {
        if (job.driverRatingOfCustomer) throw new HttpError(400, "You already rated this customer");
        job.driverRatingOfCustomer = Math.max(1, Math.min(5, Number(payload.rating) || 5));
        await applyRating(job.customerId, job.driverRatingOfCustomer, t);
        break;
      }
      default:
        throw new HttpError(400, "Unknown action");
    }
    await saveJob(job, t);
    return job;
  });
  if (redispatch) await dispatch(jobId, "retry");
  return job;
}

/* ---------------- booking ---------------- */
export async function createJob(input: {
  customerId: string; mode: Job["mode"]; vanSize: Job["vanSize"]; helpers: number; category: string; items: Job["items"]; photos: string[];
  pickup: Stop; dropoff: Stop; stops: Stop[]; scheduledAt: number | null; windowStart: number | null; windowEnd: number | null;
  payment: Job["payment"]; promo: string | null; shared: boolean; volumeM3: number; routeId?: string | null; driverId?: string | null;
}, t?: Tx) {
  const s = await getSettings();
  const windowDays = input.windowStart && input.windowEnd ? Math.round((input.windowEnd - input.windowStart) / 86_400_000) : 0;
  const measured = await route([input.pickup, ...input.stops, input.dropoff]);
  const price = quote(
    { pickup: input.pickup, dropoff: input.dropoff, stops: input.stops, vanSize: input.vanSize, helpers: input.helpers, mode: input.mode, windowDays, shared: input.shared, volumeM3: input.volumeM3, promo: input.promo, route: measured },
    s,
  );
  const now = Date.now();
  // Card jobs wait for the payment webhook before matching ("searching" starts in markPaid).
  const awaitingPayment = input.payment === "card";
  const status: JobStatus = input.driverId ? "assigned" : input.mode === "now" ? (awaitingPayment ? "scheduled" : "searching") : input.mode === "scheduled" ? "scheduled" : "open";
  const job: Job = {
    id: uid("j_"), code: `FG-${Math.floor(10000 + Math.random() * 89999)}${now.toString(36).slice(-2).toUpperCase()}`, customerId: input.customerId, driverId: input.driverId ?? null,
    mode: input.mode, status, vanSize: input.vanSize, helpers: input.helpers, category: input.category, items: input.items, photos: input.photos.slice(0, 8),
    pickup: input.pickup, dropoff: input.dropoff, stops: input.stops.slice(0, 5), scheduledAt: input.scheduledAt ?? (awaitingPayment && input.mode === "now" ? now : null), windowStart: input.windowStart,
    windowEnd: input.windowEnd, price, total: price.total, payment: input.payment, promo: input.promo, statusLog: [{ status, at: now, note: awaitingPayment && input.mode === "now" ? "Waiting for card payment" : undefined }],
    pin: String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000)), proof: { pickup: [], dropoff: [] }, rating: null, ratingTags: [], tip: 0,
    driverRatingOfCustomer: null, offer: null, chainId: null, routeId: input.routeId ?? null, shareToken: uid("s") + uid(), extras: [], waitingStartedAt: null,
    cancelReason: null, volumeM3: input.volumeM3, intercity: price.distanceKm > 60, startPos: null, createdAt: now, updatedAt: now,
  };
  const stored = await insertJob(job, t);
  await publish("ops", { type: "job.updated", jobId: job.id, status, at: now });
  if (status === "searching" && !t) await dispatch(job.id, "new");
  return stored;
}

/** Called by the payment webhook once a card job is paid: a "now" job starts matching. */
export async function onPaid(jobId: string) {
  const start = await transaction(async (t) => {
    const job = await lockJob(jobId, t);
    if (!job) return false;
    if (job.mode === "now" && job.status === "scheduled" && !job.driverId) {
      setStatus(job, "searching", "Paid by card");
      await saveJob(job, t);
      return true;
    }
    return false;
  });
  if (start) await dispatch(jobId, "new");
}

/** When a driver commits to a one-way intercity leg, sell his free space at the destination right away. */
export async function autoOnwardCapacity(driver: Driver, job: Job, arriveAt: number, t?: Tx) {
  const fromCity = cityOf(job.dropoff);
  const homeCity = cityOf(driver.home);
  if (fromCity === homeCity) return;
  const { routes } = await import("@fourgo/db");
  const exists = (await listRoutes(and(eq(routes.driverId, driver.userId), eq(routes.status, "open"))))
    .some((r) => r.from.city === fromCity && Math.abs(r.departAt - arriveAt) < 86_400_000);
  if (exists) return;
  await insertRoute({
    id: uid("r_"), driverId: driver.userId, from: { ...job.dropoff, city: fromCity }, to: { ...driver.home, label: driver.home.label, floor: 0, lift: true, city: homeCity },
    departAt: arriveAt + 3_600_000, freeM3: driver.capacityM3, status: "open", createdAt: Date.now(),
  }, t);
}

/* ---------------- views ---------------- */
export async function jobView(job: StoredJob | Job, viewerId: string | null) {
  const d = job.driverId ? await getDriver(job.driverId) : null;
  const pos = d && ACTIVE_STATUSES.includes(job.status) ? livePosition(job, d) : null;
  const isCustomer = viewerId === job.customerId;
  // The assigned driver sees the customer's name and number so they can call; nobody else does.
  const c = viewerId && viewerId === job.driverId ? await getUser(job.customerId) : null;
  const { version: _v, ...rest } = job as StoredJob;
  return {
    ...rest,
    customer: c ? { name: c.name, phone: c.phone, rating: c.rating } : undefined,
    pin: isCustomer ? job.pin : undefined,
    shareToken: isCustomer ? job.shareToken : undefined,
    driver: d
      ? { id: d.userId, name: d.name, rating: d.rating, jobsDone: d.jobsDone, vanModel: d.vanModel, vanColor: d.vanColor, plate: d.plate, vanSize: d.vanSize, verified: d.status === "approved", avatar: d.avatar, phoneMasked: "+213 •• •• •• " + d.phone.slice(-2) }
      : null,
    position: pos,
    capacityM3: VAN_SPECS[job.vanSize].m3,
  };
}

/* ---------------- sweep (Vercel Schedules, every 15 min on Hobby) ---------------- */
export async function sweep() {
  const now = Date.now();
  // 1. release scheduled jobs for matching ahead of pickup. The window covers the sweep cadence plus jitter
  //    (up to 30 min on Hobby), so a job is always released at least ~30 min before its pickup time.
  const releaseMs = Number(process.env.RELEASE_BEFORE_MIN ?? 60) * 60_000;
  const due = await listJobs(and(eq(jobsT.status, "scheduled"), sql`${jobsT.driverId} is null`, lt(jobsT.scheduledAt, now + releaseMs), sql`${jobsT.paymentStatus} <> 'pending'`));
  for (const j of due) {
    await transaction(async (t) => {
      const job = await lockJob(j.id, t);
      if (job?.status !== "scheduled") return;
      setStatus(job, "searching", "Scheduled job released for matching");
      await saveJob(job, t);
    });
    await dispatch(j.id, "sweep");
  }
  // 2. repair searching jobs whose delayed check was lost (instance restart, queue outage)
  const stuck = await listJobs(and(eq(jobsT.status, "searching"), lt(jobsT.updatedAt, now - 45_000)));
  for (const j of stuck) await dispatch(j.id, "sweep");
  // 3. drivers with no GPS for 10 minutes go offline
  await db().execute(sql`update drivers set online = false where online and not sim and location_at < ${now - 10 * 60_000}`);
  return { released: due.length, repaired: stuck.length };
}

export { insertJob, getJob, addMessage };
