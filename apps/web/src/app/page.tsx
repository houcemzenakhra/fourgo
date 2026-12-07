"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import {
  ArrowRight, Camera, Clock, MapPin, PhoneOff, ShieldCheck, Smartphone, Sparkles, Star, Truck, Wallet, Route, Building2, Download, CheckCircle2,
} from "lucide-react";
import { Hero3D } from "@/components/three/Hero3D";
import { Button, Card, VanArt, Wordmark, AnimatedNumber, cn } from "@/components/ui";
import { LangSwitch, ThemeSwitch } from "@/components/chrome";
import { useI18n } from "@/components/providers";
import { VAN_SPECS, type VanSize } from "@/lib/types";
import { DEFAULT_SETTINGS } from "@/lib/pricing";

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: i * 0.08, duration: 0.6, ease: [0.2, 0, 0, 1] as const } }),
};

type BIP = Event & { prompt: () => Promise<void> };

export default function Landing() {
  const { t } = useI18n();
  const { scrollY } = useScroll();
  const headerBg = useTransform(scrollY, [0, 60], ["rgba(0,0,0,0)", "var(--surface-0)"]);
  const headerShadow = useTransform(scrollY, [0, 60], ["0 0 0 rgba(0,0,0,0)", "0 1px 0 var(--border)"]);
  const [install, setInstall] = useState<BIP | null>(null);
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstall(e as BIP);
    };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  return (
    <div className="overflow-x-clip">
      <motion.header style={{ background: headerBg, boxShadow: headerShadow }} className="fixed inset-x-0 top-0 z-50 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
          <Link href="/" aria-label="Fourgo home">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            <a href="#how" className="rounded-full px-3.5 py-2 text-label text-fg-2 hover:text-fg">{t("how.title")}</a>
            <a href="#routes" className="rounded-full px-3.5 py-2 text-label text-fg-2 hover:text-fg">{t("nav.routes")}</a>
            <a href="#drivers" className="rounded-full px-3.5 py-2 text-label text-fg-2 hover:text-fg">{t("nav.drivers")}</a>
            <a href="#business" className="rounded-full px-3.5 py-2 text-label text-fg-2 hover:text-fg">{t("nav.business")}</a>
          </nav>
          <div className="flex items-center gap-1">
            <LangSwitch />
            <ThemeSwitch />
            <Link href="/login" className="hidden h-10 items-center rounded-full px-4 text-label hover:bg-surface-1 sm:inline-flex">
              {t("nav.signin")}
            </Link>
            <Link href="/app/book">
              <Button size="sm" className="!h-10 !rounded-full !px-4">{t("nav.book")}</Button>
            </Link>
          </div>
        </div>
      </motion.header>

      {/* ---------------- Hero ---------------- */}
      <section className="relative pt-24 lg:pt-28">
        <div aria-hidden className="pointer-events-none absolute -top-40 end-[-10%] h-[620px] w-[620px] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--brand)_22%,transparent),transparent_65%)] blur-2xl" />
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 lg:grid-cols-[1.02fr_1fr] lg:px-8">
          <motion.div initial="hidden" animate="show" className="relative z-10 py-6 lg:py-16">
            <motion.div variants={fadeUp} custom={0} className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface-0 py-1.5 pe-3 ps-1.5 text-label shadow-card">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-caption font-semibold text-ink">
                <Sparkles className="size-3" /> New
              </span>
              Route chaining: Annaba · Algiers · Oran
            </motion.div>
            <motion.h1 variants={fadeUp} custom={1} className="max-w-xl text-[44px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[60px]">
              {t("hero.title")}
            </motion.h1>
            <motion.p variants={fadeUp} custom={2} className="mt-5 max-w-lg text-body-l text-fg-2">
              {t("hero.sub")}
            </motion.p>
            <motion.div variants={fadeUp} custom={3} className="mt-8 flex flex-wrap gap-3">
              <Link href="/app/book">
                <Button size="lg" icon={<MapPin className="size-5" />}>
                  {t("hero.cta")}
                  <ArrowRight className="size-5 rtl:rotate-180" />
                </Button>
              </Link>
              <Link href="/login?role=driver">
                <Button size="lg" variant="secondary" icon={<Truck className="size-5" />}>
                  {t("hero.cta2")}
                </Button>
              </Link>
            </motion.div>
            <motion.dl variants={fadeUp} custom={4} className="mt-10 grid max-w-lg grid-cols-3 gap-4">
              {[
                { v: 45, suffix: " s", k: "hero.stat1" as const },
                { v: 4.8, suffix: "★", k: "hero.stat2" as const, dec: true },
                { v: 40, suffix: "%", k: "hero.stat3" as const, prefix: "−" },
              ].map((s) => (
                <div key={s.k}>
                  <dt className="sr-only">{t(s.k)}</dt>
                  <dd className="text-title-l">
                    {s.prefix}
                    <AnimatedNumber value={s.v} format={(n) => (s.dec ? n.toFixed(1) : String(Math.round(n)))} />
                    {s.suffix}
                  </dd>
                  <p className="text-caption text-fg-2">{t(s.k)}</p>
                </div>
              ))}
            </motion.dl>
          </motion.div>
          <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, ease: [0.2, 0, 0, 1] }} className="relative aspect-square w-full">
            <Hero3D />
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.9 }} className="absolute bottom-[12%] start-[2%] hidden rounded-[16px] border border-line bg-surface-0/90 p-3 shadow-modal backdrop-blur sm:block">
              <p className="text-caption text-fg-2">Abderrahman · Renault Master</p>
              <p className="text-label">3 paid legs · 2% empty km</p>
              <p className="mt-1 text-title-m text-success">+48,950 DA</p>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ---------------- Trust strip ---------------- */}
      <section className="border-y border-line bg-surface-1/60">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-5 py-6 sm:grid-cols-4 lg:px-8">
          {[
            { i: <ShieldCheck className="size-5" />, l: "Verified drivers" },
            { i: <Camera className="size-5" />, l: "Photo proof at both ends" },
            { i: <PhoneOff className="size-5" />, l: "Masked calls & chat" },
            { i: <Wallet className="size-5" />, l: "Cash, CIB or Edahabia" },
          ].map((x) => (
            <div key={x.l} className="flex items-center gap-2.5 text-label text-fg-2">
              <span className="text-accent-ink">{x.i}</span>
              {x.l}
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- How it works ---------------- */}
      <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 lg:px-8 lg:py-28">
        <motion.h2 initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp} className="text-[34px] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[40px]">
          {t("how.title")}
        </motion.h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            { n: 1, icon: <MapPin className="size-6" />, title: t("how.1.t"), body: t("how.1.d") },
            { n: 2, icon: <Wallet className="size-6" />, title: t("how.2.t"), body: t("how.2.d") },
            { n: 3, icon: <Route className="size-6" />, title: t("how.3.t"), body: t("how.3.d") },
          ].map((s, i) => (
            <motion.div key={s.n} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }} variants={fadeUp} custom={i}>
              <Card className="group h-full p-6 transition-transform duration-300 hover:-translate-y-1">
                <div className="mb-8 flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-[14px] bg-brand-soft text-accent-ink transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-110">{s.icon}</span>
                  <span className="text-[44px] font-extrabold leading-none text-surface-2">0{s.n}</span>
                </div>
                <h3 className="text-title-m">{s.title}</h3>
                <p className="mt-2 text-body-m text-fg-2">{s.body}</p>
              </Card>
            </motion.div>
          ))}
        </div>

        <div className="mt-16 grid gap-5 sm:grid-cols-3">
          {(Object.keys(VAN_SPECS) as VanSize[]).map((v, i) => {
            const card = DEFAULT_SETTINGS.rateCards[v];
            return (
              <motion.div key={v} initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp} custom={i}>
                <Card className="group overflow-hidden p-6">
                  <motion.div whileHover={{ x: 8 }} transition={{ type: "spring", stiffness: 200 }} className="text-fg">
                    <VanArt size={v} active className="h-20 w-full" />
                  </motion.div>
                  <div className="mt-4 flex items-baseline justify-between">
                    <h3 className="text-title-m">{VAN_SPECS[v].label}</h3>
                    <span className="text-label text-fg-2">{VAN_SPECS[v].m3} m³</span>
                  </div>
                  <p className="mt-1 text-body-m text-fg-2">{VAN_SPECS[v].fits}</p>
                  <p className="mt-4 text-label">from <span className="text-accent-ink">{card.minimum.toLocaleString("fr-DZ")} DA</span></p>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* ---------------- Route chaining ---------------- */}
      <section id="routes" className="scroll-mt-20 bg-ink text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 lg:grid-cols-2 lg:px-8 lg:py-28">
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true }}>
            <motion.p variants={fadeUp} className="text-label text-[#ff9a5e]">Route chaining</motion.p>
            <motion.h2 variants={fadeUp} custom={1} className="mt-3 text-[34px] font-bold leading-[1.08] tracking-[-0.03em] sm:text-[44px]">
              {t("chain.title")}
            </motion.h2>
            <motion.p variants={fadeUp} custom={2} className="mt-4 max-w-lg text-body-l text-white/70">
              {t("chain.sub")}
            </motion.p>
            <motion.div variants={fadeUp} custom={3} className="mt-8 grid max-w-md grid-cols-3 gap-3">
              {[
                ["3", "paid legs instead of 1"],
                ["~0 km", "driven empty"],
                ["−40%", "for flexible customers"],
              ].map(([a, b]) => (
                <div key={a} className="rounded-[14px] bg-white/[0.06] p-4 ring-1 ring-white/10">
                  <p className="text-title-m">{a}</p>
                  <p className="text-caption text-white/60">{b}</p>
                </div>
              ))}
            </motion.div>
            <motion.div variants={fadeUp} custom={4} className="mt-8 flex flex-wrap gap-3">
              <Link href="/app/routes">
                <Button size="lg">{t("nav.routes")}</Button>
              </Link>
            </motion.div>
          </motion.div>
          <ChainMap />
        </div>
      </section>

      {/* ---------------- Drivers ---------------- */}
      <section id="drivers" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 lg:px-8 lg:py-28">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <motion.div initial={{ opacity: 0, y: 30, rotate: -2 }} whileInView={{ opacity: 1, y: 0, rotate: 0 }} viewport={{ once: true }} transition={{ duration: 0.7 }} className="order-2 mx-auto w-full max-w-[340px] lg:order-1">
            <PhoneMock />
          </motion.div>
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true }} className="order-1 lg:order-2">
            <motion.h2 variants={fadeUp} className="text-[34px] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[40px]">{t("drivers.title")}</motion.h2>
            <motion.p variants={fadeUp} custom={1} className="mt-4 max-w-lg text-body-l text-fg-2">{t("drivers.sub")}</motion.p>
            <ul className="mt-8 space-y-4">
              {[
                "Net earnings shown before you accept, no haggling",
                "Return-load offers the moment you accept a one-way trip",
                "Plan my week: chains that end at home",
                "Weekly payouts to CCP or bank, instant cash-out anytime",
              ].map((x, i) => (
                <motion.li key={x} variants={fadeUp} custom={i + 2} className="flex items-start gap-3 text-body-m">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                  {x}
                </motion.li>
              ))}
            </ul>
            <motion.div variants={fadeUp} custom={7} className="mt-8">
              <Link href="/login?role=driver">
                <Button size="lg" variant="dark" icon={<Truck className="size-5" />}>{t("hero.cta2")}</Button>
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ---------------- Business + install ---------------- */}
      <section id="business" className="mx-auto max-w-7xl scroll-mt-20 px-5 pb-20 lg:px-8">
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="relative overflow-hidden p-8">
            <Building2 className="size-8 text-accent-ink" />
            <h3 className="mt-5 text-title-l">Deliveries for shops and SMEs</h3>
            <p className="mt-2 max-w-md text-body-m text-fg-2">Saved pickup addresses, proof of delivery with PIN, monthly statement and CSV export. Same-day delivery without owning a van.</p>
            <Link href="/login" className="mt-6 inline-flex items-center gap-1.5 text-label text-accent-ink">
              Create a business account <ArrowRight className="size-4 rtl:rotate-180" />
            </Link>
          </Card>
          <Card className="relative overflow-hidden border-transparent bg-gradient-to-br from-[#16255c] to-[#24398a] p-8 text-white">
            <Smartphone className="size-8" />
            <h3 className="mt-5 text-title-l">Install Fourgo on your phone</h3>
            <p className="mt-2 max-w-md text-body-m text-white/80">No app store needed. Add Fourgo to your home screen for one-tap booking and live tracking.</p>
            <Button
              className="mt-6"
              icon={<Download className="size-5" />}
              onClick={async () => {
                if (install) await install.prompt();
                else alert("On iPhone: tap Share, then 'Add to Home Screen'. On Android: open the browser menu, then 'Install app'.");
              }}
            >
              Install app
            </Button>
          </Card>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-5 py-10 text-label text-fg-2 sm:flex-row sm:items-center lg:px-8">
          <div className="flex items-center gap-3">
            <Wordmark />
            <span className="text-fg-3">{t("brand.tagline")}</span>
          </div>
          <div className="flex flex-wrap gap-5">
            <Link href="/app">Customer app</Link>
            <Link href="/driver">Driver app</Link>
            <Link href="/admin">Ops console</Link>
            <span>© 2026 Fourgo</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* Animated Annaba → Algiers → Oran → Annaba loop */
function ChainMap() {
  const d = "M520 150 C 430 90, 340 92, 300 110 C 240 136, 170 150, 90 190 C 160 300, 400 300, 520 150";
  return (
    <div className="relative">
      <svg viewBox="0 0 600 340" className="w-full" role="img" aria-label="A van loop from Annaba to Algiers to Oran and back to Annaba">
        <defs>
          <linearGradient id="routeg" x1="0" x2="1">
            <stop offset="0" stopColor="#ff6b1a" />
            <stop offset="1" stopColor="#ffb07a" />
          </linearGradient>
        </defs>
        <path d="M40 120 C 140 70, 260 60, 360 70 S 540 90, 580 110 L 580 300 L 30 300 Z" fill="white" opacity="0.04" />
        <path d={d} fill="none" stroke="white" strokeOpacity="0.12" strokeWidth="14" strokeLinecap="round" />
        <motion.path d={d} fill="none" stroke="url(#routeg)" strokeWidth="4" strokeLinecap="round" strokeDasharray="10 10" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 2.4, ease: "easeInOut" }} />
        <g>
          <circle r="11" fill="#ff6b1a">
            <animateMotion dur="7s" repeatCount="indefinite" path={d} rotate="auto" />
          </circle>
          <circle r="20" fill="#ff6b1a" opacity="0.25">
            <animateMotion dur="7s" repeatCount="indefinite" path={d} />
            <animate attributeName="r" values="12;24;12" dur="1.6s" repeatCount="indefinite" />
          </circle>
        </g>
        {[
          { x: 520, y: 150, n: "Annaba", s: "home · 1 Merchandise", home: true },
          { x: 300, y: 110, n: "Algiers", s: "2 Furniture" },
          { x: 90, y: 190, n: "Oran", s: "3 Boxes back home" },
        ].map((c) => (
          <g key={c.n}>
            <circle cx={c.x} cy={c.y} r="9" fill={c.home ? "#0fb5a2" : "white"} stroke="#16255c" strokeWidth="3" />
            <text x={c.x} y={c.y - 22} textAnchor="middle" fill="white" fontSize="16" fontWeight="700">{c.n}</text>
            <text x={c.x} y={c.y + 30} textAnchor="middle" fill="white" fillOpacity="0.6" fontSize="12">{c.s}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function PhoneMock() {
  return (
    <div className="relative rounded-[44px] border-[10px] border-ink bg-ink shadow-modal dark:border-[#1d2a40]">
      <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-ink" />
      <div className="overflow-hidden rounded-[34px] bg-surface-0">
        <div className="relative h-[220px] bg-[linear-gradient(160deg,#fde7d6,#f5f7fa)]">
          <svg viewBox="0 0 300 220" className="absolute inset-0 size-full">
            <path d="M40 180 C 90 120, 160 150, 250 50" stroke="#ff6b1a" strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray="1 10" />
            <circle cx="40" cy="180" r="9" fill="#16255c" stroke="white" strokeWidth="3" />
            <rect x="242" y="42" width="16" height="16" rx="4" fill="#ff6b1a" stroke="white" strokeWidth="3" />
          </svg>
        </div>
        <div className="relative -mt-6 rounded-t-[24px] bg-surface-0 p-5 pt-6 shadow-sheet">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-brand-soft px-2.5 py-1 text-caption font-semibold text-accent-ink">New job · 18s</span>
            <span className="flex items-center gap-1 text-caption text-fg-2"><Clock className="size-3.5" /> 2.4 km away</span>
          </div>
          <p className="mt-3 text-caption text-fg-2">You earn</p>
          <p className="text-display">4,520 DA</p>
          <div className="mt-3 space-y-2 text-label">
            <p className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-ink" /> Hydra · 3rd floor, no lift</p>
            <p className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-brand" /> Chéraga · lift</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-medium text-fg-2">
            <span className="whitespace-nowrap rounded-full bg-surface-1 px-2 py-1">Medium van</span>
            <span className="whitespace-nowrap rounded-full bg-surface-1 px-2 py-1">1 helper</span>
            <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-surface-1 px-2 py-1"><Star className="size-3" />4.9</span>
          </div>
          <div className={cn("mt-5 flex h-14 items-center rounded-full bg-success/15 p-1")}>
            <span className="flex size-12 items-center justify-center rounded-full bg-success text-white"><ArrowRight className="size-6" /></span>
            <span className="flex-1 text-center text-body-m font-semibold text-success">Swipe to accept</span>
          </div>
        </div>
      </div>
    </div>
  );
}
