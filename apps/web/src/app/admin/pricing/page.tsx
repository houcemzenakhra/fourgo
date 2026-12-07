"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { Plus, Save, Trash2, Calculator } from "lucide-react";
import { Button, Card, Segmented, Skeleton, VanArt } from "@/components/ui";
import { PageHead } from "@/components/admin/kit";
import { useToast } from "@/components/providers";
import { call } from "@/lib/client";
import { formatDA, quote } from "@/lib/pricing";
import { PLACES } from "@/lib/geo";
import { VAN_SPECS, type Mode, type RateCard, type Settings, type VanSize } from "@/lib/types";

const FIELDS: { k: keyof RateCard; l: string }[] = [
  { k: "base", l: "Base" }, { k: "perKm", l: "Per km" }, { k: "perFloor", l: "Per floor" }, { k: "perHelper", l: "Per helper" }, { k: "waitPerMin", l: "Wait / min" }, { k: "minimum", l: "Minimum" },
];

function Num({ value, onChange, step = 1, suffix }: { value: number; onChange: (v: number) => void; step?: number; suffix?: string }) {
  return (
    <span className="flex h-10 items-center rounded-[8px] border border-line bg-surface-0 px-2 focus-within:border-brand">
      <input type="number" step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full min-w-0 bg-transparent text-body-m tabular outline-none" />
      {suffix && <span className="text-caption text-fg-3">{suffix}</span>}
    </span>
  );
}

export default function Pricing() {
  const toast = useToast();
  const { data, mutate } = useSWR<{ settings: Settings }>("/api/admin/settings");
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [from, setFrom] = useState("hydra");
  const [to, setTo] = useState("cheraga");
  const [mode, setMode] = useState<Mode>("now");
  const [newCorr, setNewCorr] = useState("Blida>Oran");
  useEffect(() => { if (data && !s) setS(data.settings); }, [data, s]);
  const preview = useMemo(() => {
    if (!s) return null;
    const a = PLACES.find((p) => p.id === from)!;
    const b = PLACES.find((p) => p.id === to)!;
    return (["S", "M", "L"] as VanSize[]).map((v) => ({ v, q: quote({ pickup: { ...a, floor: 2, lift: false }, dropoff: { ...b, floor: 1, lift: true }, vanSize: v, helpers: 1, mode, windowDays: 4 }, s) }));
  }, [s, from, to, mode]);
  if (!s) return <div><PageHead title="Pricing" /><div className="px-8"><Skeleton className="h-96" /></div></div>;
  const setCard = (v: VanSize, k: keyof RateCard, n: number) => setS({ ...s, rateCards: { ...s.rateCards, [v]: { ...s.rateCards[v], [k]: n } } });
  const dirty = JSON.stringify(s) !== JSON.stringify(data?.settings);
  const sel = "h-10 w-full rounded-[8px] border border-line bg-surface-0 px-2 text-body-m";
  return (
    <div>
      <PageHead title="Pricing" sub="Rate cards per van size, commission, flexible and corridor discounts. Changes apply to new quotes immediately." right={<Button icon={<Save className="size-4" />} disabled={!dirty} loading={saving} onClick={async () => {
        setSaving(true);
        try { const r = await call<{ settings: Settings }>("/api/admin/settings", { method: "PUT", body: s }); mutate(r, false); setS(r.settings); toast("success", "Pricing saved and logged in audit"); }
        catch (e) { toast("error", (e as Error).message); } finally { setSaving(false); }
      }}>Save changes</Button>} />
      <div className="grid gap-4 px-5 pb-10 xl:grid-cols-[1.4fr_1fr] lg:px-8">
        <div className="space-y-4">
          <Card className="overflow-x-auto p-5">
            <p className="mb-3 text-title-m">Rate cards (DA)</p>
            <table className="w-full min-w-[620px]">
              <thead><tr className="text-label text-fg-2"><th className="pb-2 text-start">Van</th>{FIELDS.map((f) => <th key={f.k} className="px-1 pb-2 text-start">{f.l}</th>)}</tr></thead>
              <tbody>
                {(["S", "M", "L"] as VanSize[]).map((v) => (
                  <tr key={v}>
                    <td className="py-1.5 pe-3"><span className="flex items-center gap-2 text-label"><VanArt size={v} active className="h-6 w-12" />{VAN_SPECS[v].label}</span></td>
                    {FIELDS.map((f) => <td key={f.k} className="px-1 py-1.5"><Num value={s.rateCards[v][f.k]} onChange={(n) => setCard(v, f.k, n)} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="grid gap-4 p-5 sm:grid-cols-3">
            <label className="text-label text-fg-2">Commission<Num value={Math.round(s.commission * 100)} onChange={(n) => setS({ ...s, commission: n / 100 })} suffix="%" /></label>
            <label className="text-label text-fg-2">Booking fee<Num value={s.bookingFee} onChange={(n) => setS({ ...s, bookingFee: n })} suffix="DA" /></label>
            <label className="text-label text-fg-2">Surge (max 1.5)<Num value={s.surge} step={0.05} onChange={(n) => setS({ ...s, surge: Math.min(1.5, Math.max(1, n)) })} suffix="×" /></label>
            <label className="text-label text-fg-2">Free waiting<Num value={s.freeWaitMin} onChange={(n) => setS({ ...s, freeWaitMin: n })} suffix="min" /></label>
            <label className="text-label text-fg-2">Per-km beyond 50 km<Num value={Math.round(s.intercityKmFactor * 100)} onChange={(n) => setS({ ...s, intercityKmFactor: n / 100 })} suffix="%" /></label>
            <label className="text-label text-fg-2">Cash owed limit<Num value={s.cashLimit} onChange={(n) => setS({ ...s, cashLimit: n })} suffix="DA" /></label>
            <label className="text-label text-fg-2">Flexible 1–2 days<Num value={Math.round(s.flexDiscounts.twoDays * 100)} onChange={(n) => setS({ ...s, flexDiscounts: { ...s.flexDiscounts, twoDays: n / 100 } })} suffix="%" /></label>
            <label className="text-label text-fg-2">Flexible 3–5 days<Num value={Math.round(s.flexDiscounts.fiveDays * 100)} onChange={(n) => setS({ ...s, flexDiscounts: { ...s.flexDiscounts, fiveDays: n / 100 } })} suffix="%" /></label>
            <label className="text-label text-fg-2">Chain bonus (3+ legs)<Num value={s.chainBonus} onChange={(n) => setS({ ...s, chainBonus: n })} suffix="DA" /></label>
          </Card>
          <Card className="p-5">
            <p className="mb-1 text-title-m">Corridor direction discounts</p>
            <p className="mb-4 text-caption text-fg-2">Extra discount on flexible intercity legs where vans mostly drive back empty (max 20%).</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(s.corridors).map(([k, v]) => (
                <div key={k} className="flex items-center gap-2 rounded-[10px] bg-surface-1 p-2 ps-3">
                  <span className="flex-1 text-label">{k.replace(">", " → ")}</span>
                  <span className="w-24"><Num value={Math.round(v * 100)} onChange={(n) => setS({ ...s, corridors: { ...s.corridors, [k]: Math.min(20, Math.max(0, n)) / 100 } })} suffix="%" /></span>
                  <button aria-label={`Remove ${k}`} className="p-1 text-fg-3 hover:text-danger" onClick={() => { const c = { ...s.corridors }; delete c[k]; setS({ ...s, corridors: c }); }}><Trash2 className="size-4" /></button>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input value={newCorr} onChange={(e) => setNewCorr(e.target.value)} className="h-10 w-56 rounded-[8px] border border-line bg-surface-0 px-3 text-body-m" aria-label="New corridor (From>To)" />
              <Button size="sm" variant="secondary" className="!h-10" icon={<Plus className="size-4" />} onClick={() => newCorr.includes(">") && setS({ ...s, corridors: { ...s.corridors, [newCorr.trim()]: 0.1 } })}>Add corridor</Button>
            </div>
          </Card>
        </div>
        <Card className="h-fit p-5 xl:sticky xl:top-6">
          <p className="mb-4 flex items-center gap-2 text-title-m"><Calculator className="size-5 text-accent-ink" /> Live quote preview</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-label text-fg-2">From<select className={sel} value={from} onChange={(e) => setFrom(e.target.value)}>{PLACES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="text-label text-fg-2">To<select className={sel} value={to} onChange={(e) => setTo(e.target.value)}>{PLACES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          </div>
          <Segmented className="mt-3" size="sm" value={mode} onChange={setMode} options={[{ value: "now", label: "Now" }, { value: "flexible", label: "Flexible 3–5 d" }]} />
          <p className="mt-3 text-caption text-fg-3">2nd floor no lift → 1st floor with lift, 1 helper</p>
          <div className="mt-4 space-y-2">
            {preview?.map(({ v, q }) => (
              <div key={v} className="flex items-center gap-3 rounded-[12px] border border-line p-3">
                <VanArt size={v} active className="h-8 w-16" />
                <div className="flex-1">
                  <p className="text-label">{VAN_SPECS[v].label} · {q.distanceKm} km</p>
                  <p className="text-caption text-fg-3">Driver {formatDA(q.driverNet)} · Fourgo {formatDA(q.total - q.driverNet)}{q.discountLabel ? ` · ${q.discountLabel}` : ""}</p>
                </div>
                <p className="text-body-l font-bold tabular">{formatDA(q.total)}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
