"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Navigation, Route, Truck, UserRound, FileCheck2 } from "lucide-react";
import { Avatar, Button, Card, Chip, ListRow, Segmented, Toggle } from "@/components/ui";
import { DriverNav } from "../DriverNav";
import { useI18n, useTheme, useToast } from "@/components/providers";
import { call, useMe } from "@/lib/client";
import { VAN_SPECS } from "@/lib/types";
import type { Lang } from "@/lib/i18n/dict";

const CORRIDORS = ["Annaba>Algiers", "Algiers>Annaba", "Algiers>Oran", "Oran>Algiers", "Oran>Annaba", "Algiers>Constantine", "Constantine>Algiers", "Sétif>Algiers", "Algiers>Sétif", "Béjaïa>Algiers"];

export default function DriverAccount() {
  const { lang, setLang } = useI18n();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const router = useRouter();
  const { user, driver, mutate } = useMe();
  const [gps, setGps] = useState(false);
  useEffect(() => setGps(localStorage.getItem("fg_gps") === "1"), []);
  if (!user || !driver) return null;
  const save = (b: Record<string, unknown>) => call("/api/driver/action", { body: { action: "preferences", ...b } }).then(() => { mutate(); toast("success", "Saved"); });
  return (
    <>
      <DriverNav />
      <div className="mx-auto max-w-2xl px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] lg:pt-8">
        <div className="flex items-center gap-4">
          <Avatar name={user.name} size={64} />
          <div>
            <h1 className="text-title-l">{user.name}</h1>
            <p className="text-label text-fg-2">{driver.vanColor} {driver.vanModel} · <span dir="ltr">{driver.plate}</span> · {VAN_SPECS[driver.vanSize].label}</p>
          </div>
        </div>
        <Card className="mt-6 px-4">
          <ListRow icon={<UserRound className="size-5" />} title="Home base" sub={driver.home.label} />
          <ListRow icon={<Truck className="size-5" />} title="Vehicle & documents" sub={`${VAN_SPECS[driver.vanSize].m3} m³ · all documents ${Object.values(driver.docs).every((d) => d.status === "approved") ? "approved" : "need attention"}`} onClick={() => router.push("/driver/onboarding")} />
          <ListRow icon={<FileCheck2 className="size-5" />} title="Training" sub="Handling, photo proof and etiquette" onClick={() => router.push("/driver/onboarding#training")} />
          <div className="flex items-center gap-3 py-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-surface-1 text-fg-2"><Navigation className="size-5" /></span>
            <span className="flex-1"><span className="block text-body-m font-medium">Share real GPS</span><span className="block text-label font-normal text-fg-2">Off in demo: movement is simulated</span></span>
            <Toggle checked={gps} onChange={(v) => { setGps(v); localStorage.setItem("fg_gps", v ? "1" : "0"); }} label="Share real GPS" />
          </div>
          <div className="flex items-center gap-3 py-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-surface-1 text-fg-2"><Route className="size-5" /></span>
            <span className="flex-1"><span className="block text-body-m font-medium">Intercity jobs</span><span className="block text-label font-normal text-fg-2">Receive chain and route offers</span></span>
            <Toggle checked={driver.intercity} onChange={(v) => save({ intercity: v })} label="Intercity jobs" />
          </div>
        </Card>
        <h2 className="mb-2 mt-6 text-label text-fg-2">Preferred corridors (alerts when jobs open)</h2>
        <div className="flex flex-wrap gap-2">
          {CORRIDORS.map((c) => (
            <Chip key={c} active={driver.corridors.includes(c)} onClick={() => save({ corridors: driver.corridors.includes(c) ? driver.corridors.filter((x) => x !== c) : [...driver.corridors, c] })}>{c.replace(">", " → ")}</Chip>
          ))}
        </div>
        <h2 className="mb-2 mt-6 text-label text-fg-2">Language</h2>
        <Segmented value={lang} onChange={(l: Lang) => setLang(l)} options={[{ value: "en", label: "English" }, { value: "fr", label: "Français" }, { value: "ar", label: "العربية" }]} />
        <h2 className="mb-2 mt-5 text-label text-fg-2">Appearance</h2>
        <Segmented value={theme} onChange={setTheme} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]} />
        <Button full variant="secondary" className="mt-8" icon={<LogOut className="size-5" />} onClick={async () => { await call("/api/auth/logout", { method: "POST" }); await mutate(); router.replace("/"); }}>Sign out</Button>
      </div>
    </>
  );
}
