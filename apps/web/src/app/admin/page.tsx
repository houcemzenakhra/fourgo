"use client";
import Link from "next/link";
import useSWR from "swr";
import { useLive } from "@/lib/live";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Banknote, Gavel, Package, Search, Star, Truck, UserCheck, Coins } from "lucide-react";
import { LiveMap, type MapMarker, type MapRoute } from "@/components/map/LiveMap";
import { Card, StatusBadge, Badge } from "@/components/ui";
import { PageHead } from "@/components/admin/kit";
import { CHART, Gauge, KpiSpark } from "@/components/charts";
import { AnimatedNumber } from "@/components/ui";
import { useI18n } from "@/components/providers";
import { formatDA } from "@/lib/pricing";
import type { Job } from "@/lib/types";

type O = {
  kpis: { liveJobs: number; searching: number; onlineDrivers: number; busyDrivers: number; bookingsToday: number; gmvToday: number; commissionToday: number; matchRate: number; avgRating: number; openDisputes: number; pendingDrivers: number };
  drivers: { id: string; name: string; lat: number; lng: number; heading: number; online: boolean; busy: boolean; vanSize: string; sim: boolean }[];
  jobs: (Job & { position: { lat: number; lng: number; heading: number } | null; stuck: boolean; driver: { name: string } | null })[];
  heat: [number, number][];
};

export default function Ops() {
  const { t } = useI18n();
  const { data, mutate } = useSWR<O>("/api/admin/overview", { refreshInterval: 10000 });
  // Live van positions on the ops map, without refetching the whole overview.
  useLive(["ops"], (e) => {
    if (e.type !== "driver.position") return;
    void mutate((cur) => (cur ? { ...cur, drivers: cur.drivers.map((d) => (d.id === e.driverId ? { ...d, lat: e.lat, lng: e.lng, heading: e.heading, busy: e.busy } : d)) } : cur), { revalidate: false });
  });
  const { data: an } = useSWR<{ series: { bookings: number; gmv: number; commission: number }[] }>("/api/admin/analytics");
  const sp = (k: "bookings" | "gmv" | "commission") => an?.series.slice(-14).map((d) => d[k]);
  const k = data?.kpis;
  const markers: MapMarker[] = [];
  const routes: MapRoute[] = [];
  data?.drivers.filter((d) => d.online && !d.busy).forEach((d) => markers.push({ id: d.id, kind: "dot", lat: d.lat, lng: d.lng, tone: "success", label: `${d.name} · ${d.vanSize}${d.sim ? " (sim)" : ""}` }));
  data?.jobs.forEach((j) => {
    if (j.position) markers.push({ id: `v${j.id}`, kind: "van", lat: j.position.lat, lng: j.position.lng, heading: j.position.heading, label: `${j.code} · ${j.driver?.name ?? ""}` });
    if (j.status === "searching" || j.status === "no_driver") markers.push({ id: `p${j.id}`, kind: "pickup", lat: j.pickup.lat, lng: j.pickup.lng, label: `${j.code} · ${j.stuck ? "unmatched > 3 min" : "searching"}` });
    routes.push({ id: j.id, from: j.pickup, to: j.dropoff, style: j.status === "in_transit" ? "active" : "muted", weight: 3 });
  });
  const alerts = data?.jobs.filter((j) => j.stuck || j.status === "no_driver") ?? [];
  return (
    <div>
      <PageHead title="Live operations" sub="Algiers · updates every 3 seconds" right={<Badge tone="bg-success-soft text-success" dot>Live</Badge>} />
      <div className="grid grid-cols-2 gap-3 px-5 md:grid-cols-4 lg:px-8">
        <KpiSpark label="Live jobs" icon={<Package className="size-4" />} value={<AnimatedNumber value={k?.liveJobs ?? 0} />} />
        <KpiSpark label="Searching" icon={<Search className="size-4" />} value={<AnimatedNumber value={k?.searching ?? 0} />} />
        <KpiSpark label="Vans online" icon={<Truck className="size-4" />} value={<span><AnimatedNumber value={k?.onlineDrivers ?? 0} /> <span className="text-label text-fg-3">· {k?.busyDrivers ?? 0} busy</span></span>} />
        <KpiSpark label="Avg rating · 30 d" icon={<Star className="size-4" />} value={<AnimatedNumber value={k?.avgRating ?? 0} format={(n) => n.toFixed(2)} />} />
        <KpiSpark label="Bookings today" icon={<Package className="size-4" />} value={<AnimatedNumber value={k?.bookingsToday ?? 0} />} spark={sp("bookings")} />
        <KpiSpark label="GMV today" icon={<Banknote className="size-4" />} value={<AnimatedNumber value={k?.gmvToday ?? 0} format={formatDA} />} spark={sp("gmv")} color={CHART.orange} />
        <KpiSpark label="Commission today" icon={<Coins className="size-4" />} value={<AnimatedNumber value={k?.commissionToday ?? 0} format={formatDA} />} spark={sp("commission")} color={CHART.teal} />
        <div className="row-span-1 rounded-[16px] border border-line bg-surface-0 p-3 shadow-card"><Gauge value={k?.matchRate ?? 0} target={0.9} label="matched < 3 min" size={170} /></div>
      </div>
      <div className="grid gap-4 p-5 lg:grid-cols-[1fr_360px] lg:px-8">
        <Card className="h-[560px] overflow-hidden">
          <LiveMap center={{ lat: 36.745, lng: 3.07 }} zoom={12} markers={markers} routes={routes} heat={data?.heat} zoomControl />
        </Card>
        <div className="space-y-4">
          <Card className="p-4">
            <p className="mb-3 flex items-center gap-2 text-label"><AlertTriangle className="size-4 text-[color:var(--warning)]" /> Alerts</p>
            <AnimatePresence initial={false}>
              {alerts.length === 0 && <p className="text-body-m text-fg-3">No unmatched jobs.</p>}
              {alerts.map((j) => (
                <motion.div key={j.id} layout initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                  <Link href={`/admin/jobs?id=${j.id}`} className="mb-2 block rounded-[12px] bg-warning-soft p-3">
                    <p className="text-label">{j.code} · {j.status === "no_driver" ? "No driver found" : "Unmatched > 3 min"}</p>
                    <p className="truncate text-caption text-fg-2">{j.pickup.label} → {j.dropoff.label}</p>
                  </Link>
                </motion.div>
              ))}
            </AnimatePresence>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href="/admin/drivers?status=pending" className="flex items-center gap-2 rounded-[12px] bg-surface-1 p-3 text-label"><UserCheck className="size-4 text-info" /> {k?.pendingDrivers ?? 0} to verify</Link>
              <Link href="/admin/disputes" className="flex items-center gap-2 rounded-[12px] bg-surface-1 p-3 text-label"><Gavel className="size-4 text-danger" /> {k?.openDisputes ?? 0} disputes</Link>
            </div>
          </Card>
          <Card className="max-h-[352px] overflow-y-auto p-4">
            <p className="mb-2 text-label">Live jobs</p>
            {data?.jobs.length === 0 && <p className="text-body-m text-fg-3">No live jobs. Book one from the customer app to watch it here.</p>}
            {data?.jobs.map((j) => (
              <Link key={j.id} href={`/admin/jobs?id=${j.id}`} className="flex items-center gap-3 rounded-[10px] px-2 py-2.5 hover:bg-surface-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label">{j.code} · {j.pickup.label} → {j.dropoff.label}</p>
                  <p className="truncate text-caption text-fg-3">{j.driver?.name ?? "No driver yet"} · {formatDA(j.total)}</p>
                </div>
                <StatusBadge status={j.status} label={t(`status.${j.status}` as never)} />
              </Link>
            ))}
          </Card>
        </div>
      </div>
    </div>
  );
}
