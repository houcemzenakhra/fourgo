import { and, eq } from "drizzle-orm";
import { jobs as jobsT } from "@fourgo/db";
import { cityOf, driveMinutes, haversineKm, roadKm, type LatLng } from "@fourgo/core/geo";
import type { Driver, Job } from "@fourgo/core/types";
import { SIZE_RANK, VAN_SPECS } from "@fourgo/core/types";
import { getSettings, listJobs, lockJob, notify, saveJob, uid } from "./repo";
import { autoOnwardCapacity, setStatus } from "./engine";
import { transaction } from "./live";
import { HttpError } from "./http";

const COST_PER_KM = 14; // fuel + wear, DA/km for a cargo van (assumption, set per market)
const HANDLING_MS = 60 * 60000; // loading + unloading allowance per leg
const PICKUP_RADIUS_KM = 60;

export type ChainLeg = {
  job: Pick<Job, "id" | "code" | "category" | "items" | "vanSize" | "volumeM3" | "windowStart" | "windowEnd" | "price"> & {
    from: string; to: string; pickup: Job["pickup"]; dropoff: Job["dropoff"];
  };
  deadheadKm: number;
  loadedKm: number;
  departAt: number;
  arriveAt: number;
  net: number;
};

export type ChainPlan = {
  id: string;
  legs: ChainLeg[];
  earnings: number;
  bonus: number;
  totalKm: number;
  emptyKm: number;
  emptyShare: number;
  homeKm: number;
  hours: number;
  perKm: number;
  vsEmptyReturn: number;
  endsAt: number;
  cities: string[];
};

function fits(job: Job, d: Driver) {
  const vol = job.volumeM3 || VAN_SPECS[job.vanSize].m3 * 0.8;
  return vol <= d.capacityM3 && SIZE_RANK[d.vanSize] >= SIZE_RANK[job.vanSize];
}

export async function driverStartPoint(d: Driver): Promise<{ at: LatLng; time: number }> {
  const assigned = (await listJobs(and(eq(jobsT.driverId, d.userId), eq(jobsT.status, "assigned")))).sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0));
  const last = assigned.at(-1);
  if (last && last.scheduledAt) {
    return { at: last.dropoff, time: last.scheduledAt + driveMinutes(last.price.distanceKm) * 60000 + HANDLING_MS };
  }
  return { at: { lat: d.lat, lng: d.lng }, time: Date.now() };
}

export async function proposeChains(d: Driver, opts: { maxLegs?: number; returnBy?: number; openEnded?: boolean } = {}): Promise<ChainPlan[]> {
  const s = await getSettings();
  const maxLegs = Math.min(4, opts.maxLegs ?? 4);
  const returnBy = opts.returnBy ?? Date.now() + 7 * 86400000;
  const pool = (await listJobs(and(eq(jobsT.status, "open"), eq(jobsT.mode, "flexible")), { limit: 400 })).filter((j) => fits(j, d));
  const start = await driverStartPoint(d);
  const results: ChainPlan[] = [];
  const baseline = roadKm(start.at, d.home) * COST_PER_KM;

  function explore(at: LatLng, time: number, legs: ChainLeg[], used: Set<string>) {
    if (legs.length > 0) record(legs, at);
    if (legs.length >= maxLegs) return;
    const prevHomeDist = haversineKm(at, d.home);
    for (const j of pool) {
      if (used.has(j.id)) continue;
      const deadheadKm = roadKm(at, j.pickup);
      if (haversineKm(at, j.pickup) > PICKUP_RADIUS_KM) continue;
      const reachAt = time + driveMinutes(deadheadKm) * 60000;
      if (j.windowEnd && reachAt > j.windowEnd) continue;
      const departAt = Math.max(reachAt, j.windowStart ?? reachAt);
      const arriveAt = departAt + driveMinutes(j.price.distanceKm) * 60000 + HANDLING_MS;
      if (arriveAt > returnBy) continue;
      const endHomeDist = haversineKm(j.dropoff, d.home);
      // direction rule: once the chain has started, every leg after the first must bring the van closer to home
      if (!opts.openEnded && legs.length > 0 && endHomeDist > prevHomeDist + 30 && legs.length >= 2) continue;
      const leg: ChainLeg = {
        job: {
          id: j.id, code: j.code, category: j.category, items: j.items, vanSize: j.vanSize, volumeM3: j.volumeM3, windowStart: j.windowStart,
          windowEnd: j.windowEnd, price: j.price, from: cityOf(j.pickup), to: cityOf(j.dropoff), pickup: j.pickup, dropoff: j.dropoff,
        },
        deadheadKm, loadedKm: j.price.distanceKm, departAt, arriveAt, net: j.price.driverNet,
      };
      used.add(j.id);
      explore(j.dropoff, arriveAt, [...legs, leg], used);
      used.delete(j.id);
    }
  }

  function record(legs: ChainLeg[], end: LatLng) {
    const homeKm = roadKm(end, d.home);
    const emptyKm = legs.reduce((a, l) => a + l.deadheadKm, 0) + homeKm;
    const loadedKm = legs.reduce((a, l) => a + l.loadedKm, 0);
    const totalKm = emptyKm + loadedKm;
    const net = legs.reduce((a, l) => a + l.net, 0);
    const bonus = legs.length >= 3 ? s.chainBonus : 0;
    const earnings = net + bonus;
    const profit = earnings - totalKm * COST_PER_KM;
    const vsEmptyReturn = Math.round(profit + baseline);
    if (vsEmptyReturn <= 0) return; // only offer chains that beat driving home empty
    const endsAt = legs.at(-1)!.arriveAt + driveMinutes(homeKm) * 60000;
    const hours = Math.max(1, (endsAt - start.time) / 3600000);
    results.push({
      id: legs.map((l) => l.job.id).join("+"), legs, earnings, bonus, totalKm: Math.round(totalKm), emptyKm: Math.round(emptyKm),
      emptyShare: Math.round((emptyKm / Math.max(1, totalKm)) * 100) / 100, homeKm: Math.round(homeKm), hours: Math.round(hours * 10) / 10,
      perKm: Math.round(earnings / Math.max(1, totalKm)), vsEmptyReturn, endsAt,
      cities: [cityOf(legs[0].job.pickup), ...legs.map((l) => l.job.to)],
    });
  }

  explore(start.at, start.time, [], new Set());
  // Rank: completes the loop home first, then earnings per hour on the road
  return results
    .sort((a, b) => {
      const ah = a.homeKm < 60 ? 1 : 0;
      const bh = b.homeKm < 60 ? 1 : 0;
      if (ah !== bh) return bh - ah;
      return b.vsEmptyReturn / b.hours - a.vsEmptyReturn / a.hours;
    })
    .filter((p, i, arr) => arr.findIndex((q) => q.id === p.id) === i)
    .slice(0, 6);
}

/** Accept a whole chain atomically: every leg is locked; if any was taken meanwhile, nothing is assigned. */
export async function acceptChain(d: Driver, jobIds: string[]) {
  const plans = await proposeChains(d);
  const plan = plans.find((p) => p.id === jobIds.join("+"));
  if (!plan) throw new HttpError(409, "This chain is no longer available. Refresh to see the latest offers.");
  const chainId = uid("c_");
  await transaction(async (t) => {
    for (const leg of plan.legs) {
      const job = await lockJob(leg.job.id, t);
      if (!job || job.status !== "open" || job.driverId) throw new HttpError(409, `${leg.job.code} was just taken by another driver`);
      job.driverId = d.userId;
      job.chainId = plan.legs.length > 1 ? chainId : null;
      job.scheduledAt = leg.departAt;
      setStatus(job, "assigned", `Chain ${plan.cities.join(" → ")}`);
      await saveJob(job, t);
      await notify(job.customerId, "Matched with a van heading your way", `${d.name} picks up on ${new Date(leg.departAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}.`, `/app/track/${job.id}`, t);
    }
    const last = plan.legs.at(-1)!;
    const lastJob = await lockJob(last.job.id, t);
    if (plan.homeKm > 60 && lastJob) await autoOnwardCapacity(d, lastJob, last.arriveAt, t);
  });
  return { chainId, plan };
}
