"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import { Building2, Globe, Home, LogOut, MapPin, Moon, Trash2, Wallet, Briefcase, Plus, Star, ShieldCheck, Bell, CreditCard } from "lucide-react";
import { AnimatedNumber, Avatar, Button, Card, Input, ListRow, Modal, Segmented, Skeleton } from "@/components/ui";
import { AddressSearch } from "@/components/customer/AddressPicker";
import { useI18n, useTheme, useToast } from "@/components/providers";
import { call, useMe } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import type { Lang } from "@/lib/i18n/dict";
import type { Stop } from "@/lib/types";

export default function Account() {
  const { t, lang, setLang } = useI18n();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const router = useRouter();
  const { user, loading, mutate } = useMe();
  const [topup, setTopup] = useState(false);
  const [biz, setBiz] = useState(false);
  const [place, setPlace] = useState(false);
  const [del, setDel] = useState(false);

  async function patch(body: Record<string, unknown>, ok?: string) {
    try {
      await call("/api/me", { method: "PATCH", body });
      await mutate();
      if (ok) toast("success", ok);
    } catch (e) {
      toast("error", (e as Error).message);
    }
  }

  if (loading) return <div className="mx-auto max-w-2xl space-y-3 px-5 pt-10"><Skeleton className="h-24" /><Skeleton className="h-48" /></div>;
  if (!user)
    return (
      <div className="mx-auto max-w-md px-5 pt-16 text-center">
        <h1 className="text-title-l">{t("account.title")}</h1>
        <p className="mt-2 text-body-m text-fg-2">Sign in to manage saved places, payments and your wallet.</p>
        <Link href="/login?next=/app/account"><Button className="mt-6">{t("nav.signin")}</Button></Link>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] lg:pt-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <Avatar name={user.name} size={64} />
        <div>
          <h1 className="text-title-l">{user.name}</h1>
          <p className="flex items-center gap-1.5 text-label text-fg-2" dir="ltr"><span>+213 {user.phone.slice(1)}</span> · <Star className="size-3.5 fill-[var(--warning)] text-[color:var(--warning)]" /> {user.rating.toFixed(1)}</p>
        </div>
      </motion.div>

      <Card className="mt-6 overflow-hidden bg-gradient-to-br from-[#16255c] to-[#24398a] p-5 text-white dark:from-[#1b2639] dark:to-[#0f1a2c]">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-label text-white/70"><Wallet className="size-4" /> {t("account.wallet")}</span>
          <Button size="sm" className="!bg-white !text-ink" icon={<Plus className="size-4" />} onClick={() => setTopup(true)}>{t("account.topup")}</Button>
        </div>
        <p className="mt-3 text-display"><AnimatedNumber value={user.wallet} format={(n) => formatDA(n)} /></p>
        <p className="text-caption text-white/50">Refunds and credits land here. Use the wallet at checkout.</p>
      </Card>

      <h2 className="mb-1 mt-7 text-label text-fg-2">{t("where.saved")}</h2>
      <Card className="px-4">
        {user.savedPlaces.map((s) => (
          <ListRow key={s.label} icon={s.label === "Home" ? <Home className="size-5" /> : s.label === "Work" ? <Briefcase className="size-5" /> : <MapPin className="size-5" />} title={s.label} sub={`${s.place.label}${s.place.floor ? ` · floor ${s.place.floor}` : ""}`} right={<button className="text-caption text-danger" onClick={() => patch({ savedPlaces: user.savedPlaces.filter((x) => x.label !== s.label) }, "Removed")}>Remove</button>} />
        ))}
        <ListRow icon={<Plus className="size-5" />} title="Add a place" onClick={() => setPlace(true)} />
      </Card>

      <h2 className="mb-2 mt-7 text-label text-fg-2">{t("account.language")}</h2>
      <Segmented value={lang} onChange={(l: Lang) => { setLang(l); patch({ lang: l }); }} options={[{ value: "en", label: "English" }, { value: "fr", label: "Français" }, { value: "ar", label: "العربية" }]} />
      <h2 className="mb-2 mt-5 text-label text-fg-2">{t("account.theme")}</h2>
      <Segmented value={theme} onChange={setTheme} options={[{ value: "light", label: t("account.light") }, { value: "dark", label: t("account.dark") }, { value: "system", label: t("account.system") }]} />

      <Card className="mt-7 px-4">
        <ListRow icon={<Building2 className="size-5" />} title={t("account.business")} sub={user.company ?? "Invoices, team and monthly statements"} onClick={() => setBiz(true)} />
        <ListRow icon={<CreditCard className="size-5" />} title="Payment methods" sub="Cash · CIB / Edahabia · Wallet" />
        <ListRow icon={<Bell className="size-5" />} title="Notifications" sub="Push and SMS for driver updates" onClick={() => typeof Notification !== "undefined" && Notification.requestPermission().then((p) => toast("info", `Notifications ${p}`))} />
        <ListRow icon={<ShieldCheck className="size-5" />} title="Safety & privacy" sub="Masked calls, trip sharing, data" />
        <ListRow icon={<Globe className="size-5" />} title="Help centre" sub="FAQ and live support" />
      </Card>

      <div className="mt-7 space-y-2">
        <Button full variant="secondary" icon={<LogOut className="size-5" />} onClick={async () => { await call("/api/auth/logout", { method: "POST" }); await mutate(); router.replace("/"); }}>{t("account.signout")}</Button>
        <Button full variant="ghost" className="text-danger" icon={<Trash2 className="size-5" />} onClick={() => setDel(true)}>{t("account.delete")}</Button>
      </div>

      <TopUp open={topup} onClose={() => setTopup(false)} onDone={async (a) => {
        // Top-ups are real card payments: go to the CIB / Edahabia page; the webhook credits the wallet.
        try {
          const r = await call<{ checkoutUrl: string }>("/api/payments", { body: { purpose: "topup", amount: a } });
          window.location.assign(r.checkoutUrl);
        } catch (e) { toast("error", (e as Error).message); }
      }} />
      <BizModal open={biz} onClose={() => setBiz(false)} company={user.company} onSave={(company) => patch({ company }, "Business profile saved").then(() => setBiz(false))} />
      <PlaceModal open={place} onClose={() => setPlace(false)} onSave={(label, stop) => patch({ savedPlaces: [...user.savedPlaces.filter((x) => x.label !== label), { label, place: stop }] }, "Place saved").then(() => setPlace(false))} />
      <Modal open={del} onClose={() => setDel(false)} title={t("account.delete")}>
        <p className="text-body-m text-fg-2">Your account, saved places and history will be deleted within 30 days. Receipts we must keep by law are retained.</p>
        <Button full variant="danger" className="mt-5" onClick={() => { setDel(false); toast("info", "Deletion requested. We'll confirm by SMS."); }}>Delete my account</Button>
      </Modal>
      <p className="mt-8 text-center text-caption text-fg-3"><Moon className="me-1 inline size-3" /> Fourgo v1.0 · Built for Algeria</p>
    </div>
  );
}

function TopUp({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (a: number) => void }) {
  const [amount, setAmount] = useState(2000);
  return (
    <Modal open={open} onClose={onClose} title="Top up wallet">
      <div className="grid grid-cols-3 gap-2">
        {[1000, 2000, 5000].map((a) => (
          <button key={a} onClick={() => setAmount(a)} className={`h-12 rounded-[12px] border text-label ${amount === a ? "border-brand bg-brand-soft" : "border-line"}`}>{formatDA(a)}</button>
        ))}
      </div>
      <p className="mt-4 text-caption text-fg-3">Payment by CIB or Edahabia through SATIM (simulated in this build).</p>
      <Button full className="mt-5" onClick={() => { onDone(amount); onClose(); }}>Pay {formatDA(amount)}</Button>
    </Modal>
  );
}

function BizModal({ open, onClose, company, onSave }: { open: boolean; onClose: () => void; company: string | null; onSave: (c: string | null) => void }) {
  const [v, setV] = useState(company ?? "");
  return (
    <Modal open={open} onClose={onClose} title="Business profile">
      <Input label="Company name" value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Meubles Haddad SARL" />
      <p className="mt-3 text-caption text-fg-3">Business accounts get proof of delivery with PIN, CSV export of all moves and a monthly invoice.</p>
      <Button full className="mt-5" onClick={() => onSave(v.trim() || null)}>Save</Button>
    </Modal>
  );
}

function PlaceModal({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (l: string, s: Stop) => void }) {
  const [label, setLabel] = useState("Home");
  const [stop, setStop] = useState<Stop | null>(null);
  return (
    <Modal open={open} onClose={onClose} title="Add a place">
      <Input label="Name" value={label} onChange={(e) => setLabel(e.target.value)} />
      <div className="mt-4"><AddressSearch icon="pickup" label="Address" value={stop} onPick={setStop} /></div>
      <Button full className="mt-5" disabled={!stop || !label.trim()} onClick={() => stop && onSave(label.trim(), stop)}>Save place</Button>
    </Modal>
  );
}
