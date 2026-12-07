"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { AnimatePresence, motion } from "motion/react";
import { Building2, Home, Briefcase, LocateFixed, MapPin, Navigation, Search, X, ArrowUpDown } from "lucide-react";
import { Chip, Input, Stepper, Toggle, cn } from "@/components/ui";
import { useI18n, useToast } from "@/components/providers";
import { useMe } from "@/lib/client";
import type { Place } from "@/lib/geo";
import { haversineKm, PLACES } from "@/lib/geo";
import type { Stop } from "@/lib/types";

function placeToStop(p: Place | { lat: number; lng: number; name: string; area?: string }, prev?: Stop | null): Stop {
  return { lat: p.lat, lng: p.lng, label: p.name, area: "area" in p ? p.area : undefined, floor: prev?.floor ?? 0, lift: prev?.lift ?? false, notes: prev?.notes };
}

export function nearestPlace(lat: number, lng: number) {
  return PLACES.reduce((a, b) => (haversineKm({ lat, lng }, b) < haversineKm({ lat, lng }, a) ? b : a));
}

export function AddressSearch({ label, value, onPick, onMapMode, autoFocus, icon }: { label: string; value: Stop | null; onPick: (s: Stop) => void; onMapMode?: () => void; autoFocus?: boolean; icon: "pickup" | "dropoff" }) {
  const { t } = useI18n();
  const toast = useToast();
  const { user } = useMe();
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(!!autoFocus);
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const i = setTimeout(() => setDebounced(q), 160);
    return () => clearTimeout(i);
  }, [q]);
  const { data } = useSWR<{ places: Place[] }>(focused ? `/api/places?q=${encodeURIComponent(debounced)}` : null);
  const saved = user?.savedPlaces ?? [];

  function locate() {
    if (!navigator.geolocation) return toast("error", "Location isn't available on this device");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const near = nearestPlace(p.coords.latitude, p.coords.longitude);
        const far = haversineKm({ lat: p.coords.latitude, lng: p.coords.longitude }, near) > 40;
        onPick(placeToStop({ lat: p.coords.latitude, lng: p.coords.longitude, name: far ? "Current location" : `Near ${near.name}`, area: far ? undefined : near.area }, value));
        setFocused(false);
      },
      () => toast("error", "Allow location access, or search for an address"),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  return (
    <div>
      <div className="relative">
        <span className={cn("absolute start-3.5 top-1/2 z-10 -translate-y-1/2", icon === "pickup" ? "text-ink dark:text-white" : "text-accent-ink")}>
          {icon === "pickup" ? <span className="block size-3 rounded-full border-[3px] border-current" /> : <span className="block size-3 rounded-[3px] bg-current" />}
        </span>
        <Input
          aria-label={label}
          placeholder={label}
          value={focused ? q : value?.label ?? ""}
          onFocus={() => {
            setFocused(true);
            setQ("");
          }}
          onChange={(e) => setQ(e.target.value)}
          autoFocus={autoFocus}
          className="[&>div]:ps-9"
          suffix={value && !focused ? <span className="max-w-28 truncate text-caption">{value.area}</span> : <Search className="size-4" />}
        />
      </div>
      <AnimatePresence>
        {focused && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              <Chip icon={<LocateFixed className="size-4" />} onClick={locate}>{t("where.current")}</Chip>
              {onMapMode && <Chip icon={<MapPin className="size-4" />} onClick={() => { setFocused(false); onMapMode(); }}>{t("where.setOnMap")}</Chip>}
              {saved.map((s) => (
                <Chip key={s.label} icon={s.label === "Home" ? <Home className="size-4" /> : s.label === "Work" ? <Briefcase className="size-4" /> : <MapPin className="size-4" />} onClick={() => { onPick(s.place); setFocused(false); }}>
                  {s.label}
                </Chip>
              ))}
            </div>
            <ul className="mt-1 max-h-72 overflow-y-auto" role="listbox">
              {(data?.places ?? []).map((p, i) => (
                <motion.li key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.025 }}>
                  <button
                    role="option"
                    aria-selected={false}
                    onClick={() => {
                      onPick(placeToStop(p, value));
                      setFocused(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2.5 text-start hover:bg-surface-1"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-1 text-fg-2">
                      {p.kind === "city" ? <Building2 className="size-4" /> : p.kind === "landmark" ? <Navigation className="size-4" /> : <MapPin className="size-4" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-body-m">{p.name}</span>
                      <span className="block truncate text-caption text-fg-3">{p.area}</span>
                    </span>
                  </button>
                </motion.li>
              ))}
            </ul>
            <button onClick={() => setFocused(false)} className="mt-1 flex items-center gap-1 text-label text-fg-3 hover:text-fg">
              <X className="size-4" /> {t("common.close")}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function StopDetails({ stop, onChange }: { stop: Stop; onChange: (s: Stop) => void }) {
  const { t } = useI18n();
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[12px] bg-surface-1 px-3 py-2.5">
      <div className="flex items-center gap-2 text-label text-fg-2">
        {t("where.floor")}
        <Stepper value={stop.floor} onChange={(floor) => onChange({ ...stop, floor })} max={20} label={t("where.floor")} />
      </div>
      <label className="flex items-center gap-2 text-label text-fg-2">
        <Toggle checked={stop.lift} onChange={(lift) => onChange({ ...stop, lift })} label={t("where.lift")} />
        {stop.lift ? t("where.lift") : t("where.noLift")}
      </label>
      <input
        value={stop.notes ?? ""}
        onChange={(e) => onChange({ ...stop, notes: e.target.value.slice(0, 200) })}
        placeholder={t("where.notesPh")}
        aria-label={t("where.notes")}
        className="h-9 min-w-40 flex-1 rounded-[8px] border border-line bg-surface-0 px-3 text-label font-normal outline-none focus:border-brand"
      />
    </motion.div>
  );
}

export function SwapButton({ onClick }: { onClick: () => void }) {
  return (
    <motion.button whileTap={{ rotate: 180 }} onClick={onClick} aria-label="Swap pickup and drop-off" className="flex size-9 items-center justify-center rounded-full border border-line bg-surface-0 text-fg-2 shadow-card hover:text-fg">
      <ArrowUpDown className="size-4" />
    </motion.button>
  );
}

export function useRoutePoints(a: Stop | null, b: Stop | null, stops: Stop[]) {
  return useMemo(() => [a, ...stops, b].filter(Boolean) as Stop[], [a, b, stops]);
}

export { placeToStop };
