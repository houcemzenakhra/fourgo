"use client";
import useSWR from "swr";
import { ArrowLeftRight, Check } from "lucide-react";
import { LiveMap } from "@/components/map/LiveMap";
import { Badge, Button, Card, Skeleton, cn } from "@/components/ui";
import { PageHead, Table } from "@/components/admin/kit";
import { useToast } from "@/components/providers";
import { call } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import { CITY_CENTERS } from "@/lib/geo";
import type { Settings } from "@/lib/types";

type C = { key: string; from: string; to: string; open: number; assigned: number; done: number; routes: number; freeM3: number; unsold24h: number; value: number; demand: number; backDemand: number; imbalance: number; discount: number; suggested: number; fill: number };

export default function Corridors() {
  const toast = useToast();
  const { data, mutate } = useSWR<{ corridors: C[] }>("/api/admin/corridors", { refreshInterval: 10000 });
  const { data: st, mutate: mutateS } = useSWR<{ settings: Settings }>("/api/admin/settings");
  async function apply(c: C) {
    if (!st) return;
    try {
      await call("/api/admin/settings", { method: "PUT", body: { ...st.settings, corridors: { ...st.settings.corridors, [c.key]: c.suggested } } });
      toast("success", `${c.key.replace(">", " → ")} discount set to ${Math.round(c.suggested * 100)}%`);
      mutate(); mutateS();
    } catch (e) { toast("error", (e as Error).message); }
  }
  const rows = data?.corridors ?? [];
  return (
    <div>
      <PageHead title="Corridor board" sub="Demand by direction, posted routes and fill rate. Balance empty return legs with direction discounts." />
      <div className="grid gap-4 px-5 pb-10 lg:px-8">
        <Card className="h-80 overflow-hidden">
          <LiveMap
            center={{ lat: 36.2, lng: 3.8 }}
            zoom={6}
            markers={Object.entries(CITY_CENTERS).filter(([c]) => rows.some((r) => r.from === c || r.to === c)).map(([c, p]) => ({ id: c, kind: "city" as const, ...p, label: c, tone: "ink" as const }))}
            routes={rows.filter((r) => CITY_CENTERS[r.from] && CITY_CENTERS[r.to]).map((r) => ({ id: r.key, from: CITY_CENTERS[r.from], to: CITY_CENTERS[r.to], style: r.imbalance > 0.2 ? ("active" as const) : r.imbalance < -0.2 ? ("chain" as const) : ("muted" as const), weight: 2 + Math.min(6, r.demand + r.routes) }))}
          />
        </Card>
        {!data ? <Skeleton className="h-64" /> : (
          <Table head={["Corridor", "Demand", "Return demand", "Imbalance", "Posted routes", "Unsold < 24 h", "Fill", "Discount", ""]}>
            {rows.map((c) => (
              <tr key={c.key}>
                <td className="px-4 py-3 text-label">{c.from} → {c.to}</td>
                <td className="px-4 py-3">{c.demand} <span className="text-caption text-fg-3">({c.open} open)</span></td>
                <td className="px-4 py-3">{c.backDemand}</td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2">
                    <span className="relative h-2 w-24 overflow-hidden rounded-full bg-surface-2">
                      <span className={cn("absolute inset-y-0", c.imbalance >= 0 ? "start-1/2 bg-brand" : "end-1/2 bg-success")} style={{ width: `${Math.abs(c.imbalance) * 50}%` }} />
                    </span>
                    <span className="text-caption tabular">{c.imbalance > 0 ? "+" : ""}{Math.round(c.imbalance * 100)}%</span>
                  </span>
                </td>
                <td className="px-4 py-3">{c.routes} <span className="text-caption text-fg-3">· {c.freeM3} m³</span></td>
                <td className="px-4 py-3">{c.unsold24h ? <Badge tone="bg-warning-soft text-[color:var(--warning)]">{c.unsold24h}</Badge> : "—"}</td>
                <td className="px-4 py-3">{Math.round(c.fill * 100)}%</td>
                <td className="px-4 py-3 tabular">{Math.round(c.discount * 100)}% <span className="text-caption text-fg-3">→ {Math.round(c.suggested * 100)}%</span></td>
                <td className="px-4 py-3">{c.suggested !== c.discount ? <Button size="sm" variant="secondary" icon={<ArrowLeftRight className="size-4" />} onClick={() => apply(c)}>Apply</Button> : <Check className="size-4 text-success" />}</td>
              </tr>
            ))}
          </Table>
        )}
        <p className="text-caption text-fg-3">Orange: more demand outbound (vans come back empty, raise the return discount). Green: more demand on the way back. Value in corridor: {formatDA(rows.reduce((a, r) => a + r.value, 0))}.</p>
      </div>
    </div>
  );
}
