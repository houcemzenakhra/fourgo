import { eq, ne } from "drizzle-orm";
import { jobs as jobsT, routes as routesT } from "@fourgo/db";
import { cityOf } from "@fourgo/core/geo";
import { api, requireUser } from "@/lib/server/http";
import { getSettings, listJobs, listRoutes } from "@/lib/server/repo";

export const GET = api(async () => {
  await requireUser("admin");
  const s = await getSettings();
  const jobs = await listJobs(eq(jobsT.intercity, true), { limit: 5000 });
  const routes = await listRoutes(ne(routesT.status, "done"));
  const pairs = new Map<string, { from: string; to: string; open: number; assigned: number; done: number; routes: number; freeM3: number; unsold24h: number; value: number }>();
  const get = (from: string, to: string) => {
    const k = `${from}>${to}`;
    if (!pairs.has(k)) pairs.set(k, { from, to, open: 0, assigned: 0, done: 0, routes: 0, freeM3: 0, unsold24h: 0, value: 0 });
    return pairs.get(k)!;
  };
  for (const j of jobs) {
    const p = get(cityOf(j.pickup), cityOf(j.dropoff));
    if (j.status === "open") p.open++;
    else if (j.status === "completed") p.done++;
    else if (j.status !== "cancelled") p.assigned++;
    p.value += j.total;
  }
  for (const r of routes) {
    const p = get(r.from.city, r.to.city);
    p.routes++;
    p.freeM3 += r.freeM3;
    if (r.status === "open" && r.departAt - Date.now() < 86400000) p.unsold24h++;
  }
  const rows = [...pairs.entries()].map(([key, p]) => {
    const back = pairs.get(`${p.to}>${p.from}`);
    const demand = p.open + p.assigned + p.done;
    const backDemand = back ? back.open + back.assigned + back.done : 0;
    const imbalance = demand + backDemand ? (demand - backDemand) / (demand + backDemand) : 0;
    const suggested = Math.max(0, Math.min(0.2, Math.round(-imbalance * 0.2 * 100) / 100));
    const fill = p.open + p.assigned ? p.assigned / (p.open + p.assigned) : 0;
    return { key, ...p, demand, backDemand, imbalance: Math.round(imbalance * 100) / 100, discount: s.corridors[key] ?? 0, suggested, fill: Math.round(fill * 100) / 100 };
  });
  return { corridors: rows.sort((a, b) => b.demand + b.routes - (a.demand + a.routes)) };
});
