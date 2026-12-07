"use client";
import { useState } from "react";
import useSWR from "swr";
import { motion } from "motion/react";
import { CalendarClock, Leaf, MapPin, Package, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState, Segmented, Skeleton } from "@/components/ui";
import { DriverNav } from "../DriverNav";
import { useI18n, useToast } from "@/components/providers";
import { call, fmtDate, fmtTime } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import { VAN_SPECS, type Job } from "@/lib/types";

type J = Job & { pickupKm: number };

export default function Board() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const { data, mutate } = useSWR<{ scheduled: J[]; flexible: J[] }>("/api/driver/board", { refreshInterval: 10000 });
  const [tab, setTab] = useState<"scheduled" | "flexible">("scheduled");
  const [busy, setBusy] = useState<string | null>(null);
  const list = data?.[tab] ?? [];
  async function claim(id: string) {
    setBusy(id);
    try {
      await call("/api/driver/action", { body: { action: "claim", jobId: id } });
      toast("success", "Added to your upcoming jobs");
      mutate();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <DriverNav />
      <div className="mx-auto max-w-3xl px-5 pt-[max(1.5rem,env(safe-area-inset-top))] lg:pt-8">
        <h1 className="text-title-l">Job board</h1>
        <p className="mt-1 text-body-m text-fg-2">Claim scheduled moves and flexible jobs that fit your van and your route.</p>
        <Segmented className="mt-4" value={tab} onChange={setTab} options={[{ value: "scheduled", label: <><CalendarClock className="size-4" />Scheduled ({data?.scheduled.length ?? 0})</> }, { value: "flexible", label: <><Leaf className="size-4" />Flexible ({data?.flexible.length ?? 0})</> }]} />
        <div className="mt-4 space-y-3">
          {!data && [0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}
          {data && list.length === 0 && <EmptyState icon={<Package className="size-9" />} title="Nothing to claim right now" body="New jobs appear here as customers book ahead." />}
          {list.map((j, i) => (
            <motion.div key={j.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
              <Card className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {j.intercity && <Badge tone="bg-info-soft text-info">Intercity</Badge>}
                      {j.volumeM3 > 0 && j.price.discountLabel?.includes("Shared") && <Badge tone="bg-success-soft text-success">Shared · {j.volumeM3} m³</Badge>}
                      <Badge>{VAN_SPECS[j.vanSize].label}</Badge>
                    </div>
                    <p className="mt-2 text-body-l font-semibold">{j.pickup.label} → {j.dropoff.label}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-label text-fg-2">
                      <span className="flex items-center gap-1"><MapPin className="size-3.5" />{j.pickupKm} km away</span>
                      <span>{j.price.distanceKm} km trip</span>
                      <span className="flex items-center gap-1"><Users className="size-3.5" />{j.helpers}</span>
                    </p>
                    <p className="mt-1 text-caption text-fg-3">
                      {j.scheduledAt ? `${fmtDate(j.scheduledAt, lang)} · ${fmtTime(j.scheduledAt, lang)}` : j.windowStart && j.windowEnd ? `Window ${fmtDate(j.windowStart, lang)} – ${fmtDate(j.windowEnd, lang)}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-end">
                    <p className="text-caption text-fg-2">{t("driver.net")}</p>
                    <p className="text-title-m text-success tabular">{formatDA(j.price.driverNet)}</p>
                  </div>
                </div>
                <Button full variant="dark" className="mt-3" loading={busy === j.id} onClick={() => claim(j.id)}>Claim job</Button>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </>
  );
}
