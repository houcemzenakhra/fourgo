"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Phone, Truck, Package, ShieldCheck, User } from "lucide-react";
import { Button, Input, Segmented, Wordmark, cn } from "@/components/ui";
import { LangSwitch, ThemeSwitch } from "@/components/chrome";
import { useI18n, useToast } from "@/components/providers";
import { call } from "@/lib/client";
import { useSWRConfig } from "swr";

const DEMO = [
  { phone: "0550000001", name: "Amina Benali", role: "Customer", icon: <User className="size-4" /> },
  { phone: "0550000002", name: "Karim Haddad", role: "Business", icon: <Package className="size-4" /> },
  { phone: "0660000001", name: "Abderrahman", role: "Driver · Annaba", icon: <Truck className="size-4" /> },
  { phone: "0660000002", name: "Yacine", role: "Driver · Algiers", icon: <Truck className="size-4" /> },
  { phone: "0770000001", name: "Sofiane", role: "Ops admin", icon: <ShieldCheck className="size-4" /> },
];

function LoginInner() {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const { mutate } = useSWRConfig();
  const [step, setStep] = useState<"phone" | "code" | "name">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"customer" | "driver">(params.get("role") === "driver" ? "driver" : "customer");
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [devCode, setDevCode] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const i = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(i);
  }, [resendIn]);

  async function sendOtp(p = phone) {
    setLoading(true);
    try {
      const r = await call<{ devCode?: string; resendIn: number }>("/api/auth/otp", { body: { phone: p } });
      setDevCode(r.devCode ?? null);
      setResendIn(r.resendIn);
      setStep("code");
      return r.devCode;
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function verify(c = code, p = phone, n?: string) {
    setLoading(true);
    try {
      const r = await call<{ needsName?: boolean; home?: string }>("/api/auth/verify", { body: { phone: p, code: c, name: n, role } });
      if (r.needsName) {
        setStep("name");
        // OTP is consumed only on success, request a fresh one silently for the name step
        await call("/api/auth/otp", { body: { phone: p } });
        return;
      }
      await mutate("/api/me");
      router.replace(params.get("next") ?? r.home ?? "/app");
    } catch (e) {
      toast("error", (e as Error).message);
      setCode("");
    } finally {
      setLoading(false);
    }
  }

  async function demo(p: string) {
    setPhone(p);
    const c = await sendOtp(p);
    if (c) {
      setCode(c);
      await verify(c, p);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-5 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="Fourgo home"><Wordmark /></Link>
          <div className="flex items-center"><LangSwitch /><ThemeSwitch /></div>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <AnimatePresence mode="wait">
            {step === "phone" && (
              <motion.div key="phone" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
                <h1 className="text-title-l">{t("login.title")}</h1>
                <Segmented
                  className="mt-6"
                  value={role}
                  onChange={setRole}
                  options={[
                    { value: "customer", label: <><Package className="size-4" />{t("login.customer")}</> },
                    { value: "driver", label: <><Truck className="size-4" />{t("login.driver")}</> },
                  ]}
                />
                <form onSubmit={(e) => { e.preventDefault(); sendOtp(); }} className="mt-5">
                  <Input
                    label={t("login.phone")}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="0550 12 34 56"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 13))}
                    prefix={<span className="flex items-center gap-1.5 text-body-m text-fg" dir="ltr"><span aria-hidden>🇩🇿</span>+213</span>}
                    autoFocus
                  />
                  <Button full size="lg" className="mt-4" loading={loading} disabled={phone.replace(/\D/g, "").length < 10}>
                    {t("login.continue")}
                  </Button>
                </form>
                <div className="mt-10">
                  <p className="mb-3 text-label text-fg-2">{t("login.demo")}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {DEMO.map((d) => (
                      <motion.button key={d.phone} whileTap={{ scale: 0.97 }} onClick={() => demo(d.phone)} className="flex items-center gap-2.5 rounded-[12px] border border-line p-3 text-start hover:border-brand hover:bg-brand-soft/40">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-1 text-fg-2">{d.icon}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-label">{d.name}</span>
                          <span className="block truncate text-caption text-fg-3">{d.role}</span>
                        </span>
                      </motion.button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
            {step === "code" && (
              <motion.div key="code" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
                <button onClick={() => setStep("phone")} className="mb-6 inline-flex items-center gap-1.5 text-label text-fg-2 hover:text-fg">
                  <ArrowLeft className="size-4 rtl:rotate-180" /> {t("common.back")}
                </button>
                <h1 className="text-title-l">{t("login.code")}</h1>
                <p className="mt-1 text-body-m text-fg-2" dir="auto">{t("login.sent", { phone: `+213 ${phone}` })}</p>
                <OtpField value={code} onChange={(v) => { setCode(v); if (v.length === 6) verify(v); }} disabled={loading} />
                {devCode && <p className="mt-3 rounded-[10px] bg-info-soft px-3 py-2 text-label text-info">Dev mode: your code is {devCode}</p>}
                <button disabled={resendIn > 0} onClick={() => sendOtp()} className="mt-6 text-label text-accent-ink disabled:text-fg-3">
                  {resendIn > 0 ? t("login.resendIn", { s: resendIn }) : t("login.resend")}
                </button>
              </motion.div>
            )}
            {step === "name" && (
              <motion.div key="name" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
                <h1 className="text-title-l">{t("login.name")}</h1>
                <form onSubmit={(e) => { e.preventDefault(); verify(devCode ?? code, phone, name); }} className="mt-6 space-y-4">
                  <Input label="Full name" value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="name" />
                  <Segmented value={role} onChange={setRole} options={[{ value: "customer", label: t("login.customer") }, { value: "driver", label: t("login.driver") }]} />
                  <Button full size="lg" loading={loading} disabled={name.trim().length < 2}>{t("login.continue")}</Button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <p className="text-caption text-fg-3">By continuing you agree to the Terms and Privacy Policy.</p>
      </div>
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(255,106,19,.45),transparent_55%)]" />
        <div className="relative flex h-full flex-col justify-end p-14 text-white">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <Phone className="size-10 text-[#ff9a5e]" />
            <p className="mt-6 max-w-md text-[34px] font-bold leading-tight tracking-[-0.02em]">One account for booking, tracking and paying. One tap to rebook your favourite driver.</p>
            <p className="mt-4 text-body-l text-white/60">Arabic, French and English · Cash, CIB, Edahabia</p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function OtpField({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="relative mt-6" onClick={() => ref.current?.focus()} dir="ltr">
      <input
        ref={ref}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="6-digit code"
        className="absolute inset-0 opacity-0"
      />
      <div className="grid grid-cols-6 gap-2">
        {Array.from({ length: 6 }).map((_, i) => {
          const active = i === value.length;
          return (
            <motion.div
              key={i}
              animate={value[i] ? { scale: [1, 1.08, 1] } : {}}
              className={cn("flex h-14 items-center justify-center rounded-[12px] border-2 text-title-l tabular transition-colors", active ? "border-brand" : value[i] ? "border-fg/20" : "border-line")}
            >
              {value[i] ?? (active ? <span className="h-6 w-0.5 animate-pulse bg-brand" /> : "")}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
