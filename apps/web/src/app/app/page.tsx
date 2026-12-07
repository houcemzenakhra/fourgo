"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { motion } from "motion/react";
import { ArrowRight, Briefcase, Clock, Home, MapPin, Search, Sparkles, Truck, Package, Sofa, Building, Boxes, Star } from "lucide-react";
import { LiveMap } from "@/components/map/LiveMap";
import { MapSheet, Card, Badge, StatusBadge, Avatar, Skeleton } from "@/components/ui";
import { NotificationBell } from "@/components/chrome";
import { useI18n } from "@/components/providers";
import { fmtDate, fmtTime, useMe } from "@/lib/client";
import { resetDraft, setDraft } from "@/lib/draft";
import { QUICK_CATEGORIES, VAN_SPECS, ACTIVE_STATUSES, type Job, type PostedRoute } from "@/lib/types";
import { formatDA } from "@/lib/pricing";

const CAT_ICON: Record<string, React.ReactNode> = {
  boxes: <Boxes className="size-6" />, item: <Sofa className="size-6" />, studio: <Package className="size-6" />, flat2: <Building className="size-6" />, flat3: <Truck className="size-6" />,
};

type JobV = Job & { driver: { name: string; rating: number; vanModel: string } | null };

export default function CustomerHome() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const { user } = useMe();
  const { data: near } = useSWR<{ vans: { id: string; lat: number; lng: number; heading: number }[]; etaMin: number | null }>("/api/nearby", { refreshInterval: 4000 });
  const { data: jobs } = useSWR<{ jobs: JobV[] }>(user ? "/api/jobs" : null, { refreshInterval: 6000 });
  const { data: routes } = useSWR<{ routes: (PostedRoute & { driver: { name: string; rating: number; vanModel: string } | null })[] }>("/api/routes");
  const [fit, setFit] = useState<{ lat: number; lng: number }[] | undefined>();
  useEffect(() => {
    if (!fit && near?.vans.length) setFit(near.vans.slice(0, 12));
  }, [near, fit]);
  const upcoming = jobs?.jobs.find((j) => [...ACTIVE_STATUSES, "searching", "scheduled", "assigned", "open"].includes(j.status));
  const hour = new Date().getHours();
  const greet = t(hour < 12 ? "home.morning" : hour < 18 ? "home.afternoon" : "home.evening");

  function start(patch: Parameters<typeof setDraft>[0]) {
    resetDraft();
    setDraft(patch);
    router.push("/app/book");
  }

  return (
    <div className="fixed inset-0">
      <div className="absolute inset-0 lg:start-[452px]">
        <LiveMap
          center={{ lat: 36.745, lng: 3.06 }}
          zoom={12}
          fit={fit}
          markers={(near?.vans ?? []).map((v) => ({ id: v.id, lat: v.lat, lng: v.lng, kind: "van" as const, heading: v.heading }))}
          padding={[80, 40, 380, 40]}
        />
      </div>
      <div className="absolute end-4 top-[max(1rem,env(safe-area-inset-top))] z-[500] flex gap-2 lg:hidden">
        {user && <div className="rounded-full bg-surface-0 shadow-card"><NotificationBell /></div>}
      </div>
      {near?.etaMin && (
        <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="absolute start-4 top-[max(1rem,env(safe-area-inset-top))] z-[500] flex items-center gap-2 rounded-full bg-surface-0 px-3.5 py-2 text-label shadow-card lg:start-[452px] lg:ms-4">
          <span className="relative flex size-2.5"><span className="absolute inset-0 animate-ping rounded-full bg-success opacity-60" /><span className="relative size-2.5 rounded-full bg-success" /></span>
          {t("home.vans", { n: near.vans.length, min: near.etaMin })}
        </motion.div>
      )}

      <MapSheet snap="half">
        <p className="text-label text-fg-2">{user ? `${greet}, ${user.name.split(" ")[0]}` : greet}</p>
        <h1 className="mt-0.5 text-title-l">{t("where.pickup")}</h1>

        <motion.button whileTap={{ scale: 0.98 }} onClick={() => start({})} className="mt-4 flex h-14 w-full items-center gap-3 rounded-[14px] bg-surface-1 px-4 text-start text-body-l text-fg-2 ring-1 ring-line hover:ring-brand">
          <Search className="size-5 text-fg" />
          {t("where.dropoff")}
          <span className="ms-auto flex items-center gap-1 rounded-full bg-surface-0 px-2.5 py-1 text-caption text-fg shadow-card">
            <Clock className="size-3.5" /> {t("when.now")}
          </span>
        </motion.button>

        {user?.savedPlaces?.length ? (
          <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar">
            {user.savedPlaces.map((s) => (
              <button key={s.label} onClick={() => start({ pickup: s.place })} className="flex shrink-0 items-center gap-2 rounded-full border border-line px-3 py-2 text-label hover:bg-surface-1">
                {s.label === "Home" ? <Home className="size-4 text-fg-2" /> : s.label === "Work" ? <Briefcase className="size-4 text-fg-2" /> : <MapPin className="size-4 text-fg-2" />}
                {s.label}
                <span className="font-normal text-fg-3">{s.place.label}</span>
              </button>
            ))}
          </div>
        ) : null}

        {upcoming && (
          <Link href={`/app/track/${upcoming.id}`}>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.985 }}>
              <Card className="mt-5 flex items-center gap-3 border-brand/30 bg-brand-soft/50 p-4">
                {upcoming.driver ? <Avatar name={upcoming.driver.name} size={44} /> : <span className="flex size-11 items-center justify-center rounded-full bg-brand text-ink"><Truck className="size-5" /></span>}
                <div className="min-w-0 flex-1">
                  <StatusBadge status={upcoming.status} label={t(`status.${upcoming.status}` as never)} />
                  <p className="mt-1 truncate text-body-m font-semibold">{upcoming.pickup.label} → {upcoming.dropoff.label}</p>
                  <p className="text-caption text-fg-2">
                    {upcoming.scheduledAt ? `${fmtDate(upcoming.scheduledAt, lang)} · ${fmtTime(upcoming.scheduledAt, lang)}` : upcoming.driver ? `${upcoming.driver.name} · ${upcoming.driver.vanModel}` : formatDA(upcoming.total)}
                  </p>
                </div>
                <ArrowRight className="size-5 text-fg-3 rtl:rotate-180" />
              </Card>
            </motion.div>
          </Link>
        )}

        <h2 className="mb-3 mt-6 text-label text-fg-2">{t("what.quick")}</h2>
        <div className="grid grid-cols-5 gap-2">
          {QUICK_CATEGORIES.map((c, i) => (
            <motion.button
              key={c.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * i }}
              whileTap={{ scale: 0.94 }}
              onClick={() => start({ category: c.id, vanSize: c.van, helpers: c.helpers })}
              className="flex flex-col items-center gap-2 rounded-[14px] border border-line px-1 py-3 hover:border-brand hover:bg-brand-soft/40"
            >
              <span className="text-accent-ink">{CAT_ICON[c.id]}</span>
              <span className="text-center text-caption leading-tight">{c.label}</span>
            </motion.button>
          ))}
        </div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 flex items-center gap-3 overflow-hidden rounded-[16px] bg-ink p-4 text-white">
          <Sparkles className="size-8 shrink-0 text-[#ff9a5e]" />
          <div className="min-w-0 flex-1">
            <p className="text-label">{t("home.promo")}</p>
            <p className="text-caption text-white/60">{t("home.promoSub")}</p>
          </div>
          <button onClick={() => start({ promo: "WELCOME" })} className="rounded-full bg-white px-3 py-1.5 text-caption font-semibold text-ink">{t("home.use")}</button>
        </motion.div>

        <div className="mb-3 mt-7 flex items-center justify-between">
          <h2 className="text-title-m">{t("routes.title")}</h2>
          <Link href="/app/routes" className="text-label text-accent-ink">{t("common.seeAll")}</Link>
        </div>
        <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 no-scrollbar">
          {!routes && [0, 1].map((i) => <Skeleton key={i} className="h-32 w-64 shrink-0" />)}
          {routes?.routes.slice(0, 6).map((r) => (
            <Link key={r.id} href={`/app/routes?id=${r.id}`} className="shrink-0">
              <Card className="w-64 p-4 transition-transform hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <Badge tone="bg-success-soft text-success">{t("routes.free", { m3: r.freeM3 })}</Badge>
                  <span className="text-caption text-fg-3">{fmtDate(r.departAt, lang)}</span>
                </div>
                <p className="mt-3 text-body-l font-semibold">{r.from.city} → {r.to.city}</p>
                <p className="mt-1 flex items-center gap-1 text-caption text-fg-2">
                  {r.driver?.name.split(" ")[0]} · <Star className="size-3 fill-[var(--warning)] text-[color:var(--warning)]" /> {r.driver?.rating.toFixed(1)} · {r.driver?.vanModel}
                </p>
              </Card>
            </Link>
          ))}
        </div>
        <p className="mt-4 text-center text-caption text-fg-3">{Object.values(VAN_SPECS).length} van sizes · fixed prices · {t("common.demo")}</p>
      </MapSheet>
    </div>
  );
}
