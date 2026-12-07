import { and, eq, inArray, sql } from "drizzle-orm";
import { db, drivers as driversT, jobs as jobsT } from "@fourgo/db";
import { curve, pointAlong, roadKm } from "@fourgo/core/geo";
import type { Driver, Job, JobStatus } from "@fourgo/core/types";
import { ACTIVE_STATUSES } from "@fourgo/core/types";
import { kv } from "@fourgo/services/redis";
import { acceptOffer, completeJob, recordGps, setStatus } from "./engine";
import { getDriver, listJobs, lockJob, saveJob } from "./repo";
import { transaction } from "./live";

/**
 * Demo drivers for local development and staging (SIMULATOR=1). They go through exactly the same
 * dispatch, accept and lifecycle code as real drivers; only their decisions and GPS are generated.
 * Never enabled in production: real customers must not be matched with drivers that don't exist.
 * The clock is accelerated so a full move plays out in about 3 minutes.
 */
const ACCEPT_AFTER_MS = 4_500;
const LOADING_MS = 18_000;
const UNLOADING_MS = 12_000;
const ARRIVED_WAIT_MS = 7_000;
const arriveMs = (km: number) => Math.min(60_000, Math.max(20_000, km * 7_000));
const transitMs = (km: number) => Math.min(100_000, Math.max(30_000, km * 3_500));

function samplePhoto(label: string, hue: number) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='hsl(${hue},35%,78%)'/><stop offset='1' stop-color='hsl(${hue + 30},30%,58%)'/></linearGradient></defs><rect width='400' height='300' fill='url(#g)'/><rect x='70' y='120' width='120' height='110' rx='6' fill='hsl(${hue},25%,45%)' opacity='.75'/><rect x='200' y='90' width='130' height='140' rx='6' fill='hsl(${hue},25%,38%)' opacity='.75'/><text x='20' y='34' font-family='Arial' font-size='18' font-weight='700' fill='white'>${label}</text><text x='20' y='280' font-family='Arial' font-size='13' fill='white'>${new Date().toISOString().slice(0, 16).replace("T", " ")} · demo photo</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const lastAt = (job: Job, s: JobStatus) => {
  for (let i = job.statusLog.length - 1; i >= 0; i--) if (job.statusLog[i].status === s) return job.statusLog[i].at;
  return 0;
};

async function step() {
  const now = Date.now();
  // 1. keep online demo drivers "fresh" so dispatch sees them (every 30 s)
  if (await kv.setNx("sim:fresh", "1", 30)) {
    await db().execute(sql`update drivers set location_at = ${now} where sim and online`);
  }

  // 2. accept offers made to demo drivers after a human-like pause
  const offered = await db().select({ id: jobsT.id, offer: jobsT.offer, d: driversT.userId }).from(jobsT)
    .innerJoin(driversT, eq(driversT.userId, jobsT.offerDriverId))
    .where(and(eq(jobsT.status, "searching"), eq(driversT.sim, true)));
  for (const o of offered) {
    if (!o.offer || o.offer.expiresAt - 20_000 + ACCEPT_AFTER_MS > now) continue;
    const d = await getDriver(o.d);
    if (d) await acceptOffer(o.id, d).catch(() => {});
  }

  // 3. drive active demo jobs through their lifecycle and stream positions
  const active = await db().select({ id: jobsT.id }).from(jobsT).innerJoin(driversT, eq(driversT.userId, jobsT.driverId))
    .where(and(inArray(jobsT.status, ACTIVE_STATUSES), eq(driversT.sim, true)));
  for (const { id } of active) await advance(id, now);
}

async function advance(jobId: string, now: number) {
  let moveTo: { lat: number; lng: number; heading: number } | null = null;
  let driverId = "";
  await transaction(async (t) => {
    const job = await lockJob(jobId, t);
    if (!job?.driverId) return;
    const d = (await getDriver(job.driverId, t)) as Driver;
    driverId = d.userId;
    const pickKm = roadKm(job.startPos ?? d, job.pickup);
    const tripKm = job.price.distanceKm;
    const before = job.statusLog.length;
    if (job.status === "arriving" && now - lastAt(job, "arriving") > arriveMs(pickKm)) {
      setStatus(job, "arrived");
      job.waitingStartedAt = now;
    } else if (job.status === "arrived" && now - lastAt(job, "arrived") > ARRIVED_WAIT_MS) {
      setStatus(job, "loading");
      job.proof.pickup = [samplePhoto("Pickup · photo 1", 25), samplePhoto("Pickup · photo 2", 200)];
    } else if (job.status === "loading" && now - lastAt(job, "loading") > LOADING_MS) {
      setStatus(job, "in_transit");
    } else if (job.status === "in_transit" && now - lastAt(job, "in_transit") > transitMs(tripKm)) {
      setStatus(job, "unloading");
      job.proof.dropoff = [samplePhoto("Drop-off · photo 1", 140), samplePhoto("Drop-off · photo 2", 260)];
    } else if (job.status === "unloading" && now - lastAt(job, "unloading") > UNLOADING_MS) {
      await completeJob(job, d, t);
      return;
    }
    if (job.statusLog.length !== before) await saveJob(job, t);
    if (job.status === "arriving") moveTo = pointAlong(curve(job.startPos ?? d, job.pickup), Math.min(1, (now - lastAt(job, "arriving")) / arriveMs(pickKm)));
    if (job.status === "in_transit") moveTo = pointAlong(curve(job.pickup, job.dropoff), Math.min(1, (now - lastAt(job, "in_transit")) / transitMs(tripKm)));
  });
  if (moveTo && driverId) await recordGps(driverId, moveTo);
}

declare global {
  var __fourgoSim: NodeJS.Timeout | undefined;
}

export function startSimulator() {
  if (globalThis.__fourgoSim) return;
  if (process.env.NODE_ENV === "production" && process.env.SIMULATOR_IN_PRODUCTION !== "1") return;
  let running = false;
  globalThis.__fourgoSim = setInterval(async () => {
    if (running) return;
    running = true;
    try { await step(); } catch (e) { console.error("[sim]", (e as Error).message); } finally { running = false; }
  }, 1500);
  globalThis.__fourgoSim.unref?.();
  console.info("[sim] demo drivers running");
}

export { listJobs };
