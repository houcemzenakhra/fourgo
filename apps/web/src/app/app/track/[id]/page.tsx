"use client";
import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { useLive } from "@/lib/live";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft, MessageCircle, Phone, Share2, ShieldAlert, BadgeCheck, Star, Clock, Leaf, CalendarClock, Truck, Search, Camera, Receipt,
  RotateCcw, Flag, Heart, KeyRound, AlertTriangle, Check,
} from "lucide-react";
import { LiveMap, type MapMarker, type MapRoute } from "@/components/map/LiveMap";
import { Avatar, Button, Card, Chip, MapSheet, Modal, Stars, StatusBadge, SuccessCheck, TextArea, VanArt, cn, Skeleton, PhotoPicker } from "@/components/ui";
import { ChatModal } from "@/components/customer/Chat";
import { useI18n, useToast } from "@/components/providers";
import { call, fmtDate, fmtTime } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import { resetDraft, setDraft } from "@/lib/draft";
import { ACTIVE_STATUSES, VAN_SPECS, type Job, type JobStatus, type VanSize } from "@/lib/types";

type JobV = Job & {
  pin?: string;
  paymentStatus?: "not_required" | "pending" | "paid" | "failed" | "refunded";
  driver: { id: string; name: string; rating: number; jobsDone: number; vanModel: string; vanColor: string; plate: string; vanSize: VanSize; verified: boolean; phoneMasked: string } | null;
  position: { lat: number; lng: number; heading: number; progress: number; etaMin: number | null } | null;
};
type Res = { job: JobV; messages: number; lastMessage: { senderId: string; body: string } | null; freeWaitMin: number; serverTime: number };

const TIMELINE: JobStatus[] = ["accepted", "arriving", "loading", "in_transit", "unloading", "completed"];

export default function TrackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, lang } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const { data, mutate, error } = useSWR<Res>(`/api/jobs/${id}`, { refreshInterval: (d) => (d && ["completed", "cancelled"].includes(d.job.status) ? 0 : 15000) });
  // Live: status changes revalidate automatically; GPS fixes move the van without a refetch.
  useLive([`job:${id}`], (e) => {
    if (e.type === "job.position" && e.jobId === id) {
      void mutate((cur) => (cur ? { ...cur, job: { ...cur.job, position: { lat: e.lat, lng: e.lng, heading: e.heading, etaMin: e.etaMin, progress: e.progress } } } : cur), { revalidate: false });
    }
  });
  const { data: near } = useSWR<{ vans: { id: string; lat: number; lng: number; heading: number }[] }>(data?.job.status === "searching" ? `/api/nearby?lat=${data.job.pickup.lat}&lng=${data.job.pickup.lng}` : null, { refreshInterval: 3000 });
  const [chat, setChat] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [sos, setSos] = useState(false);
  const [call_, setCall] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (error?.status === 401) router.replace(`/login?next=/app/track/${id}`);
  }, [error, id, router]);

  const job = data?.job;
  const pendingExtra = job?.extras.find((x) => x.status === "pending");
  const active = job && ACTIVE_STATUSES.includes(job.status);

  const { markers, routes, fit } = useMemo(() => {
    const m: MapMarker[] = [];
    const r: MapRoute[] = [];
    if (!job) return { markers: m, routes: r, fit: undefined };
    m.push({ id: "p", kind: "pickup", ...job.pickup, label: job.pickup.label });
    m.push({ id: "d", kind: "dropoff", ...job.dropoff, label: job.dropoff.label });
    let fit = [job.pickup, job.dropoff] as { lat: number; lng: number }[];
    if (job.status === "searching") {
      (near?.vans ?? []).forEach((v) => m.push({ id: `v${v.id}`, kind: "van", lat: v.lat, lng: v.lng, heading: v.heading, tone: "muted" }));
      fit = [job.pickup];
    }
    if (job.position && active) {
      m.push({ id: "van", kind: "van", lat: job.position.lat, lng: job.position.lng, heading: job.position.heading, pulse: true });
      if (job.status === "arriving" || job.status === "accepted") {
        r.push({ id: "approach", from: job.startPos ?? job.position, to: job.pickup, style: "dashed", color: "#16255c" });
        fit = [job.position, job.pickup];
      } else fit = [job.position, job.dropoff];
    }
    r.push({ id: "trip", from: job.pickup, to: job.dropoff, style: job.status === "completed" ? "done" : job.status === "in_transit" || job.status === "unloading" ? "active" : "muted" });
    return { markers: m, routes: r, fit };
  }, [job, near, active]);

  async function act(body: Record<string, unknown>, ok?: string) {
    setBusy(true);
    try {
      const r = await call<{ job: JobV; fee?: number }>(`/api/jobs/${id}/action`, { body });
      await mutate();
      if (ok) toast("success", ok);
      return r;
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!job) {
    return (
      <div className="fixed inset-0">
        <div className="absolute inset-0 skeleton !rounded-none" />
        <MapSheet snap="half">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="mt-4 h-24 w-full" />
          <Skeleton className="mt-3 h-16 w-full" />
        </MapSheet>
      </div>
    );
  }

  const share = async () => {
    const url = `${location.origin}/t/${job.shareToken}`;
    if (navigator.share) await navigator.share({ title: "Track my Fourgo move", url }).catch(() => {});
    else {
      await navigator.clipboard.writeText(url);
      toast("success", "Tracking link copied");
    }
  };

  const snap = job.status === "completed" ? "full" : active ? "half" : "half";

  return (
    <div className="fixed inset-0">
      <div className="absolute inset-0 lg:start-[452px]">
        <LiveMap markers={markers} routes={routes} fit={fit} padding={[80, 60, 420, 60]} pulseAt={job.status === "searching" ? job.pickup : null} />
      </div>
      <div className="absolute start-4 top-[max(1rem,env(safe-area-inset-top))] z-[500] lg:hidden">
        <Link href="/app" aria-label="Back" className="flex size-11 items-center justify-center rounded-full bg-surface-0 shadow-card"><ArrowLeft className="size-5 rtl:rotate-180" /></Link>
      </div>
      {active && job.position?.etaMin != null && (
        <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="absolute end-4 top-[max(1rem,env(safe-area-inset-top))] z-[500] rounded-[16px] bg-ink px-4 py-2.5 text-white shadow-modal lg:end-auto lg:start-[468px]">
          <p className="text-caption text-white/60">{job.status === "in_transit" ? "Arrives at drop-off" : t("track.eta")}</p>
          <p className="text-title-m tabular">{job.position.etaMin} {t("track.min")}</p>
        </motion.div>
      )}

      <MapSheet snap={snap}>
        <div className="mb-3 hidden items-center gap-2 lg:flex">
          <Link href="/app" className="flex size-9 items-center justify-center rounded-full hover:bg-surface-1" aria-label="Back"><ArrowLeft className="size-5 rtl:rotate-180" /></Link>
          <span className="text-label text-fg-2">{job.code}</span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={["searching", "no_driver", "scheduled", "open", "assigned", "completed", "cancelled"].includes(job.status) ? job.status : "active"} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.25 }}>
            {job.status === "searching" && <Searching job={job} onCancel={() => act({ action: "cancel", reason: "Changed my mind" }, "Search cancelled")} busy={busy} />}
            {job.status === "no_driver" && <NoDriver job={job} act={act} busy={busy} />}
            {job.payment === "card" && (job.paymentStatus === "pending" || job.paymentStatus === "failed") && !["cancelled", "completed"].includes(job.status) && <PayBanner job={job} />}
            {(job.status === "scheduled" || job.status === "open" || job.status === "assigned") && !(job.mode === "now" && job.payment === "card" && job.paymentStatus !== "paid") && <Waiting job={job} onCancel={() => setCancel(true)} onChat={() => setChat(true)} lang={lang} />}
            {active && (
              <Active job={job} freeWaitMin={data.freeWaitMin} serverTime={data.serverTime} unread={data.lastMessage && data.lastMessage.senderId !== job.customerId ? data.lastMessage.body : null} onChat={() => setChat(true)} onCall={() => setCall(true)} onShare={share} onSos={() => setSos(true)} onCancel={() => setCancel(true)} />
            )}
            {job.status === "completed" && <Completed job={job} act={act} busy={busy} />}
            {job.status === "cancelled" && (
              <div className="py-4 text-center">
                <p className="text-title-l">{t("status.cancelled")}</p>
                <p className="mt-2 text-body-m text-fg-2">{job.statusLog.at(-1)?.note ?? job.cancelReason}</p>
                <Rebook job={job} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </MapSheet>

      <ChatModal jobId={job.id} open={chat} onClose={() => setChat(false)} title={job.driver ? job.driver.name : t("track.chat")} quick={["I'm coming down", "Please call when you arrive", "Gate code is at the notes", "Thank you!"]} />

      <Modal open={!!pendingExtra} onClose={() => {}} title={t("track.extraTitle")}>
        {pendingExtra && (
          <div>
            <p className="text-body-m text-fg-2">{job.driver?.name.split(" ")[0]} asked to add:</p>
            <Card className="mt-3 flex items-center justify-between p-4">
              <span className="text-body-m font-medium">{pendingExtra.label}</span>
              <span className="text-title-m tabular">+{formatDA(pendingExtra.amount)}</span>
            </Card>
            <p className="mt-3 text-caption text-fg-3">New total: {formatDA(job.total + pendingExtra.amount)}. Prices change only with your approval.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button variant="secondary" loading={busy} onClick={() => act({ action: "extra", extraId: pendingExtra.id, approve: false }, "Declined")}>{t("track.decline")}</Button>
              <Button loading={busy} onClick={() => act({ action: "extra", extraId: pendingExtra.id, approve: true }, "Approved")}>{t("track.approve")}</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={cancel} onClose={() => setCancel(false)} title={t("track.cancel")}>
        <CancelForm job={job} onDone={async (reason) => { const r = await act({ action: "cancel", reason }); setCancel(false); if (r) toast("info", r.fee ? `Cancelled. A ${formatDA(r.fee)} fee goes to your driver.` : "Cancelled for free"); }} busy={busy} />
      </Modal>

      <Modal open={sos} onClose={() => setSos(false)} title={t("track.safety")}>
        <div className="space-y-3">
          <p className="text-body-m text-fg-2">Your live location and trip details are shared with Fourgo safety when you raise an alert.</p>
          <Button full size="lg" variant="danger" icon={<ShieldAlert className="size-5" />} loading={busy} onClick={() => {
            navigator.geolocation?.getCurrentPosition((p) => act({ action: "sos", lat: p.coords.latitude, lng: p.coords.longitude }, "Alert sent to Fourgo safety"), () => act({ action: "sos" }, "Alert sent to Fourgo safety"));
            setSos(false);
          }}>Alert Fourgo safety</Button>
          <a href="tel:1548" className="block"><Button full variant="secondary" icon={<Phone className="size-5" />}>Call police (1548)</Button></a>
          <a href="tel:14" className="block"><Button full variant="secondary" icon={<Phone className="size-5" />}>Civil protection (14)</Button></a>
          <Button full variant="ghost" icon={<Share2 className="size-5" />} onClick={share}>Share trip with a contact</Button>
        </div>
      </Modal>

      <Modal open={call_} onClose={() => setCall(false)} title={t("track.call")}>
        <div className="flex flex-col items-center py-4 text-center">
          <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} className="flex size-20 items-center justify-center rounded-full bg-success text-white"><Phone className="size-8" /></motion.div>
          <p className="mt-4 text-title-m">{job.driver?.name}</p>
          <p className="mt-1 text-body-m text-fg-2">Calling through Fourgo. Your number stays hidden.</p>
          <p className="mt-2 text-label text-fg-3" dir="ltr">{job.driver?.phoneMasked}</p>
          <Button className="mt-6" variant="danger" onClick={() => setCall(false)}>End call</Button>
        </div>
      </Modal>
    </div>
  );
}

/** Card job that isn't paid yet: matching starts as soon as Chargily confirms the payment by webhook. */
function PayBanner({ job }: { job: JobV }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const failed = job.paymentStatus === "failed";
  return (
    <Card className={cn("mb-3 p-4", failed ? "border-danger/40 bg-danger-soft" : "border-warning/40 bg-warning-soft")}>
      <p className={cn("text-label", failed ? "text-danger" : "text-warning")}>{failed ? "The payment didn't go through" : "Waiting for your card payment"}</p>
      <p className="mt-1 text-body-m text-fg-2">{job.mode === "now" ? "We start finding your driver as soon as the payment is confirmed." : "Your booking is held while you pay."}</p>
      <Button size="sm" className="mt-3" loading={busy} onClick={async () => {
        setBusy(true);
        try {
          const r = await call<{ checkoutUrl: string }>("/api/payments", { body: { purpose: "job", jobId: job.id } });
          window.location.assign(r.checkoutUrl);
        } catch (e) { toast("error", (e as Error).message); setBusy(false); }
      }}>{failed ? "Try again" : "Pay with CIB / Edahabia"}</Button>
    </Card>
  );
}

function Searching({ job, onCancel, busy }: { job: JobV; onCancel: () => void; busy: boolean }) {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  useEffect(() => {
    const x = setInterval(() => setI((n) => (n + 1) % 4), 3200);
    return () => clearInterval(x);
  }, []);
  const msgs = [t("search.1", { place: job.pickup.label }), t("search.2"), t("search.3"), t("search.4")];
  return (
    <div className="flex flex-col items-center pt-2 text-center">
      <div className="relative flex size-36 items-center justify-center">
        {[0, 1, 2].map((k) => (
          <motion.span key={k} className="absolute inset-0 rounded-full border-2 border-brand" initial={{ scale: 0.4, opacity: 0.6 }} animate={{ scale: 1.15, opacity: 0 }} transition={{ repeat: Infinity, duration: 2.4, delay: k * 0.8, ease: "easeOut" }} />
        ))}
        <motion.div className="absolute inset-4 rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,color-mix(in_srgb,var(--brand)_35%,transparent)_80deg,transparent_90deg)]" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 2.2, ease: "linear" }} />
        <motion.div animate={{ x: [-6, 6, -6] }} transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }} className="relative z-10 text-fg">
          <VanArt size={job.vanSize} active className="h-12 w-24" />
        </motion.div>
      </div>
      <h1 className="mt-3 text-title-l">{t("search.title")}</h1>
      <div className="h-6 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.p key={i} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="text-body-m text-fg-2">
            {msgs[i]}
          </motion.p>
        </AnimatePresence>
      </div>
      <Card className="mt-6 w-full p-4 text-start">
        <div className="flex items-center justify-between">
          <span className="text-label text-fg-2">{VAN_SPECS[job.vanSize].label} van · {job.helpers} helper(s)</span>
          <span className="text-title-m tabular">{formatDA(job.total)}</span>
        </div>
        <p className="mt-2 truncate text-body-m">{job.pickup.label} → {job.dropoff.label}</p>
      </Card>
      <Button variant="ghost" className="mt-4 text-danger" loading={busy} onClick={onCancel}>{t("search.cancel")}</Button>
      <p className="text-caption text-fg-3">Free to cancel until a driver accepts</p>
    </div>
  );
}

function NoDriver({ job, act, busy }: { job: JobV; act: (b: Record<string, unknown>, ok?: string) => Promise<unknown>; busy: boolean }) {
  const { t } = useI18n();
  const bigger: VanSize | null = job.vanSize === "S" ? "M" : job.vanSize === "M" ? "L" : null;
  const tomorrow9 = new Date();
  tomorrow9.setDate(tomorrow9.getDate() + 1);
  tomorrow9.setHours(9, 0, 0, 0);
  return (
    <div>
      <span className="flex size-14 items-center justify-center rounded-full bg-warning-soft text-[color:var(--warning)]"><AlertTriangle className="size-7" /></span>
      <h1 className="mt-4 text-title-l">{t("search.none")}</h1>
      <p className="mt-1 text-body-m text-fg-2">{t("search.noneSub")}</p>
      <div className="mt-5 space-y-2">
        <Button full variant="secondary" icon={<Search className="size-5" />} loading={busy} onClick={() => act({ action: "retry" }, "Searching wider")}>{t("search.widen")}</Button>
        {bigger && <Button full variant="secondary" icon={<Truck className="size-5" />} loading={busy} onClick={() => act({ action: "retry", vanSize: bigger }, `Searching for a ${VAN_SPECS[bigger].label.toLowerCase()} van`)}>{t("search.bigger")} · {VAN_SPECS[bigger].label}</Button>}
        <Button full variant="secondary" icon={<CalendarClock className="size-5" />} loading={busy} onClick={() => act({ action: "schedule", scheduleAt: Date.now() + 2 * 3600000 }, "Scheduled in 2 hours")}>{t("search.later")} · +2 h</Button>
        <Button full variant="secondary" icon={<CalendarClock className="size-5" />} loading={busy} onClick={() => act({ action: "schedule", scheduleAt: tomorrow9.getTime() }, "Scheduled for tomorrow 09:00")}>{t("common.tomorrow")} 09:00</Button>
        <Button full variant="ghost" className="text-danger" onClick={() => act({ action: "cancel", reason: "No driver" })}>{t("common.cancel")}</Button>
      </div>
    </div>
  );
}

function Waiting({ job, onCancel, onChat, lang }: { job: JobV; onCancel: () => void; onChat: () => void; lang: string }) {
  const { t } = useI18n();
  const isFlex = job.status === "open";
  return (
    <div>
      <StatusBadge status={job.status} label={t(`status.${job.status}` as never)} />
      <h1 className="mt-3 text-title-l">
        {job.status === "scheduled" && job.scheduledAt ? `${fmtDate(job.scheduledAt, lang)} · ${fmtTime(job.scheduledAt, lang)}` : isFlex ? "Waiting for a van heading your way" : job.driver ? `${job.driver.name.split(" ")[0]} will pick up ${job.scheduledAt ? fmtDate(job.scheduledAt, lang) : "soon"}` : ""}
      </h1>
      {isFlex && (
        <>
          <p className="mt-2 text-body-m text-fg-2">
            Pickup window: {job.windowStart && fmtDate(job.windowStart, lang)} – {job.windowEnd && fmtDate(job.windowEnd, lang)}. We match you with a van already making this trip and confirm the exact time 24 h before.
          </p>
          <div className="mt-4 flex items-center gap-3 rounded-[14px] bg-success-soft p-4">
            <Leaf className="size-6 text-success" />
            <span className="text-body-m"><b className="text-success">{formatDA(job.price.discount)}</b> saved with {job.price.discountLabel}</span>
          </div>
          <div className="mt-5 flex items-center gap-2">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="size-2 rounded-full bg-brand" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.2 }} />
            ))}
            <span className="text-label text-fg-2">Checking posted routes and return trips</span>
          </div>
        </>
      )}
      {job.status === "scheduled" && <p className="mt-2 text-body-m text-fg-2">We start matching your driver 30 minutes before pickup. You&apos;ll get a notification.</p>}
      {job.driver && <DriverCard job={job} />}
      <Card className="mt-4 p-4">
        <p className="text-body-m">{job.pickup.label} → {job.dropoff.label}</p>
        <p className="mt-1 text-label text-fg-2">{VAN_SPECS[job.vanSize].label} van · {job.price.distanceKm} km · {formatDA(job.total)} · {job.payment}</p>
      </Card>
      <div className="mt-4 flex gap-2">
        {job.driver && <Button variant="secondary" icon={<MessageCircle className="size-5" />} onClick={onChat}>{t("track.chat")}</Button>}
        <Button variant="ghost" className="text-danger" onClick={onCancel}>{t("track.cancel")}</Button>
      </div>
    </div>
  );
}

function DriverCard({ job }: { job: JobV }) {
  const d = job.driver!;
  return (
    <Card className="mt-4 p-4">
      <div className="flex items-center gap-3">
        <div className="relative">
          <Avatar name={d.name} size={56} />
          {d.verified && <BadgeCheck className="absolute -bottom-1 -end-1 size-5 rounded-full bg-surface-0 text-info" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-l font-semibold">{d.name}</p>
          <p className="flex items-center gap-1 text-label text-fg-2">
            <Star className="size-3.5 fill-[var(--warning)] text-[color:var(--warning)]" /> {d.rating.toFixed(2)} · {d.jobsDone} jobs
          </p>
        </div>
        <div className="text-end">
          <p className="rounded-[6px] border-2 border-fg/80 px-1.5 text-label tabular" dir="ltr">{d.plate}</p>
          <p className="mt-1 text-caption text-fg-2">{d.vanColor} {d.vanModel}</p>
        </div>
      </div>
    </Card>
  );
}

function Active({ job, freeWaitMin, serverTime, unread, onChat, onCall, onShare, onSos, onCancel }: { job: JobV; freeWaitMin: number; serverTime: number; unread: string | null; onChat: () => void; onCall: () => void; onShare: () => void; onSos: () => void; onCancel: () => void }) {
  const { t, lang } = useI18n();
  const [now, setNow] = useState(serverTime);
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  const idx = TIMELINE.indexOf(job.status === "arrived" ? "arriving" : job.status === "accepted" ? "accepted" : job.status);
  const waitLeft = job.status === "arrived" && job.waitingStartedAt ? Math.max(0, freeWaitMin - Math.floor((now - job.waitingStartedAt) / 60000)) : null;
  const headline: Record<string, string> = {
    accepted: `${job.driver?.name.split(" ")[0]} accepted your move`,
    arriving: `${job.driver?.name.split(" ")[0]} is on the way`,
    arrived: `${job.driver?.name.split(" ")[0]} has arrived`,
    loading: "Loading your items",
    in_transit: `On the way to ${job.dropoff.label}`,
    unloading: "Unloading at drop-off",
  };
  return (
    <div>
      <div className="flex items-center justify-between">
        <StatusBadge status={job.status} label={t(`status.${job.status}` as never)} />
        <span className="text-caption text-fg-3">{job.code}</span>
      </div>
      <h1 className="mt-2 text-title-l">{headline[job.status]}</h1>
      {waitLeft !== null && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-1 flex items-center gap-1.5 text-label text-[color:var(--warning)]">
          <Clock className="size-4" /> {waitLeft > 0 ? t("track.waiting", { min: waitLeft }) : "Paid waiting has started"}
        </motion.p>
      )}

      {/* progress timeline */}
      <ol className="mt-5 flex items-center" aria-label="Progress">
        {TIMELINE.map((s, i) => (
          <li key={s} className="flex flex-1 items-center last:flex-none">
            <motion.span
              initial={false}
              animate={{ scale: i === idx ? [1, 1.25, 1] : 1, backgroundColor: i <= idx ? "var(--brand)" : "var(--surface-2)" }}
              transition={{ scale: { repeat: i === idx ? Infinity : 0, duration: 1.6 } }}
              className="flex size-6 shrink-0 items-center justify-center rounded-full text-white"
              title={t(`status.${s}` as never)}
            >
              {i < idx && <Check className="size-3.5" />}
            </motion.span>
            {i < TIMELINE.length - 1 && (
              <span className="mx-1 h-1 flex-1 overflow-hidden rounded-full bg-surface-2">
                <motion.span className="block h-full bg-brand" initial={false} animate={{ width: i < idx ? "100%" : i === idx ? `${Math.round((job.position?.progress ?? 0) * 100)}%` : "0%" }} transition={{ duration: 0.8 }} />
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-1.5 flex justify-between text-caption text-fg-3">
        <span>{t("status.accepted")}</span>
        <span>{t("status.in_transit")}</span>
        <span>{t("status.completed")}</span>
      </div>

      <DriverCard job={job} />

      <div className="mt-3 grid grid-cols-4 gap-2">
        {[
          { l: t("track.chat"), i: <MessageCircle className="size-5" />, f: onChat, dot: !!unread },
          { l: t("track.call"), i: <Phone className="size-5" />, f: onCall },
          { l: t("track.share"), i: <Share2 className="size-5" />, f: onShare },
          { l: t("track.safety"), i: <ShieldAlert className="size-5 text-danger" />, f: onSos },
        ].map((a) => (
          <motion.button key={a.l} whileTap={{ scale: 0.94 }} onClick={a.f} className="relative flex flex-col items-center gap-1.5 rounded-[14px] bg-surface-1 py-3 text-caption">
            {a.i}
            {a.l}
            {a.dot && <span className="absolute end-4 top-2.5 size-2 rounded-full bg-brand" />}
          </motion.button>
        ))}
      </div>
      {unread && (
        <button onClick={onChat} className="mt-3 flex w-full items-center gap-2 rounded-[12px] border border-line p-3 text-start text-body-m">
          <MessageCircle className="size-4 text-accent-ink" /> <span className="truncate">&ldquo;{unread}&rdquo;</span>
        </button>
      )}

      {job.pin && (
        <Card className="mt-4 flex items-center gap-4 p-4">
          <span className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-accent-ink"><KeyRound className="size-5" /></span>
          <div className="flex-1">
            <p className="text-label">{t("track.pin")}</p>
            <p className="text-caption text-fg-2">{t("track.pinHint")}</p>
          </div>
          <p className="text-[28px] font-bold tracking-[0.2em] tabular" dir="ltr">{job.pin}</p>
        </Card>
      )}

      {(job.proof.pickup.length > 0 || job.proof.dropoff.length > 0) && <Proof job={job} />}

      <Card className="mt-4 p-4">
        <div className="space-y-3">
          <p className="flex items-start gap-3 text-body-m"><span className="mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-fg" />{job.pickup.label}{job.pickup.floor ? ` · floor ${job.pickup.floor}${job.pickup.lift ? "" : ", no lift"}` : ""}</p>
          <p className="flex items-start gap-3 text-body-m"><span className="mt-1.5 size-2.5 shrink-0 rounded-[2px] bg-brand" />{job.dropoff.label}{job.dropoff.floor ? ` · floor ${job.dropoff.floor}${job.dropoff.lift ? "" : ", no lift"}` : ""}</p>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-label">
          <span className="text-fg-2">{job.payment === "cash" ? "Pay cash to driver" : job.payment === "card" ? "Card on completion" : "Wallet"}</span>
          <span className="tabular">{formatDA(job.total)}</span>
        </div>
      </Card>
      <p className="mt-3 text-center text-caption text-fg-3">{t("common.demo")} · {fmtTime(now, lang)}</p>
      {["accepted", "arriving", "arrived"].includes(job.status) && <Button full variant="ghost" className="mt-2 text-danger" onClick={onCancel}>{t("track.cancel")}</Button>}
    </div>
  );
}

function Proof({ job }: { job: JobV }) {
  const { t } = useI18n();
  const [zoom, setZoom] = useState<string | null>(null);
  return (
    <div className="mt-4">
      <p className="mb-2 flex items-center gap-1.5 text-label text-fg-2"><Camera className="size-4" /> {t("track.proof")}</p>
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {[...job.proof.pickup.map((p) => ({ p, l: "Pickup" })), ...job.proof.dropoff.map((p) => ({ p, l: "Drop-off" }))].map((x, i) => (
          <button key={i} onClick={() => setZoom(x.p)} className="relative h-20 w-28 shrink-0 overflow-hidden rounded-[10px]">
            <img src={x.p} alt={`${x.l} photo`} className="size-full object-cover" />
            <span className="absolute bottom-1 start-1 rounded bg-ink/70 px-1.5 text-[10px] text-white">{x.l}</span>
          </button>
        ))}
      </div>
      <Modal open={!!zoom} onClose={() => setZoom(null)} title={t("track.proof")}>
        {zoom && <img src={zoom} alt="Proof" className="w-full rounded-[12px]" />}
      </Modal>
    </div>
  );
}

function Completed({ job, act, busy }: { job: JobV; act: (b: Record<string, unknown>, ok?: string) => Promise<unknown>; busy: boolean }) {
  const { t, lang } = useI18n();
  const [rating, setRating] = useState(job.rating ?? 0);
  const [tags, setTags] = useState<string[]>(job.ratingTags);
  const [tip, setTip] = useState(job.tip);
  const [fav, setFav] = useState(false);
  const [report, setReport] = useState(false);
  useEffect(() => {
    if (job.driver) setFav(JSON.parse(localStorage.getItem("fg_fav") ?? "[]").includes(job.driver.id));
  }, [job.driver]);
  const toggleFav = () => {
    if (!job.driver) return;
    const list: string[] = JSON.parse(localStorage.getItem("fg_fav") ?? "[]");
    const next = list.includes(job.driver.id) ? list.filter((x) => x !== job.driver!.id) : [...list, job.driver.id];
    localStorage.setItem("fg_fav", JSON.stringify(next));
    setFav(next.includes(job.driver.id));
  };
  const done = job.statusLog.at(-1)?.at ?? job.updatedAt;
  return (
    <div>
      <div className="flex flex-col items-center text-center">
        <SuccessCheck />
        <h1 className="mt-3 text-title-l">{t("status.completed")}</h1>
        <p className="text-body-m text-fg-2">{fmtDate(done, lang)} · {fmtTime(done, lang)} · {job.code}</p>
      </div>

      {job.driver && (
        <Card className="mt-5 p-5">
          {job.rating ? (
            <div className="text-center">
              <Stars value={job.rating} className="justify-center" size={26} />
              <p className="mt-2 text-label text-fg-2">{t("track.thanks")}</p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <Avatar name={job.driver.name} size={48} />
                <p className="flex-1 text-body-l font-semibold">{t("track.rate", { name: job.driver.name.split(" ")[0] })}</p>
                <motion.button whileTap={{ scale: 0.8 }} onClick={toggleFav} aria-label="Favourite driver" aria-pressed={fav}>
                  <Heart className={cn("size-6 transition-colors", fav ? "fill-danger text-danger" : "text-fg-3")} />
                </motion.button>
              </div>
              <Stars value={rating} onChange={setRating} size={36} className="mt-4 justify-center gap-2" />
              <AnimatePresence>
                {rating > 0 && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="overflow-hidden">
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {(rating >= 4 ? ["On time", "Careful with items", "Friendly", "Clean van", "Great helpers"] : ["Late", "Rough handling", "Rude", "Wrong price"]).map((x) => (
                        <Chip key={x} active={tags.includes(x)} onClick={() => setTags((s) => (s.includes(x) ? s.filter((y) => y !== x) : [...s, x]))}>{x}</Chip>
                      ))}
                    </div>
                    {rating >= 4 && (
                      <>
                        <p className="mb-2 mt-5 text-center text-label text-fg-2">{t("track.tip")}</p>
                        <div className="flex justify-center gap-2">
                          {[0, 200, 300, 500].map((v) => (
                            <Chip key={v} active={tip === v} onClick={() => setTip(v)}>{v ? formatDA(v) : "No tip"}</Chip>
                          ))}
                        </div>
                      </>
                    )}
                    <Button full className="mt-5" loading={busy} onClick={() => act({ action: "rate", rating, tags, tip }, t("track.thanks"))}>{t("track.submit")}</Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </Card>
      )}

      <Card className="mt-4 p-5">
        <p className="mb-3 flex items-center gap-2 text-label"><Receipt className="size-4" /> {t("track.receipt")}</p>
        <dl className="space-y-1.5 text-body-m">
          {[
            [t("review.base"), job.price.base],
            [`${t("review.distance")} · ${job.price.distanceKm} km`, job.price.distance],
            [t("review.floors"), job.price.floors],
            [t("review.helpers"), job.price.helpers],
            ...job.extras.filter((x) => x.status === "approved").map((x) => [x.label, x.amount] as [string, number]),
            [t("review.fee"), job.price.bookingFee],
            [t("review.discount"), -job.price.discount],
            [t("track.tip"), job.tip],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k as string} className="flex justify-between">
                <dt className="text-fg-2">{k}</dt>
                <dd className={cn("tabular", (v as number) < 0 && "text-success")}>{formatDA(v as number)}</dd>
              </div>
            ))}
          <div className="flex justify-between border-t border-line pt-2 text-body-l font-semibold">
            <dt>{t("review.total")}</dt>
            <dd className="tabular">{formatDA(job.total + job.tip)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-caption text-fg-3">Paid by {job.payment}. A copy was sent to your email.</p>
      </Card>

      {(job.proof.pickup.length > 0 || job.proof.dropoff.length > 0) && <Proof job={job} />}

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Rebook job={job} />
        <Button variant="secondary" icon={<Flag className="size-5" />} onClick={() => setReport(true)}>{t("track.report")}</Button>
      </div>
      <ReportModal open={report} onClose={() => setReport(false)} act={act} busy={busy} />
    </div>
  );
}

function ReportModal({ open, onClose, act, busy }: { open: boolean; onClose: () => void; act: (b: Record<string, unknown>, ok?: string) => Promise<unknown>; busy: boolean }) {
  const { t } = useI18n();
  const [kind, setKind] = useState("damage");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  return (
    <Modal open={open} onClose={onClose} title={t("track.report")}>
      <div className="flex flex-wrap gap-2">
        {[["damage", "Damaged item"], ["missing", "Missing item"], ["overcharge", "Overcharged"], ["late", "Late"], ["behaviour", "Driver behaviour"], ["other", "Other"]].map(([k, l]) => (
          <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{l}</Chip>
        ))}
      </div>
      <TextArea className="mt-4" label="What happened?" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Describe the issue. Claims are reviewed within 5 business days." />
      <div className="mt-4"><PhotoPicker photos={photos} onChange={setPhotos} max={4} label="Photo evidence" /></div>
      <Button full className="mt-5" loading={busy} disabled={body.trim().length < 10} onClick={async () => { const r = await act({ action: "report", kind, body, photos }, "Report sent. We'll update you within 48 h."); if (r) onClose(); }}>{t("track.submit")}</Button>
    </Modal>
  );
}

function CancelForm({ job, onDone, busy }: { job: JobV; onDone: (reason: string) => void; busy: boolean }) {
  const [reason, setReason] = useState("Plans changed");
  const accepted = job.statusLog.find((s) => s.status === "accepted")?.at;
  const fee = accepted && Date.now() - accepted > 2 * 60000 && ACTIVE_STATUSES.includes(job.status) ? 300 : 0;
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {["Plans changed", "Driver is too far", "Booked by mistake", "Found another option", "Price too high"].map((r) => (
          <Chip key={r} active={reason === r} onClick={() => setReason(r)}>{r}</Chip>
        ))}
      </div>
      <div className={cn("mt-4 rounded-[12px] p-3 text-body-m", fee ? "bg-warning-soft" : "bg-success-soft")}>
        {fee ? `A ${formatDA(fee)} fee goes to your driver, who is already on the way.` : "Cancellation is free right now."}
      </div>
      <Button full variant="danger" className="mt-5" loading={busy} onClick={() => onDone(reason)}>Cancel move</Button>
    </div>
  );
}

function Rebook({ job }: { job: JobV }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Button
      variant="primary"
      className="mt-0"
      icon={<RotateCcw className="size-5" />}
      onClick={() => {
        resetDraft();
        setDraft({ pickup: job.pickup, dropoff: job.dropoff, stops: job.stops, category: job.category, items: job.items, vanSize: job.vanSize, helpers: job.helpers, payment: job.payment });
        router.push("/app/book?step=2");
      }}
    >
      {t("track.rebook")}
    </Button>
  );
}

