"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft, Plus, X, Boxes, Sofa, Package, Building, Truck, Users, CalendarClock, Zap, Leaf, ChevronDown, Banknote, CreditCard, Wallet, Tag, Lock, Info, MapPin,
} from "lucide-react";
import { LiveMap, type MapMarker } from "@/components/map/LiveMap";
import { AddressSearch, StopDetails, SwapButton, nearestPlace, placeToStop } from "@/components/customer/AddressPicker";
import { AnimatedNumber, Badge, Button, Card, Chip, MapSheet, PhotoPicker, Segmented, Stepper, VanArt, cn, Toggle } from "@/components/ui";
import { useI18n, useToast } from "@/components/providers";
import { call, fmtDate, useMe } from "@/lib/client";
import { draftVolume, resetDraft, useDraft, type Draft } from "@/lib/draft";
import { formatDA } from "@/lib/pricing";
import { CATALOG, QUICK_CATEGORIES, VAN_SPECS, recommendVan, type PriceBreakdown, type VanSize, type Stop } from "@/lib/types";

type QuoteRes = { quotes: Record<VanSize, PriceBreakdown>; flexible: PriceBreakdown; flexibleWide: PriceBreakdown; lockedUntil: number; freeWaitMin: number };
const CAT_ICON: Record<string, React.ReactNode> = { boxes: <Boxes className="size-5" />, item: <Sofa className="size-5" />, studio: <Package className="size-5" />, flat2: <Building className="size-5" />, flat3: <Truck className="size-5" /> };

function BookInner() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useMe();
  const [d, set] = useDraft();
  const [step, setStep] = useState(() => Number(params.get("step") ?? 0));
  const [dir, setDir] = useState(1);
  const [pinFor, setPinFor] = useState<"pickup" | "dropoff" | null>(null);
  const [quote, setQuote] = useState<QuoteRes | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const volume = draftVolume(d, QUICK_CATEGORIES);
  const recommended = recommendVan(volume || 1);
  const van: VanSize = d.vanSize ?? recommended;
  const windowDays = d.mode === "flexible" ? d.windowDays : 0;

  // live quote
  useEffect(() => {
    if (!d.pickup || !d.dropoff) return;
    setQuoting(true);
    const ctl = setTimeout(() => {
      call<QuoteRes>("/api/quote", {
        body: { pickup: d.pickup, dropoff: d.dropoff, stops: d.stops, vanSize: van, helpers: d.helpers, mode: d.mode, windowDays, shared: d.shared && d.mode === "flexible", volumeM3: volume, promo: d.promo },
      })
        .then(setQuote)
        .catch((e) => toast("error", e.message))
        .finally(() => setQuoting(false));
    }, 180);
    return () => clearTimeout(ctl);
  }, [d.pickup, d.dropoff, d.stops, d.helpers, d.mode, windowDays, d.shared, d.promo, van, volume, toast]);

  const go = (n: number) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
  };
  const price = quote?.quotes[van];

  const markers: MapMarker[] = useMemo(() => {
    const m: MapMarker[] = [];
    if (d.pickup) m.push({ id: "p", kind: "pickup", ...d.pickup, label: d.pickup.label });
    d.stops.forEach((s, i) => m.push({ id: `s${i}`, kind: "stop", ...s, label: s.label }));
    if (d.dropoff) m.push({ id: "d", kind: "dropoff", ...d.dropoff, label: d.dropoff.label });
    return m;
  }, [d.pickup, d.dropoff, d.stops]);
  const pts = [d.pickup, ...d.stops, d.dropoff].filter(Boolean) as Stop[];

  async function submit() {
    if (!d.pickup || !d.dropoff || !price) return;
    if (!user) {
      router.push(`/login?next=${encodeURIComponent("/app/book?step=2")}`);
      return;
    }
    setSubmitting(true);
    try {
      const now = Date.now();
      const r = await call<{ job: { id: string }; checkoutUrl: string | null }>("/api/jobs", {
        body: {
          mode: d.mode, vanSize: van, helpers: d.helpers, category: d.category ?? "custom", items: d.items, photos: d.photos,
          pickup: d.pickup, dropoff: d.dropoff, stops: d.stops,
          scheduledAt: d.mode === "scheduled" ? d.scheduledAt : null,
          windowStart: d.mode === "flexible" ? now + 30 * 60000 : null,
          windowEnd: d.mode === "flexible" ? now + Math.max(0.5, d.windowDays) * 86400000 : null,
          payment: d.payment, promo: d.promo, shared: d.shared && d.mode === "flexible", volumeM3: volume, routeId: d.routeId,
        },
      });
      navigator.vibrate?.(20);
      resetDraft();
      // Card (CIB / Edahabia): finish paying on the hosted page; matching starts when the payment is confirmed.
      if (r.checkoutUrl) window.location.assign(r.checkoutUrl);
      else router.replace(`/app/track/${r.job.id}`);
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const canNext = step === 0 ? !!(d.pickup && d.dropoff) : step === 1 ? !!(d.category || d.items.length) : !!price && (d.mode !== "scheduled" || !!d.scheduledAt);
  const footer = (
    <div className="flex items-center gap-3">
      {step === 2 && price ? (
        <Button full size="lg" loading={submitting} disabled={!canNext || quoting} onClick={submit}>
          {t("review.book", { van: VAN_SPECS[van].label, price: formatDA(price.total) })}
        </Button>
      ) : (
        <>
          {price && step === 1 && (
            <div className="min-w-24">
              <p className="text-caption text-fg-2">{VAN_SPECS[van].label}</p>
              <AnimatedNumber value={price.total} format={(n) => formatDA(n)} className="text-title-m" />
            </div>
          )}
          <Button full size="lg" disabled={!canNext} onClick={() => go(step + 1)}>
            {t("common.next")}
          </Button>
        </>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0">
      <div className="absolute inset-0 lg:start-[452px]">
        <LiveMap
          markers={markers}
          routes={pts.slice(1).map((p, i) => ({ id: `r${i}`, from: pts[i], to: p, style: "active" as const }))}
          fit={pts.length ? pts : undefined}
          center={{ lat: 36.745, lng: 3.06 }}
          padding={[90, 60, 420, 60]}
          onPick={
            pinFor
              ? (p) => {
                  const near = nearestPlace(p.lat, p.lng);
                  const s = placeToStop({ lat: p.lat, lng: p.lng, name: `Pin near ${near.name}`, area: near.area }, d[pinFor]);
                  set({ [pinFor]: s } as Partial<Draft>);
                  setPinFor(null);
                }
              : undefined
          }
        />
      </div>
      <AnimatePresence>
        {pinFor && (
          <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -30, opacity: 0 }} className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[700] mx-auto flex max-w-md items-center gap-3 rounded-[14px] bg-ink px-4 py-3 text-white shadow-modal lg:start-[460px]">
            <MapPin className="size-5 text-[#ff9a5e]" />
            <span className="flex-1 text-body-m">Tap the map to set {pinFor === "pickup" ? "pickup" : "drop-off"}</span>
            <button onClick={() => setPinFor(null)} aria-label="Cancel"><X className="size-5" /></button>
          </motion.div>
        )}
      </AnimatePresence>

      <MapSheet snap={pinFor ? "peek" : step === 0 && d.pickup && d.dropoff ? "half" : "full"} footer={footer}>
        <div className="mb-4 flex items-center gap-3">
          <button onClick={() => (step === 0 ? router.push("/app") : go(step - 1))} aria-label={t("common.back")} className="flex size-10 items-center justify-center rounded-full hover:bg-surface-1">
            <ArrowLeft className="size-5 rtl:rotate-180" />
          </button>
          <div className="flex flex-1 gap-1.5" aria-label={`Step ${step + 1} of 3`}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-surface-2">
                <motion.div className="h-full bg-brand" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.35 }} />
              </div>
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -28 }}
            transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
          >
            {step === 0 && <StepWhere d={d} set={set} onPin={setPinFor} />}
            {step === 1 && <StepWhat d={d} set={set} quote={quote} van={van} recommended={recommended} volume={volume} />}
            {step === 2 && <StepReview d={d} set={set} quote={quote} van={van} volume={volume} lang={lang} />}
          </motion.div>
        </AnimatePresence>
      </MapSheet>
    </div>
  );
}

function StepWhere({ d, set, onPin }: { d: Draft; set: (p: Partial<Draft>) => void; onPin: (k: "pickup" | "dropoff") => void }) {
  const { t } = useI18n();
  return (
    <div>
      <h1 className="text-title-l">{d.pickup ? t("where.dropoff") : t("where.pickup")}</h1>
      <div className="relative mt-4 space-y-3">
        <AddressSearch icon="pickup" label={t("where.pickup")} value={d.pickup} onPick={(pickup) => set({ pickup })} onMapMode={() => onPin("pickup")} autoFocus={!d.pickup} />
        {d.pickup && <StopDetails stop={d.pickup} onChange={(pickup) => set({ pickup })} />}
        {d.stops.map((s, i) => (
          <div key={i} className="flex items-start gap-2">
            <div className="flex-1">
              <AddressSearch icon="dropoff" label={`${t("where.addStop")} ${i + 1}`} value={s} onPick={(v) => set({ stops: d.stops.map((x, k) => (k === i ? v : x)) })} />
            </div>
            <button onClick={() => set({ stops: d.stops.filter((_, k) => k !== i) })} aria-label="Remove stop" className="mt-3 text-fg-3 hover:text-danger"><X className="size-5" /></button>
          </div>
        ))}
        <AddressSearch icon="dropoff" label={t("where.dropoff")} value={d.dropoff} onPick={(dropoff) => set({ dropoff })} onMapMode={() => onPin("dropoff")} autoFocus={!!d.pickup && !d.dropoff} />
        {d.dropoff && <StopDetails stop={d.dropoff} onChange={(dropoff) => set({ dropoff })} />}
        {d.pickup && d.dropoff && (
          <div className="absolute end-12 top-[22px] z-10">
            <SwapButton onClick={() => set({ pickup: d.dropoff, dropoff: d.pickup })} />
          </div>
        )}
      </div>
      {d.stops.length < 5 && (
        <button onClick={() => d.dropoff && set({ stops: [...d.stops, { ...d.dropoff, label: `Stop ${d.stops.length + 1}`, floor: 0, lift: true }] })} disabled={!d.dropoff} className="mt-3 inline-flex items-center gap-1.5 text-label text-accent-ink disabled:text-fg-3">
          <Plus className="size-4" /> {t("where.addStop")}
        </button>
      )}
    </div>
  );
}

function StepWhat({ d, set, quote, van, recommended, volume }: { d: Draft; set: (p: Partial<Draft>) => void; quote: QuoteRes | null; van: VanSize; recommended: VanSize; volume: number }) {
  const { t } = useI18n();
  const [tab, setTab] = useState<"quick" | "items" | "photos">(d.items.length ? "items" : "quick");
  const cap = VAN_SPECS[van].m3;
  return (
    <div>
      <h1 className="text-title-l">{t("what.title")}</h1>
      <Segmented className="mt-4" value={tab} onChange={setTab} options={[{ value: "quick", label: t("what.quick") }, { value: "items", label: t("what.items") }, { value: "photos", label: t("what.photos") }]} />
      <div className="mt-4 min-h-36">
        {tab === "quick" && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {QUICK_CATEGORIES.map((c) => (
              <motion.button
                key={c.id}
                whileTap={{ scale: 0.96 }}
                onClick={() => set({ category: c.id, vanSize: null, helpers: c.helpers })}
                className={cn("flex items-center gap-2.5 rounded-[12px] border p-3 text-start transition-colors", d.category === c.id ? "border-brand bg-brand-soft" : "border-line hover:bg-surface-1")}
              >
                <span className={d.category === c.id ? "text-accent-ink" : "text-fg-2"}>{CAT_ICON[c.id]}</span>
                <span>
                  <span className="block text-label">{c.label}</span>
                  <span className="block text-caption text-fg-3">~{c.m3} m³</span>
                </span>
              </motion.button>
            ))}
          </div>
        )}
        {tab === "items" && (
          <div className="divide-y divide-line">
            {CATALOG.map((it) => {
              const line = d.items.find((x) => x.id === it.id);
              return (
                <div key={it.id} className="flex items-center justify-between py-2">
                  <span className="text-body-m">{it.label}</span>
                  <Stepper
                    label={it.label}
                    value={line?.qty ?? 0}
                    max={it.id === "box" ? 200 : 20}
                    onChange={(q) =>
                      set({ vanSize: null, category: d.category ?? "custom", items: q ? [...d.items.filter((x) => x.id !== it.id), { id: it.id, label: it.label, qty: q, m3: it.m3 }] : d.items.filter((x) => x.id !== it.id) })
                    }
                  />
                </div>
              );
            })}
          </div>
        )}
        {tab === "photos" && <PhotoPicker photos={d.photos} onChange={(photos) => set({ photos, category: d.category ?? "custom" })} label={t("what.addPhotos")} />}
      </div>

      {volume > 0 && (
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-caption text-fg-2">
            <span>~{volume} m³ to move</span>
            <span>{Math.min(100, Math.round((volume / cap) * 100))}% of a {VAN_SPECS[van].label.toLowerCase()} van</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <motion.div className={cn("h-full rounded-full", volume > cap ? "bg-danger" : "bg-brand")} animate={{ width: `${Math.min(100, (volume / cap) * 100)}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
          </div>
          {volume > cap && <p className="mt-1.5 flex items-center gap-1 text-caption text-danger"><Info className="size-3.5" /> This may need two trips. Pick a larger van.</p>}
        </div>
      )}

      <h2 className="mt-6 text-title-m">{t("van.title")}</h2>
      <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 pt-3 no-scrollbar">
        {(["S", "M", "L"] as VanSize[]).map((v) => {
          const active = v === van;
          const q = quote?.quotes[v];
          return (
            <motion.button
              key={v}
              whileTap={{ scale: 0.97 }}
              onClick={() => set({ vanSize: v })}
              aria-pressed={active}
              className={cn("relative w-44 shrink-0 snap-start rounded-[16px] border-2 p-3.5 text-start transition-colors", active ? "border-brand bg-brand-soft/40" : "border-line hover:border-fg/20")}
            >
              {v === recommended && <Badge tone="bg-brand text-ink" className="absolute -top-2.5 start-3 !h-5">{t("van.recommended")}</Badge>}
              <motion.div animate={active ? { x: [0, 6, 0] } : {}} transition={{ duration: 0.5 }}>
                <VanArt size={v} active={active} className="h-14 w-full" />
              </motion.div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-body-m font-semibold">{VAN_SPECS[v].label}</span>
                <span className="text-caption text-fg-3">{VAN_SPECS[v].m3} m³</span>
              </div>
              <p className="mt-0.5 line-clamp-2 min-h-8 text-caption text-fg-2">{VAN_SPECS[v].fits}</p>
              <p className="mt-2 text-body-l font-bold tabular">{q ? formatDA(q.total) : <span className="skeleton inline-block h-5 w-20" />}</p>
            </motion.button>
          );
        })}
      </div>

      <div className="mt-5 flex items-center justify-between rounded-[14px] border border-line p-3.5">
        <span className="flex items-center gap-2.5 text-body-m">
          <Users className="size-5 text-fg-2" /> {t("van.helpers")}
          {quote && d.helpers > 0 && <span className="text-caption text-fg-3">+{formatDA(quote.quotes[van].helpers)}</span>}
        </span>
        <Segmented size="sm" value={String(d.helpers) as "0" | "1" | "2"} onChange={(v) => set({ helpers: Number(v) })} options={[{ value: "0", label: "0" }, { value: "1", label: "1" }, { value: "2", label: "2" }]} className="w-36" />
      </div>
    </div>
  );
}

function StepReview({ d, set, quote, van, volume, lang }: { d: Draft; set: (p: Partial<Draft>) => void; quote: QuoteRes | null; van: VanSize; volume: number; lang: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [promo, setPromo] = useState(d.promo ?? "");
  const [lockLeft, setLockLeft] = useState(600);
  useEffect(() => {
    if (!quote) return;
    const i = setInterval(() => setLockLeft(Math.max(0, Math.round((quote.lockedUntil - Date.now()) / 1000))), 1000);
    return () => clearInterval(i);
  }, [quote]);
  const p = quote?.quotes[van];
  const saving = quote && d.mode !== "flexible" ? Math.round((1 - quote.flexibleWide.total / quote.quotes[van].total) * 100) : 0;

  const days = Array.from({ length: 14 }, (_, i) => {
    const x = new Date();
    x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() + i);
    return x.getTime();
  });
  const selDay = d.scheduledAt ? new Date(d.scheduledAt).setHours(0, 0, 0, 0) : days[0];
  const slots = Array.from({ length: 48 }, (_, i) => selDay + 7 * 3600000 + i * 15 * 60000).filter((s) => s > Date.now() + 30 * 60000 && new Date(s).getHours() < 20);

  return (
    <div>
      <h1 className="text-title-l">{t("when.title")}</h1>
      <Segmented
        className="mt-4"
        value={d.mode}
        onChange={(mode) => set({ mode, scheduledAt: mode === "scheduled" ? d.scheduledAt : null })}
        options={[
          { value: "now", label: <><Zap className="size-4" />{t("when.now")}</> },
          { value: "scheduled", label: <><CalendarClock className="size-4" />{t("when.schedule")}</> },
          { value: "flexible", label: <><Leaf className="size-4" />{t("when.flexible").split(" ")[0]}</> },
        ]}
      />

      <AnimatePresence initial={false} mode="wait">
        {d.mode === "scheduled" && (
          <motion.div key="sch" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 no-scrollbar">
              {days.map((day, i) => (
                <Chip key={day} active={day === selDay} onClick={() => set({ scheduledAt: Math.max(day + 9 * 3600000, Math.ceil((Date.now() + 45 * 60000) / 900000) * 900000) })}>
                  {i === 0 ? t("common.today") : i === 1 ? t("common.tomorrow") : fmtDate(day, lang)}
                </Chip>
              ))}
            </div>
            <div className="mt-3 grid max-h-40 grid-cols-4 gap-2 overflow-y-auto">
              {slots.map((s) => (
                <button key={s} onClick={() => set({ scheduledAt: s })} className={cn("h-10 rounded-[10px] border text-label tabular", d.scheduledAt === s ? "border-brand bg-brand text-ink" : "border-line hover:bg-surface-1")}>
                  {new Date(s).toTimeString().slice(0, 5)}
                </button>
              ))}
            </div>
          </motion.div>
        )}
        {d.mode === "flexible" && (
          <motion.div key="flex" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <p className="mt-3 text-body-m text-fg-2">{t("when.flexibleSub")}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { v: 0.5, l: "Today", s: "0%" },
                { v: 2, l: "1–2 days", s: "−10%" },
                { v: 5, l: "3–5 days", s: "−20%" },
              ].map((w) => (
                <button key={w.v} onClick={() => set({ windowDays: w.v })} className={cn("rounded-[12px] border p-3 text-start", d.windowDays === w.v ? "border-brand bg-brand-soft/50" : "border-line")}>
                  <span className="block text-label">{w.l}</span>
                  <span className="block text-caption text-success">{w.s}</span>
                </button>
              ))}
            </div>
            {volume > 0 && volume <= VAN_SPECS[van].m3 * 0.6 && (
              <label className="mt-3 flex items-center justify-between gap-3 rounded-[12px] bg-surface-1 p-3">
                <span>
                  <span className="block text-label">Share the van</span>
                  <span className="block text-caption text-fg-2">Pay only for your {volume} m³ of space</span>
                </span>
                <Toggle checked={d.shared} onChange={(shared) => set({ shared })} label="Share the van" />
              </label>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {saving > 4 && (
        <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} onClick={() => set({ mode: "flexible", windowDays: 5 })} className="mt-4 flex w-full items-center gap-3 rounded-[14px] border border-success/30 bg-success-soft p-3.5 text-start">
          <Leaf className="size-6 shrink-0 text-success" />
          <span className="flex-1">
            <span className="block text-label text-success">{t("review.saveFlex", { pct: saving })}</span>
            <span className="block text-caption text-fg-2">{formatDA(quote!.flexibleWide.total)} with a 3–5 day window</span>
          </span>
        </motion.button>
      )}

      <Card className="mt-5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-label text-fg-2">{t("review.price")}</p>
            {p ? <AnimatedNumber value={p.total} format={(n) => formatDA(n)} className="text-display" /> : <span className="skeleton mt-1 block h-10 w-40" />}
            {p?.discountLabel && <p className="mt-1 text-caption text-success">{p.discountLabel}</p>}
          </div>
          <div className="text-end text-caption text-fg-2">
            <VanArt size={van} active className="ms-auto h-9 w-20" />
            {VAN_SPECS[van].label} · {t("common.helpers", { n: d.helpers })}
            {p && <span className="block">{p.distanceKm} km · ~{p.durationMin} min</span>}
          </div>
        </div>
        <button onClick={() => setOpen((o) => !o)} className="mt-3 flex w-full items-center justify-between border-t border-line pt-3 text-label text-fg-2" aria-expanded={open}>
          {t("review.breakdown")}
          <motion.span animate={{ rotate: open ? 180 : 0 }}><ChevronDown className="size-4" /></motion.span>
        </button>
        <AnimatePresence initial={false}>
          {open && p && (
            <motion.dl initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden text-body-m">
              {[
                [t("review.base"), p.base],
                [`${t("review.distance")} · ${p.distanceKm} km`, p.distance],
                [t("review.floors"), p.floors],
                [t("review.helpers"), p.helpers],
                [t("review.fee"), p.bookingFee],
                [t("review.discount"), -p.discount],
              ]
                .filter(([, v]) => v !== 0)
                .map(([k, v]) => (
                  <div key={k as string} className="flex justify-between py-1.5">
                    <dt className="text-fg-2">{k}</dt>
                    <dd className={cn("tabular", (v as number) < 0 && "text-success")}>{formatDA(v as number)}</dd>
                  </div>
                ))}
              <div className="flex justify-between border-t border-line pt-2 font-semibold">
                <dt>{t("review.total")}</dt>
                <dd className="tabular">{formatDA(p.total)}</dd>
              </div>
            </motion.dl>
          )}
        </AnimatePresence>
        <p className="mt-3 flex items-center gap-1.5 text-caption text-fg-3">
          <Lock className="size-3.5" /> {t("review.lock", { min: Math.ceil(lockLeft / 60) })} · free waiting {quote?.freeWaitMin ?? 15} min
        </p>
      </Card>

      <div className="mt-5 space-y-2 text-body-m">
        <p className="text-label text-fg-2">{d.pickup?.label} → {d.dropoff?.label}{d.stops.length ? ` · ${d.stops.length} stop(s)` : ""}</p>
      </div>

      <h2 className="mb-2 mt-5 text-label text-fg-2">{t("review.payment")}</h2>
      <div className="grid grid-cols-3 gap-2">
        {[
          { v: "cash" as const, l: t("pay.cash"), i: <Banknote className="size-5" /> },
          { v: "card" as const, l: "CIB / Edahabia", i: <CreditCard className="size-5" /> },
          { v: "wallet" as const, l: t("pay.wallet"), i: <Wallet className="size-5" /> },
        ].map((o) => (
          <button key={o.v} onClick={() => set({ payment: o.v })} aria-pressed={d.payment === o.v} className={cn("flex flex-col items-center gap-1.5 rounded-[12px] border p-3 text-caption", d.payment === o.v ? "border-brand bg-brand-soft/50 text-fg" : "border-line text-fg-2")}>
            {o.i}
            {o.l}
          </button>
        ))}
      </div>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const code = promo.trim().toUpperCase();
          set({ promo: code || null });
          if (code) toast("info", `Code ${code} applied if valid`);
        }}
      >
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-line px-3">
          <Tag className="size-4 text-fg-3" />
          <input value={promo} onChange={(e) => setPromo(e.target.value)} placeholder={t("review.promo")} aria-label={t("review.promo")} className="min-w-0 flex-1 bg-transparent text-body-m uppercase outline-none placeholder:normal-case" />
          {d.promo && <Badge tone="bg-success-soft text-success">{d.promo}</Badge>}
        </div>
        <Button size="md" variant="secondary" className="!h-11">{t("review.apply")}</Button>
      </form>
    </div>
  );
}

export default function BookPage() {
  return (
    <Suspense>
      <BookInner />
    </Suspense>
  );
}
