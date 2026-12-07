"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Clock, Gauge, Home, Layers, Leaf, Plus, Route, Sparkles, TrendingUp, Truck, CalendarDays, X } from "lucide-react";
import { LiveMap, type MapMarker } from "@/components/map/LiveMap";
import { AnimatedNumber, Badge, Button, Card, EmptyState, Modal, Segmented, Skeleton, SuccessCheck, Toggle, cn } from "@/components/ui";
import { DriverNav } from "../DriverNav";
import { useI18n, useToast } from "@/components/providers";
import { call, fmtDate, fmtTime } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import { PLACES } from "@/lib/geo";
import type { Job, PostedRoute } from "@/lib/types";

type Leg = { job: { id: string; code: string; category: string; items: Job["items"]; from: string; to: string; pickup: Job["pickup"]; dropoff: Job["dropoff"]; price: Job["price"]; volumeM3: number }; deadheadKm: number; loadedKm: number; departAt: number; arriveAt: number; net: number };
type Plan = { id: string; legs: Leg[]; earnings: number; bonus: number; totalKm: number; emptyKm: number; emptyShare: number; homeKm: number; hours: number; perKm: number; vsEmptyReturn: number; endsAt: number; cities: string[] };
type ChainsRes = { plans: Plan[]; start: { at: { lat: number; lng: number }; time: number; city: string }; home: { lat: number; lng: number; label: string } };
type MyRoute = PostedRoute & { matches: Job[]; booked: Job[] };
const LEG_COLORS = ["#ff6b1a", "#16255c", "#0fb5a2", "#8a94ab"];

export default function PlanWeek() {
  const { lang } = useI18n();
  const toast = useToast();
  const [days, setDays] = useState(7);
  const [open, setOpen] = useState(false);
  const { data, mutate, isLoading } = useSWR<ChainsRes>(`/api/driver/chains?days=${days}&open=${open ? 1 : 0}`);
  const { data: mine, mutate: mutateRoutes } = useSWR<{ routes: MyRoute[] }>("/api/driver/routes");
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Plan | null>(null);
  const [post, setPost] = useState(false);
  const plan = data?.plans[sel] ?? null;

  const markers: MapMarker[] = useMemo(() => {
    if (!data) return [];
    const m: MapMarker[] = [{ id: "home", kind: "home", ...data.home, label: `Home · ${data.home.label}` }, { id: "start", kind: "van", ...data.start.at, tone: "ink" }];
    plan?.legs.forEach((l, i) => {
      m.push({ id: `p${i}`, kind: "city", lat: l.job.pickup.lat, lng: l.job.pickup.lng, label: `${i + 1}. ${l.job.from}` });
    });
    if (plan) m.push({ id: "end", kind: "dropoff", ...plan.legs.at(-1)!.job.dropoff, label: plan.cities.at(-1) });
    return m;
  }, [data, plan]);

  async function accept() {
    if (!plan) return;
    setBusy(true);
    try {
      await call("/api/driver/chains", { body: { jobIds: plan.legs.map((l) => l.job.id) } });
      setDone(plan);
      mutate();
      mutateRoutes();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DriverNav />
      <div className="mx-auto max-w-6xl px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] lg:pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-label text-accent-ink"><Sparkles className="size-4" /> Route chaining</p>
            <h1 className="mt-1 text-title-l">Plan my week</h1>
            <p className="mt-1 max-w-xl text-body-m text-fg-2">
              From <b>{data?.start.city ?? "…"}</b>{data && data.start.time > Date.now() + 3600000 ? ` (free ${fmtDate(data.start.time, lang)})` : ""}, back home to <b>{data?.home.label ?? "…"}</b>. Each chain only shows if it beats driving home empty.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-label text-fg-2">Home within</span>
            <Segmented size="sm" value={String(days) as "3" | "5" | "7"} onChange={(v) => { setDays(Number(v)); setSel(0); }} options={[{ value: "3", label: "3 days" }, { value: "5", label: "5 days" }, { value: "7", label: "7 days" }]} className="w-72" />
            <label className="flex items-center gap-2 text-label text-fg-2"><Toggle checked={open} onChange={(v) => { setOpen(v); setSel(0); }} label="Open-ended routes" /> Open-ended</label>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="space-y-3">
            {isLoading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}
            {data && data.plans.length === 0 && <EmptyState icon={<Route className="size-9" />} title="No chains beat an empty return yet" body="Post your route below and Fourgo will sell your free space." />}
            {data?.plans.map((p, i) => (
              <motion.button key={p.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} onClick={() => setSel(i)} className="block w-full text-start">
                <Card className={cn("p-4 transition-all", sel === i ? "border-brand ring-2 ring-brand/20" : "hover:bg-surface-1")}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-body-m font-semibold">
                      {p.cities.map((c, k) => (
                        <span key={k} className="flex items-center gap-1.5">
                          {k > 0 && <ArrowRight className="size-3.5 text-fg-3 rtl:rotate-180" />}
                          <span className={cn(k === p.cities.length - 1 && p.homeKm < 60 && "text-success")}>{c}</span>
                        </span>
                      ))}
                    </div>
                    {i === 0 && <Badge tone="bg-brand text-ink">Best</Badge>}
                  </div>
                  <div className="mt-3 flex items-end justify-between">
                    <div>
                      <p className="text-caption text-fg-2">{p.legs.length} paid legs{p.bonus ? ` + ${formatDA(p.bonus)} chain bonus` : ""}</p>
                      <p className="text-title-l tabular">{formatDA(p.earnings)}</p>
                    </div>
                    <div className="text-end">
                      <p className="text-caption text-fg-2">vs driving home empty</p>
                      <p className="text-body-l font-bold text-success tabular">+{formatDA(p.vsEmptyReturn)}</p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="flex h-2 overflow-hidden rounded-full bg-surface-2">
                      <motion.div className="h-full bg-success" initial={{ width: 0 }} animate={{ width: `${(1 - p.emptyShare) * 100}%` }} transition={{ duration: 0.8, delay: 0.1 }} />
                    </div>
                    <div className="mt-1.5 flex justify-between text-caption text-fg-2">
                      <span>{Math.round((1 - p.emptyShare) * 100)}% of {p.totalKm} km paid</span>
                      <span>{p.emptyKm} km empty · {p.hours} h · {p.perKm} DA/km</span>
                    </div>
                  </div>
                </Card>
              </motion.button>
            ))}
          </div>

          <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="h-72 overflow-hidden rounded-[20px] border border-line lg:h-80">
              <LiveMap
                zoom={6}
                center={{ lat: 36.3, lng: 3.6 }}
                markers={markers}
                routes={plan ? plan.legs.flatMap((l, i) => [{ id: `dh${i}`, from: i === 0 ? data!.start.at : plan.legs[i - 1].job.dropoff, to: l.job.pickup, style: "dashed" as const, color: "#9aa4b5", weight: 3 }, { id: `l${i}`, from: l.job.pickup, to: l.job.dropoff, style: "chain" as const, color: LEG_COLORS[i % 4] }]) : []}
                fit={plan ? [data!.start.at, ...plan.legs.flatMap((l) => [l.job.pickup, l.job.dropoff]), data!.home] : data ? [data.start.at, data.home] : undefined}
                padding={[30, 30, 30, 30]}
              />
            </div>
            <AnimatePresence mode="wait">
              {plan && (
                <motion.div key={plan.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <Card className="p-5">
                    <div className="grid grid-cols-4 gap-2 text-center">
                      {[
                        { i: <TrendingUp className="size-4" />, l: "Earnings", v: formatDA(plan.earnings) },
                        { i: <Gauge className="size-4" />, l: "Empty km", v: `${plan.emptyKm}` },
                        { i: <Clock className="size-4" />, l: "Hours", v: `${plan.hours}` },
                        { i: <Home className="size-4" />, l: "From home", v: `${plan.homeKm} km` },
                      ].map((s) => (
                        <div key={s.l} className="rounded-[12px] bg-surface-1 p-2.5">
                          <p className="flex items-center justify-center gap-1 text-caption text-fg-2">{s.i}{s.l}</p>
                          <p className="mt-0.5 text-label tabular">{s.v}</p>
                        </div>
                      ))}
                    </div>
                    <ol className="relative mt-5 space-y-4 ps-7">
                      <span className="absolute inset-y-2 start-[11px] w-0.5 bg-surface-2" />
                      {plan.legs.map((l, i) => (
                        <li key={l.job.id} className="relative">
                          <span className="absolute -start-7 top-0.5 flex size-6 items-center justify-center rounded-full text-caption font-bold text-white" style={{ background: LEG_COLORS[i % 4] }}>{i + 1}</span>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-body-m font-semibold">{l.job.from} → {l.job.to}</p>
                              <p className="text-caption text-fg-2">{fmtDate(l.departAt, lang)} {fmtTime(l.departAt, lang)} → {fmtDate(l.arriveAt, lang)} {fmtTime(l.arriveAt, lang)}</p>
                              <p className="truncate text-caption text-fg-3">{l.job.items.map((x) => `${x.qty}× ${x.label}`).join(", ") || l.job.category} · {l.loadedKm} km{l.deadheadKm > 5 ? ` · ${l.deadheadKm} km to pickup` : ""}</p>
                            </div>
                            <span className="shrink-0 text-body-m font-bold text-success tabular">+{formatDA(l.net)}</span>
                          </div>
                        </li>
                      ))}
                      <li className="relative">
                        <span className="absolute -start-7 top-0.5 flex size-6 items-center justify-center rounded-full bg-success text-white"><Home className="size-3.5" /></span>
                        <p className="text-body-m font-semibold">{plan.homeKm < 60 ? `Home in ${data?.home.label}` : `${plan.homeKm} km from home`}</p>
                        <p className="text-caption text-fg-2">{fmtDate(plan.endsAt, lang)} · {fmtTime(plan.endsAt, lang)}</p>
                      </li>
                    </ol>
                    <Button full size="lg" className="mt-5" loading={busy} onClick={accept} icon={<Layers className="size-5" />}>Accept chain · {formatDA(plan.earnings)}</Button>
                    <p className="mt-2 text-center text-caption text-fg-3">Customers are notified. If the chain doesn&apos;t end at home, your free space on the way back goes on sale.</p>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* posted routes */}
        <div className="mt-10 flex items-center justify-between">
          <h2 className="text-title-m">My posted routes</h2>
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setPost(true)}>Post a route</Button>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {mine?.routes.length === 0 && <p className="text-body-m text-fg-3">No routes yet. Post the trips you&apos;re already making and Fourgo fills your van.</p>}
          {mine?.routes.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-body-l font-semibold"><Truck className="size-5 text-accent-ink" />{r.from.city} → {r.to.city}</p>
                <Badge tone={r.status === "open" ? "bg-success-soft text-success" : undefined}>{r.status === "open" ? `${r.freeM3} m³ free` : r.status}</Badge>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-label text-fg-2"><CalendarDays className="size-4" />{fmtDate(r.departAt, lang)} · {fmtTime(r.departAt, lang)} · {r.booked.length} booked</p>
              {r.matches.length > 0 && (
                <div className="mt-3 space-y-2">
                  <p className="text-caption text-fg-2">Matching jobs</p>
                  {r.matches.slice(0, 3).map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 rounded-[10px] bg-surface-1 p-2.5">
                      <span className="min-w-0 truncate text-label">{m.pickup.label} → {m.dropoff.label}</span>
                      <button
                        className="shrink-0 text-label text-accent-ink"
                        onClick={() => call("/api/driver/routes", { method: "PATCH", body: { routeId: r.id, jobId: m.id } }).then(() => { toast("success", "Added to your route"); mutateRoutes(); mutate(); }).catch((e) => toast("error", e.message))}
                      >
                        +{formatDA(m.price.driverNet)}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <button className="mt-3 flex items-center gap-1 text-caption text-fg-3 hover:text-danger" onClick={() => call("/api/driver/routes", { method: "PATCH", body: { routeId: r.id, close: true } }).then(() => mutateRoutes())}><X className="size-3.5" />Close route</button>
            </Card>
          ))}
        </div>
      </div>

      <PostRoute open={post} onClose={() => setPost(false)} onDone={() => { mutateRoutes(); setPost(false); }} />
      <Modal open={!!done} onClose={() => setDone(null)}>
        {done && (
          <div className="flex flex-col items-center py-4 text-center">
            <SuccessCheck />
            <p className="mt-4 text-title-l">Chain accepted</p>
            <p className="mt-1 text-body-m text-fg-2">{done.cities.join(" → ")}</p>
            <p className="mt-3 text-display text-success"><AnimatedNumber value={done.earnings} format={(n) => formatDA(n)} /></p>
            <p className="mt-1 flex items-center gap-1.5 text-label text-success"><Leaf className="size-4" /> {Math.round((1 - done.emptyShare) * 100)}% of kilometres paid</p>
            <Button className="mt-6" onClick={() => (location.href = "/driver")}>See upcoming jobs</Button>
          </div>
        )}
      </Modal>
    </>
  );
}

function PostRoute({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const cities = PLACES.filter((p) => p.kind === "city" || p.id === "alg-centre");
  const [from, setFrom] = useState("alg-centre");
  const [to, setTo] = useState("annaba");
  const [date, setDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [time, setTime] = useState("07:00");
  const [m3, setM3] = useState(6);
  const [busy, setBusy] = useState(false);
  const sel = "h-12 w-full rounded-[10px] border border-line bg-surface-0 px-3 text-body-m outline-none focus:border-brand";
  return (
    <Modal open={open} onClose={onClose} title="Post a route">
      <div className="grid grid-cols-2 gap-3">
        <label className="text-label text-fg-2">From<select className={sel + " mt-1.5"} value={from} onChange={(e) => setFrom(e.target.value)}>{cities.map((c) => <option key={c.id} value={c.id}>{c.city}</option>)}</select></label>
        <label className="text-label text-fg-2">To<select className={sel + " mt-1.5"} value={to} onChange={(e) => setTo(e.target.value)}>{cities.map((c) => <option key={c.id} value={c.id}>{c.city}</option>)}</select></label>
        <label className="text-label text-fg-2">Date<input type="date" className={sel + " mt-1.5"} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="text-label text-fg-2">Departure<input type="time" className={sel + " mt-1.5"} value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <label className="mt-4 block text-label text-fg-2">Free space: {m3} m³<input type="range" min={1} max={12} value={m3} onChange={(e) => setM3(Number(e.target.value))} className="mt-2 w-full accent-[var(--brand)]" /></label>
      <Button full className="mt-5" loading={busy} onClick={async () => {
        setBusy(true);
        try {
          await call("/api/driver/routes", { body: { from, to, departAt: new Date(`${date}T${time}`).getTime(), freeM3: m3 } });
          toast("success", "Route posted. Customers can now book your free space.");
          onDone();
        } catch (e) {
          toast("error", (e as Error).message);
        } finally {
          setBusy(false);
        }
      }}>Post route</Button>
    </Modal>
  );
}
