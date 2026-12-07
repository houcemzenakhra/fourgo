"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { AnimatePresence, motion } from "motion/react";
import {
  Navigation, MessageCircle, Phone, ShieldAlert, Plus, Clock, Camera, KeyRound, ArrowRight, Wallet, AlertTriangle, CalendarClock, Package, Users, Layers, Star,
  Banknote, CreditCard, CheckCircle2, Route, ImageIcon, UserRound,
} from "lucide-react";
import { LiveMap, type MapMarker, type MapRoute } from "@/components/map/LiveMap";
import { AnimatedNumber, Avatar, Badge, Button, Card, CountdownRing, Input, MapSheet, Modal, PhotoPicker, Stars, StatusBadge, SuccessCheck, SwipeToAccept, Toggle, cn } from "@/components/ui";
import { ChatModal } from "@/components/customer/Chat";
import { NotificationBell } from "@/components/chrome";
import { DriverNav } from "./DriverNav";
import { useI18n, useToast } from "@/components/providers";
import { call, fmtDate, fmtTime } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import { VAN_SPECS, type Driver, type Job, type User } from "@/lib/types";

type JobV = Job & { position: { lat: number; lng: number; heading: number; progress: number; etaMin: number | null } | null; driver: { name: string } | null };
type State = {
  driver: Driver;
  user: User;
  offer: (JobV & { expiresAt: number; pickupKm: number }) | null;
  active: JobV | null;
  assigned: JobV[];
  today: { jobs: number; earnings: number };
  returnLoads: (JobV & { deadheadKm: number })[];
  unread: number;
  freeWaitMin: number;
  cashLimit: number;
  serverTime: number;
};

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.18, 0.36].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i === 2 ? 1046 : 784;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.18);
    });
  } catch {}
}

const floorTxt = (f: number, lift: boolean) => (f === 0 ? "ground floor" : `floor ${f}${lift ? ", lift" : ", no lift"}`);

const sample = (label: string, hue: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'><rect width='400' height='300' fill='hsl(${hue},35%,70%)'/><rect x='80' y='110' width='120' height='120' rx='8' fill='hsl(${hue},30%,45%)'/><rect x='210' y='80' width='110' height='150' rx='8' fill='hsl(${hue},30%,38%)'/><text x='20' y='36' font-family='Arial' font-size='18' font-weight='700' fill='white'>${label}</text></svg>`)}`;

export default function DriverHome() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const { data, mutate } = useSWR<State>("/api/driver/state", { refreshInterval: 15000 });
  const [busy, setBusy] = useState(false);
  const [chat, setChat] = useState(false);
  const [sos, setSos] = useState(false);
  const [extra, setExtra] = useState(false);
  const [finished, setFinished] = useState<JobV | null>(null);
  const [gps, setGps] = useState(false);
  const lastOffer = useRef<string | null>(null);
  const lastActive = useRef<JobV | null>(null);

  useEffect(() => {
    setGps(localStorage.getItem("fg_gps") === "1");
  }, []);
  // real GPS (optional): the demo simulates movement by default
  useEffect(() => {
    if (!gps || !data?.driver.online || !navigator.geolocation) return;
    let last = 0;
    const id = navigator.geolocation.watchPosition((p) => {
      if (Date.now() - last < 8000) return;
      last = Date.now();
      call("/api/driver/action", { body: { action: "gps", lat: p.coords.latitude, lng: p.coords.longitude, heading: p.coords.heading ?? 0 } }).catch(() => {});
    });
    return () => navigator.geolocation.clearWatch(id);
  }, [gps, data?.driver.online]);

  useEffect(() => {
    if (data?.offer && data.offer.id !== lastOffer.current) {
      lastOffer.current = data.offer.id;
      beep();
      navigator.vibrate?.([200, 100, 200, 100, 300]);
      if (document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("New job", { body: `${formatDA(data.offer.price.driverNet)} · ${data.offer.pickup.label}` });
    }
    if (lastActive.current && !data?.active) {
      // just finished (or cancelled)
      const prev = lastActive.current;
      call<{ job: JobV }>(`/api/jobs/${prev.id}`).then((r) => r.job.status === "completed" && setFinished(r.job)).catch(() => {});
    }
    lastActive.current = data?.active ?? null;
  }, [data]);

  async function act(body: Record<string, unknown>, ok?: string) {
    setBusy(true);
    try {
      const r = await call(`/api/driver/action`, { body });
      await mutate();
      if (ok) toast("success", ok);
      return r;
    } catch (e) {
      toast("error", (e as Error).message);
      navigator.vibrate?.([40, 40, 40]);
    } finally {
      setBusy(false);
    }
  }

  const d = data?.driver;
  const job = data?.active;
  const { markers, routes, fit } = useMemo(() => {
    const m: MapMarker[] = [];
    const r: MapRoute[] = [];
    if (!d) return { markers: m, routes: r, fit: undefined };
    const me = job?.position ?? { lat: d.lat, lng: d.lng, heading: d.heading };
    m.push({ id: "me", kind: "van", lat: me.lat, lng: me.lng, heading: me.heading, pulse: d.online, tone: d.online ? "brand" : "muted" });
    let fit: { lat: number; lng: number }[] = [me];
    if (job) {
      m.push({ id: "p", kind: "pickup", ...job.pickup }, { id: "dd", kind: "dropoff", ...job.dropoff });
      if (["accepted", "arriving", "arrived"].includes(job.status)) {
        r.push({ id: "a", from: job.startPos ?? me, to: job.pickup, style: "active" });
        r.push({ id: "t", from: job.pickup, to: job.dropoff, style: "muted" });
        fit = [me, job.pickup];
      } else {
        r.push({ id: "t", from: job.pickup, to: job.dropoff, style: "active" });
        fit = [me, job.dropoff];
      }
      data?.returnLoads.forEach((rl) => m.push({ id: `rl${rl.id}`, kind: "dot", lat: rl.pickup.lat, lng: rl.pickup.lng, tone: "success", label: `Return load · ${formatDA(rl.price.driverNet)}` }));
    } else if (data?.offer) {
      m.push({ id: "op", kind: "pickup", ...data.offer.pickup }, { id: "od", kind: "dropoff", ...data.offer.dropoff });
      r.push({ id: "o", from: data.offer.pickup, to: data.offer.dropoff, style: "active" });
      fit = [me, data.offer.pickup, data.offer.dropoff];
    } else {
      m.push({ id: "home", kind: "home", lat: d.home.lat, lng: d.home.lng, label: `Home · ${d.home.label}` });
    }
    return { markers: m, routes: r, fit };
  }, [d, job, data?.offer, data?.returnLoads]);

  if (!data || !d)
    return (
      <div className="fixed inset-0">
        <div className="size-full skeleton !rounded-none" />
      </div>
    );

  const cashBlocked = d.cashOwed >= data.cashLimit;
  return (
    <div className="fixed inset-0">
      <DriverNav floating />
      <div className="absolute inset-0 lg:start-[452px]">
        <LiveMap markers={markers} routes={routes} fit={fit} zoom={13} padding={[90, 60, 420, 60]} />
      </div>

      {/* top bar (mobile) */}
      <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[500] flex items-center justify-between lg:hidden">
        <Link href="/driver/account" aria-label="Account"><Avatar name={data.user.name} size={44} className="ring-4 ring-surface-0" /></Link>
        <motion.div layout className="flex items-center gap-2 rounded-full bg-surface-0 px-4 py-2.5 shadow-card">
          <Wallet className="size-4 text-success" />
          <span className="text-label">{t("driver.today")}</span>
          <AnimatedNumber value={data.today.earnings} format={(n) => formatDA(n)} className="text-label" />
        </motion.div>
        <div className="rounded-full bg-surface-0 shadow-card"><NotificationBell /></div>
      </div>

      {/* active job: next address banner */}
      {job && (
        <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="absolute inset-x-4 top-[calc(max(1rem,env(safe-area-inset-top))+56px)] z-[500] mx-auto flex max-w-xl items-center gap-3 rounded-[16px] bg-ink p-3 ps-4 text-white shadow-modal lg:start-[468px] lg:top-4 lg:mx-0">
          <div className="min-w-0 flex-1">
            <p className="text-caption text-white/60">{["accepted", "arriving", "arrived", "loading"].includes(job.status) ? "Pickup" : "Drop-off"}{job.position?.etaMin ? ` · ${job.position.etaMin} min` : ""}</p>
            <p className="truncate text-body-l font-semibold">{["accepted", "arriving", "arrived", "loading"].includes(job.status) ? job.pickup.label : job.dropoff.label}</p>
          </div>
          <NavButtons to={["accepted", "arriving", "arrived", "loading"].includes(job.status) ? job.pickup : job.dropoff} />
        </motion.div>
      )}

      <MapSheet snap={job ? "half" : "half"}>
        {job ? (
          <ActiveJob job={job} data={data} busy={busy} act={act} onChat={() => setChat(true)} onSos={() => setSos(true)} onExtra={() => setExtra(true)} lang={lang} />
        ) : (
          <Idle data={data} busy={busy} act={act} cashBlocked={cashBlocked} lang={lang} />
        )}
      </MapSheet>

      {/* full-screen offer */}
      <AnimatePresence>
        {data.offer && !job && <Offer key={data.offer.id} offer={data.offer} busy={busy} act={act} />}
      </AnimatePresence>

      {job && <ChatModal jobId={job.id} open={chat} onClose={() => setChat(false)} title="Customer" quick={["I'm 5 minutes away", "I've arrived", "I'm at the entrance", "Please come down"]} />}
      <Modal open={sos} onClose={() => setSos(false)} title="Safety">
        <div className="space-y-3">
          <Button full size="lg" variant="danger" icon={<ShieldAlert className="size-5" />} onClick={() => { act({ action: "sos", jobId: job?.id, kind: "sos" }, "Fourgo safety alerted"); setSos(false); }}>Send SOS to Fourgo</Button>
          <Button full variant="secondary" onClick={() => { act({ action: "sos", jobId: job?.id, kind: "accident" }, "Accident reported"); setSos(false); }}>Report an accident</Button>
          <Button full variant="secondary" onClick={() => { act({ action: "sos", jobId: job?.id, kind: "abusive_customer" }, "Reported"); setSos(false); }}>Report abusive customer</Button>
          <a href="tel:14" className="block"><Button full variant="ghost">Call civil protection (14)</Button></a>
        </div>
      </Modal>
      {job && <ExtraModal open={extra} onClose={() => setExtra(false)} onSend={(b) => act({ action: "request_extra", jobId: job.id, ...b }, "Sent to customer for approval").then((r) => r && setExtra(false))} busy={busy} />}
      <FinishedModal job={finished} onClose={() => setFinished(null)} act={act} />
    </div>
  );
}

function NavButtons({ to }: { to: { lat: number; lng: number } }) {
  return (
    <div className="flex gap-2">
      <a href={`https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=driving`} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-1.5 rounded-full bg-brand px-4 text-label text-ink">
        <Navigation className="size-4" /> Maps
      </a>
      <a href={`https://waze.com/ul?ll=${to.lat},${to.lng}&navigate=yes`} target="_blank" rel="noreferrer" className="flex h-11 items-center rounded-full bg-white/10 px-3 text-label">Waze</a>
    </div>
  );
}

function Idle({ data, busy, act, cashBlocked, lang }: { data: State; busy: boolean; act: (b: Record<string, unknown>, ok?: string) => Promise<unknown>; cashBlocked: boolean; lang: string }) {
  const { t } = useI18n();
  const d = data.driver;
  return (
    <div>
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <p className={cn("text-label", d.online ? "text-success" : "text-fg-2")}>{d.online ? t("driver.online") : t("driver.offline")}</p>
          <h1 className="text-title-l">{d.online ? "Looking for jobs near you" : "Ready to earn?"}</h1>
        </div>
        <Toggle big checked={d.online} onChange={(on) => act({ action: on ? "online" : "offline" }, on ? "You're online" : "You're offline")} label={d.online ? t("driver.goOffline") : t("driver.goOnline")} />
      </div>

      <AnimatePresence>
        {d.online && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mt-4 flex items-center gap-3 rounded-[14px] bg-success-soft p-3.5">
              <span className="relative flex size-3"><span className="absolute inset-0 animate-ping rounded-full bg-success" /><span className="relative size-3 rounded-full bg-success" /></span>
              <span className="text-body-m">Jobs appear here with the price before you accept. Keep the app open.</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {!d.online && (
        <Button full size="xl" className="mt-5" loading={busy} onClick={() => act({ action: "online" }, "You're online")}>{t("driver.goOnline")}</Button>
      )}

      {cashBlocked && (
        <Card className="mt-4 flex items-start gap-3 border-warning/40 bg-warning-soft p-4">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[color:var(--warning)]" />
          <div className="flex-1 text-body-m">
            You owe {formatDA(d.cashOwed)} in cash commission. Settle it to receive cash jobs.
            <Link href="/driver/earnings" className="mt-1 block text-label text-accent-ink">Settle now</Link>
          </div>
        </Card>
      )}

      <div className="mt-5 grid grid-cols-3 gap-2">
        {[
          { l: t("driver.today"), v: formatDA(data.today.earnings) },
          { l: "Jobs today", v: String(data.today.jobs) },
          { l: "Rating", v: `${data.user.rating.toFixed(2)}★` },
        ].map((s) => (
          <Card key={s.l} className="p-3">
            <p className="text-caption text-fg-2">{s.l}</p>
            <p className="mt-0.5 text-body-l font-bold tabular">{s.v}</p>
          </Card>
        ))}
      </div>

      {data.assigned.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-title-m">{t("driver.assigned")}</h2>
          <div className="space-y-2">
            {data.assigned.map((j) => (
              <Card key={j.id} className="p-4">
                <div className="flex items-center justify-between">
                  <Badge tone={j.chainId ? "bg-success-soft text-success" : "bg-info-soft text-info"}>{j.chainId ? <><Layers className="size-3" /> Chain</> : j.intercity ? "Intercity" : "Scheduled"}</Badge>
                  <span className="text-caption text-fg-2">{j.scheduledAt && `${fmtDate(j.scheduledAt, lang)} · ${fmtTime(j.scheduledAt, lang)}`}</span>
                </div>
                <p className="mt-2 text-body-m font-semibold">{j.pickup.label} → {j.dropoff.label}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-label text-fg-2">{j.price.distanceKm} km · {VAN_SPECS[j.vanSize].label}</span>
                  <span className="text-body-m font-bold text-success">{formatDA(j.price.driverNet)}</span>
                </div>
                <Button full size="md" variant="dark" className="mt-3" loading={busy} onClick={() => act({ action: "start_assigned", jobId: j.id }, "Job started")}>{t("driver.start")}</Button>
              </Card>
            ))}
          </div>
        </>
      )}

      <Link href="/driver/plan">
        <Card className="mt-6 flex items-center gap-3 bg-ink p-4 text-white">
          <Route className="size-7 text-[#ff9a5e]" />
          <div className="flex-1">
            <p className="text-label">Plan my week</p>
            <p className="text-caption text-white/60">Chains that end at {d.home.label}, zero empty kilometres</p>
          </div>
          <ArrowRight className="size-5 rtl:rotate-180" />
        </Card>
      </Link>
      <p className="mt-4 text-center text-caption text-fg-3">{d.vanColor} {d.vanModel} · <span dir="ltr">{d.plate}</span> · {VAN_SPECS[d.vanSize].label} {VAN_SPECS[d.vanSize].m3} m³</p>
    </div>
  );
}

function Offer({ offer, busy, act }: { offer: NonNullable<State["offer"]>; busy: boolean; act: (b: Record<string, unknown>, ok?: string) => Promise<unknown> }) {
  const { t } = useI18n();
  const total = 20000;
  const floors = (offer.pickup.lift ? 0 : offer.pickup.floor) + (offer.dropoff.lift ? 0 : offer.dropoff.floor);
  return (
    <motion.div className="fixed inset-0 z-[1600] flex items-end justify-center bg-ink/55 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div
        role="dialog"
        aria-label={t("driver.offer")}
        initial={{ y: 80, scale: 0.96 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 80, opacity: 0 }}
        transition={{ type: "spring", stiffness: 340, damping: 30 }}
        className="w-full max-w-md rounded-t-[28px] bg-surface-0 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-modal sm:rounded-[28px]"
      >
        <div className="flex items-start justify-between">
          <div>
            <Badge tone="bg-brand text-ink">{t("driver.offer")}</Badge>
            <p className="mt-3 text-label text-fg-2">{t("driver.net")}</p>
            <motion.p initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="text-[44px] font-extrabold leading-none tracking-[-0.03em] tabular">{formatDA(offer.price.driverNet)}</motion.p>
            <p className="mt-1 text-caption text-fg-3">Customer pays {formatDA(offer.total)} · {offer.payment === "cash" ? "cash" : "card"}</p>
          </div>
          <CountdownRing total={total} endsAt={offer.expiresAt} size={84} />
        </div>
        <div className="mt-4 space-y-2.5 rounded-[16px] bg-surface-1 p-4">
          <p className="flex items-start gap-3 text-body-m"><span className="mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-fg" /><span><b>{offer.pickup.label}</b><span className="block text-caption text-fg-2">{t("driver.pickupIn", { km: offer.pickupKm.toFixed(1) })} · {floorTxt(offer.pickup.floor, offer.pickup.lift)}</span></span></p>
          <p className="flex items-start gap-3 text-body-m"><span className="mt-1.5 size-2.5 shrink-0 rounded-[2px] bg-brand" /><span><b>{offer.dropoff.label}</b><span className="block text-caption text-fg-2">{offer.price.distanceKm} km trip · ~{offer.price.durationMin} min · {floorTxt(offer.dropoff.floor, offer.dropoff.lift)}</span></span></p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-caption">
          <Badge><Package className="size-3" />{VAN_SPECS[offer.vanSize].label}</Badge>
          <Badge><Users className="size-3" />{t("common.helpers", { n: offer.helpers })}</Badge>
          {floors > 0 && <Badge tone="bg-warning-soft text-[color:var(--warning)]">{floors} floors no lift</Badge>}
          {offer.items.slice(0, 3).map((i) => <Badge key={i.id}>{i.qty}× {i.label}</Badge>)}
          {offer.photos.length > 0 && <Badge><ImageIcon className="size-3" />{offer.photos.length} photos</Badge>}
        </div>
        {offer.photos.length > 0 && (
          <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar">{offer.photos.map((p, i) => <img key={i} src={p} alt="" className="h-16 w-20 shrink-0 rounded-[10px] object-cover" />)}</div>
        )}
        <div className="mt-5">
          <SwipeToAccept label={t("driver.accept")} disabled={busy} onAccept={() => act({ action: "accept", jobId: offer.id }, "Job accepted. Head to pickup.")} />
        </div>
        <button onClick={() => act({ action: "decline", jobId: offer.id })} className="mt-3 w-full py-2 text-label text-fg-2 hover:text-fg">{t("driver.declineBtn")}</button>
      </motion.div>
    </motion.div>
  );
}

function ActiveJob({ job, data, busy, act, onChat, onSos, onExtra, lang }: { job: JobV; data: State; busy: boolean; act: (b: Record<string, unknown>, ok?: string) => Promise<unknown>; onChat: () => void; onSos: () => void; onExtra: () => void; lang: string }) {
  const { t } = useI18n();
  const [photos, setPhotos] = useState<string[]>([]);
  const [pin, setPin] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  useEffect(() => setPhotos([]), [job.status]);
  const waited = job.waitingStartedAt ? Math.floor((now - job.waitingStartedAt) / 1000) : 0;
  const freeLeft = data.freeWaitMin * 60 - waited;
  const pendingExtra = job.extras.find((x) => x.status === "pending");

  const steps = [
    { s: ["accepted", "arriving"], label: t("driver.arrived"), action: "arrived" },
    { s: ["arrived"], label: t("driver.startLoading"), action: "start_loading", photos: true },
    { s: ["loading"], label: t("driver.startTrip"), action: "start_trip" },
    { s: ["in_transit"], label: t("driver.arrivedDrop"), action: "arrived_dropoff" },
    { s: ["unloading"], label: t("driver.finish"), action: "complete", photos: true, pin: true },
  ];
  const step = steps.find((x) => x.s.includes(job.status))!;
  const stepIdx = steps.indexOf(step);
  const needPhotos = !!step.photos && photos.length < 2;
  const needPin = !!step.pin && pin.length !== 4;

  return (
    <div>
      <div className="flex items-center justify-between">
        <StatusBadge status={job.status} label={t(`status.${job.status}` as never)} />
        <span className="text-body-l font-bold text-success tabular">{formatDA(job.price.driverNet + job.extras.filter((x) => x.status === "approved").reduce((a, x) => a + x.amount * 0.85, 0))}</span>
      </div>

      <ol className="mt-4 space-y-1">
        {steps.map((s, i) => (
          <li key={s.action} className={cn("flex items-center gap-3 rounded-[12px] px-3 py-2 text-body-m transition-colors", i === stepIdx && "bg-brand-soft/60 font-semibold")}>
            <motion.span initial={false} animate={{ scale: i === stepIdx ? 1.1 : 1 }} className={cn("flex size-6 items-center justify-center rounded-full text-caption", i < stepIdx ? "bg-success text-white" : i === stepIdx ? "bg-brand text-ink" : "bg-surface-2 text-fg-3")}>
              {i < stepIdx ? <CheckCircle2 className="size-4" /> : i + 1}
            </motion.span>
            <span className={cn(i > stepIdx && "text-fg-3")}>{s.label}</span>
          </li>
        ))}
      </ol>

      {job.status === "arrived" && (
        <div className={cn("mt-4 flex items-center gap-3 rounded-[14px] p-3.5", freeLeft > 0 ? "bg-surface-1" : "bg-warning-soft")}>
          <Clock className="size-5" />
          <span className="flex-1 text-body-m">{freeLeft > 0 ? "Free waiting" : "Paid waiting (customer notified)"}</span>
          <span className="text-title-m tabular">{String(Math.floor(Math.abs(freeLeft) / 60)).padStart(2, "0")}:{String(Math.abs(freeLeft) % 60).padStart(2, "0")}</span>
        </div>
      )}

      {step.photos && (
        <div className="mt-4">
          <PhotoPicker photos={photos} onChange={setPhotos} max={6} min={2} capture label={job.status === "arrived" ? "Photos before loading" : "Photos at drop-off"} />
          <button onClick={() => setPhotos([sample("Photo 1", 30), sample("Photo 2", 210)])} className="mt-2 text-caption text-accent-ink">Use sample photos (demo)</button>
        </div>
      )}
      {step.pin && (
        <div className="mt-4">
          <Input label="Customer PIN" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} prefix={<KeyRound className="size-4" />} hint="Ask the customer for the 4-digit code shown in their app." />
        </div>
      )}
      {pendingExtra && <p className="mt-3 rounded-[12px] bg-info-soft p-3 text-label text-info">Waiting for the customer to approve +{formatDA(pendingExtra.amount)} ({pendingExtra.label})</p>}

      <Button full size="xl" className="mt-4" loading={busy} disabled={needPhotos || needPin} onClick={() => act({ action: step.action, jobId: job.id, photos, pin }, step.action === "complete" ? "Job completed" : undefined)} icon={step.photos ? <Camera className="size-5" /> : undefined}>
        {step.label}
      </Button>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {[
          { l: t("track.chat"), i: <MessageCircle className="size-5" />, f: onChat },
          { l: t("track.call"), i: <Phone className="size-5" />, f: () => alert("Calling the customer through Fourgo (number masked).") },
          { l: t("driver.addExtra"), i: <Plus className="size-5" />, f: onExtra },
          { l: t("driver.sos"), i: <ShieldAlert className="size-5 text-danger" />, f: onSos },
        ].map((a) => (
          <motion.button key={a.l} whileTap={{ scale: 0.94 }} onClick={a.f} className="flex flex-col items-center gap-1.5 rounded-[14px] bg-surface-1 py-3 text-caption">
            {a.i}
            {a.l}
          </motion.button>
        ))}
      </div>

      <Card className="mt-4 p-4">
        <p className="mb-2 flex items-center justify-between text-label">
          <span className="flex items-center gap-1.5"><UserRound className="size-4" /> Customer job {job.code}</span>
          <span className="flex items-center gap-1 text-fg-2">{job.payment === "cash" ? <Banknote className="size-4" /> : <CreditCard className="size-4" />} {job.payment === "cash" ? `Collect ${formatDA(job.total)}` : "Paid by card"}</span>
        </p>
        <p className="text-body-m">{job.pickup.label} · {floorTxt(job.pickup.floor, job.pickup.lift)}</p>
        {job.pickup.notes && <p className="text-caption text-fg-2">“{job.pickup.notes}”</p>}
        <p className="mt-1 text-body-m">{job.dropoff.label} · {floorTxt(job.dropoff.floor, job.dropoff.lift)}</p>
        {job.items.length > 0 && <p className="mt-2 text-caption text-fg-2">{job.items.map((i) => `${i.qty}× ${i.label}`).join(" · ")}</p>}
        <p className="mt-1 text-caption text-fg-3">{VAN_SPECS[job.vanSize].label} · {job.helpers} helper(s) · {job.price.distanceKm} km</p>
      </Card>

      {data.returnLoads.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 flex items-center gap-2 text-title-m"><Route className="size-5 text-success" /> {t("driver.returnLoads")}</h3>
          <div className="space-y-2">
            {data.returnLoads.map((r) => (
              <Card key={r.id} className="flex items-center gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body-m font-medium">{r.pickup.label} → {r.dropoff.label}</p>
                  <p className="text-caption text-fg-2">{r.deadheadKm} km from drop-off · {r.windowStart && fmtDate(r.windowStart, lang)}</p>
                </div>
                <div className="text-end">
                  <p className="text-body-m font-bold text-success">+{formatDA(r.price.driverNet)}</p>
                  <button onClick={() => act({ action: "claim", jobId: r.id }, "Return load added to your upcoming jobs")} className="text-label text-accent-ink">Take it</button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
      {["accepted", "arriving", "arrived"].includes(job.status) && (
        <button onClick={() => confirm("Cancel this job? It lowers your acceptance rate.") && act({ action: "cancel", jobId: job.id, reason: "Driver cancelled" }, "Job cancelled")} className="mt-5 w-full text-center text-label text-danger">Cancel job</button>
      )}
    </div>
  );
}

function ExtraModal({ open, onClose, onSend, busy }: { open: boolean; onClose: () => void; onSend: (b: { label: string; amount: number; kind: string }) => void; busy: boolean }) {
  const [label, setLabel] = useState("Extra wardrobe");
  const [amount, setAmount] = useState(800);
  const [kind, setKind] = useState("item");
  return (
    <Modal open={open} onClose={onClose} title="Request a price change">
      <div className="flex gap-2">
        {[["item", "Extra item"], ["stop", "Extra stop"]].map(([k, l]) => (
          <button key={k} onClick={() => setKind(k)} className={cn("flex-1 rounded-[12px] border p-3 text-label", kind === k ? "border-brand bg-brand-soft" : "border-line")}>{l}</button>
        ))}
      </div>
      <Input className="mt-4" label="What's extra?" value={label} onChange={(e) => setLabel(e.target.value)} />
      <Input className="mt-3" label="Amount (DA)" inputMode="numeric" value={String(amount)} onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, "")) || 0)} />
      <p className="mt-3 text-caption text-fg-3">The customer approves in their app before the price changes. You keep 85%.</p>
      <Button full className="mt-5" loading={busy} disabled={!label.trim() || amount < 10} onClick={() => onSend({ label, amount, kind })}>Send for approval</Button>
    </Modal>
  );
}

function FinishedModal({ job, onClose, act }: { job: JobV | null; onClose: () => void; act: (b: Record<string, unknown>, ok?: string) => Promise<unknown> }) {
  const [rating, setRating] = useState(5);
  return (
    <Modal open={!!job} onClose={onClose}>
      {job && (
        <div className="flex flex-col items-center py-2 text-center">
          <SuccessCheck size={88} />
          <p className="mt-3 text-title-l">Job complete</p>
          <p className="text-display text-success"><AnimatedNumber value={job.price.driverNet} format={(n) => `+${formatDA(n)}`} /></p>
          <p className="mt-1 text-caption text-fg-2">{job.payment === "cash" ? "Cash collected. Commission added to your balance." : "Card payment added to your balance."}</p>
          <p className="mb-2 mt-5 text-label">Rate the customer</p>
          <Stars value={rating} onChange={setRating} size={30} />
          <Button full className="mt-5" onClick={() => { act({ action: "rate_customer", jobId: job.id, rating }); onClose(); }} icon={<Star className="size-4" />}>Done</Button>
          <Link href="/driver/plan" className="mt-3 text-label text-accent-ink" onClick={onClose}><CalendarClock className="me-1 inline size-4" />Find a return load</Link>
        </div>
      )}
    </Modal>
  );
}
