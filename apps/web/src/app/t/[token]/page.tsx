"use client";
import { use } from "react";
import useSWR from "swr";
import { Star, Truck } from "lucide-react";
import { LiveMap } from "@/components/map/LiveMap";
import { Card, StatusBadge, Wordmark, Skeleton } from "@/components/ui";
import { useI18n } from "@/components/providers";
import type { JobStatus } from "@/lib/types";

type Res = { job: { code: string; status: JobStatus; pickup: { label: string; lat: number; lng: number }; dropoff: { label: string; lat: number; lng: number }; driver: { name: string; vanModel: string; vanColor: string; plate: string; rating: number } | null; position: { lat: number; lng: number; heading: number; etaMin: number | null } | null } };

export default function SharedTrip({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { t } = useI18n();
  const { data, error } = useSWR<Res>(`/api/share/${token}`, { refreshInterval: 2500 });
  const j = data?.job;
  return (
    <div className="fixed inset-0 flex flex-col">
      <header className="z-10 flex h-14 items-center justify-between border-b border-line bg-surface-0 px-4">
        <Wordmark />
        <span className="text-caption text-fg-3">Shared live trip</span>
      </header>
      <div className="relative flex-1">
        {j ? (
          <LiveMap
            markers={[
              { id: "p", kind: "pickup", ...j.pickup },
              { id: "d", kind: "dropoff", ...j.dropoff },
              ...(j.position ? [{ id: "v", kind: "van" as const, lat: j.position.lat, lng: j.position.lng, heading: j.position.heading, pulse: true }] : []),
            ]}
            routes={[{ id: "r", from: j.pickup, to: j.dropoff, style: "active" }]}
            fit={j.position ? [j.position, j.dropoff] : [j.pickup, j.dropoff]}
            padding={[40, 40, 220, 40]}
          />
        ) : (
          <div className="size-full skeleton !rounded-none" />
        )}
        <div className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[600] mx-auto max-w-md">
          <Card className="p-4">
            {error ? (
              <p className="text-body-m">This tracking link is no longer valid.</p>
            ) : !j ? (
              <Skeleton className="h-16" />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <StatusBadge status={j.status} label={t(`status.${j.status}` as never)} />
                  {j.position?.etaMin != null && <span className="text-title-m tabular">{j.position.etaMin} min</span>}
                </div>
                <p className="mt-2 text-body-m font-semibold">{j.pickup.label} → {j.dropoff.label}</p>
                {j.driver && (
                  <p className="mt-1 flex items-center gap-1.5 text-label text-fg-2"><Truck className="size-4" /> {j.driver.name} · {j.driver.vanColor} {j.driver.vanModel} · <span dir="ltr">{j.driver.plate}</span> · <Star className="size-3.5 fill-[var(--warning)] text-[color:var(--warning)]" />{j.driver.rating.toFixed(1)}</p>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
