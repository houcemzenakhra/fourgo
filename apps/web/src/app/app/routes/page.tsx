"use client";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Leaf, Star, Truck, CalendarDays, Boxes } from "lucide-react";
import { LiveMap } from "@/components/map/LiveMap";
import { AddressSearch } from "@/components/customer/AddressPicker";
import { Badge, Button, Card, Chip, EmptyState, Modal, Skeleton, Stepper, VanArt, cn } from "@/components/ui";
import { useI18n, useToast } from "@/components/providers";
import { call, fmtDate, fmtTime, useMe } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import type { PostedRoute, PriceBreakdown, Stop, VanSize } from "@/lib/types";

type R = PostedRoute & { driver: { name: string; rating: number; jobsDone: number; vanModel: string; vanSize: VanSize; capacityM3: number } | null };

function RoutesInner() {
  const { t, lang } = useI18n();
  const params = useSearchParams();
  const { data } = useSWR<{ routes: R[] }>("/api/routes", { refreshInterval: 15000 });
  const [from, setFrom] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(params.get("id"));
  const cities = useMemo(() => [...new Set((data?.routes ?? []).map((r) => r.from.city))], [data]);
  const list = (data?.routes ?? []).filter((r) => !from || r.from.city === from);
  const route = data?.routes.find((r) => r.id === sel) ?? null;

  return (
    <div className="mx-auto max-w-6xl px-5 pt-[max(1.5rem,env(safe-area-inset-top))] lg:pt-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="text-title-l">{t("routes.title")}</h1>
          <p className="mt-1 text-body-m text-fg-2">{t("routes.sub")}</p>
          <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar">
            <Chip active={!from} onClick={() => setFrom(null)}>All</Chip>
            {cities.map((c) => <Chip key={c} active={from === c} onClick={() => setFrom(c)}>From {c}</Chip>)}
          </div>
          <div className="mt-4 space-y-3">
            {!data && [0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}
            {data && list.length === 0 && <EmptyState icon={<Truck className="size-9" />} title="No posted routes" body="Try a flexible booking instead: we'll match you when a van heads your way." />}
            {list.map((r, i) => (
              <motion.button key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} onClick={() => setSel(r.id)} className="block w-full text-start">
                <Card className={cn("p-4 transition-colors hover:bg-surface-1", sel === r.id && "border-brand ring-2 ring-brand/20")}>
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-2 text-title-m">{r.from.city} <ArrowRight className="size-4 text-fg-3 rtl:rotate-180" /> {r.to.city}</p>
                    <Badge tone="bg-success-soft text-success">{t("routes.free", { m3: r.freeM3 })}</Badge>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-label text-fg-2"><CalendarDays className="size-4" /> {fmtDate(r.departAt, lang)} · {fmtTime(r.departAt, lang)}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <p className="flex items-center gap-1 text-caption text-fg-2">{r.driver?.name} · <Star className="size-3 fill-[var(--warning)] text-[color:var(--warning)]" /> {r.driver?.rating.toFixed(2)} · {r.driver?.jobsDone} jobs</p>
                    <span className="text-caption text-fg-3">{r.driver?.vanModel}</span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-success" style={{ width: `${(r.freeM3 / (r.driver?.capacityM3 ?? 12)) * 100}%` }} />
                  </div>
                </Card>
              </motion.button>
            ))}
          </div>
        </div>
        <div className="hidden h-[calc(100dvh-140px)] overflow-hidden rounded-[20px] border border-line lg:sticky lg:top-24 lg:block">
          <LiveMap
            center={{ lat: 36.2, lng: 3.6 }}
            zoom={7}
            fit={route ? [route.from, route.to] : list.flatMap((r) => [r.from, r.to])}
            markers={list.flatMap((r) => [{ id: `${r.id}f`, kind: "city" as const, lat: r.from.lat, lng: r.from.lng, label: r.from.city, tone: "ink" as const }, { id: `${r.id}t`, kind: "city" as const, lat: r.to.lat, lng: r.to.lng, label: r.to.city }])}
            routes={list.map((r) => ({ id: r.id, from: r.from, to: r.to, style: r.id === sel ? ("chain" as const) : ("muted" as const), weight: r.id === sel ? 5 : 3 }))}
            padding={[40, 40, 40, 40]}
          />
        </div>
      </div>
      <BookOnRoute route={route} onClose={() => setSel(null)} />
    </div>
  );
}

function BookOnRoute({ route, onClose }: { route: R | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const { user } = useMe();
  const [pickup, setPickup] = useState<Stop | null>(null);
  const [dropoff, setDropoff] = useState<Stop | null>(null);
  const [m3, setM3] = useState(1);
  const [busy, setBusy] = useState(false);
  const { data: q } = useSWR<{ quotes: Record<VanSize, PriceBreakdown> }>(
    route && pickup && dropoff ? ["/api/quote", route.id, pickup.lat, dropoff.lat, m3] : null,
    () => call("/api/quote", { body: { pickup, dropoff, vanSize: route!.driver?.vanSize ?? "L", helpers: 0, mode: "flexible", windowDays: 1, shared: true, volumeM3: m3 } }),
  );
  const price = route && q ? q.quotes[route.driver?.vanSize ?? "L"] : null;
  async function book() {
    if (!user) return router.push("/login?next=/app/routes");
    if (!route || !pickup || !dropoff) return;
    setBusy(true);
    try {
      const r = await call<{ job: { id: string } }>("/api/jobs", {
        body: { mode: "flexible", vanSize: route.driver?.vanSize ?? "L", helpers: 0, category: "boxes", items: [], photos: [], pickup, dropoff, stops: [], scheduledAt: null, windowStart: route.departAt, windowEnd: route.departAt + 86400000, payment: "cash", promo: null, shared: true, volumeM3: m3, routeId: route.id },
      });
      toast("success", "Space booked on this van");
      router.push(`/app/track/${r.job.id}`);
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={!!route} onClose={onClose} title={route ? `${route.from.city} → ${route.to.city}` : ""}>
      {route && (
        <div className="space-y-4">
          <p className="text-body-m text-fg-2">{t("routes.departs")} {fmtDate(route.departAt, lang)} · {fmtTime(route.departAt, lang)} with {route.driver?.name}. Pickup in {route.from.city}, delivery in {route.to.city}.</p>
          <AddressSearch icon="pickup" label={`Pickup in ${route.from.city}`} value={pickup} onPick={setPickup} />
          <AddressSearch icon="dropoff" label={`Drop-off in ${route.to.city}`} value={dropoff} onPick={setDropoff} />
          <div className="flex items-center justify-between rounded-[12px] border border-line p-3">
            <span className="flex items-center gap-2 text-body-m"><Boxes className="size-5 text-fg-2" /> Space you need</span>
            <span className="flex items-center gap-2"><Stepper value={m3} onChange={setM3} min={1} max={Math.floor(route.freeM3)} label="cubic metres" /> <span className="text-label text-fg-2">m³</span></span>
          </div>
          <AnimatePresence>
            {price && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <Card className="flex items-center gap-3 p-4">
                  <div className="w-16 text-fg"><VanArt size={route.driver?.vanSize ?? "L"} active className="h-8 w-16" /></div>
                  <div className="flex-1">
                    <p className="text-title-m tabular">{formatDA(price.total)}</p>
                    <p className="flex items-center gap-1 text-caption text-success"><Leaf className="size-3.5" /> {price.discountLabel}</p>
                  </div>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
          <Button full size="lg" disabled={!price} loading={busy} onClick={book}>{t("routes.book")}{price ? ` · ${formatDA(price.total)}` : ""}</Button>
        </div>
      )}
    </Modal>
  );
}

export default function RoutesPage() {
  return (
    <Suspense>
      <RoutesInner />
    </Suspense>
  );
}
