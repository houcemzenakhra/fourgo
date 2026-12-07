"use client";
import { useState } from "react";
import useSWR from "swr";
import { motion } from "motion/react";
import { Gavel, Camera } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Segmented, TextArea, Toggle, cn } from "@/components/ui";
import { PageHead } from "@/components/admin/kit";
import { useToast } from "@/components/providers";
import { call, relTime } from "@/lib/client";
import { formatDA } from "@/lib/pricing";

type D = { id: string; kind: string; body: string; photos: string[]; status: string; resolution: string | null; amount: number; createdAt: number; userName: string; job: { id: string; code: string; total: number; proof: { pickup: string[]; dropoff: string[] }; pickup: string; dropoff: string; driverName: string | null } | null };
const TONE: Record<string, string> = { open: "bg-danger-soft text-danger", investigating: "bg-warning-soft text-[color:var(--warning)]", resolved: "bg-success-soft text-success", rejected: "bg-surface-2 text-fg-2" };

export default function Disputes() {
  const toast = useToast();
  const { data, mutate } = useSWR<{ disputes: D[] }>("/api/admin/disputes", { refreshInterval: 8000 });
  const [sel, setSel] = useState<string | null>(null);
  const [status, setStatus] = useState<"investigating" | "resolved" | "rejected">("resolved");
  const [refund, setRefund] = useState("");
  const [deduct, setDeduct] = useState(false);
  const [note, setNote] = useState("");
  const d = data?.disputes.find((x) => x.id === sel) ?? data?.disputes[0];
  const age = (t: number) => Math.round((Date.now() - t) / 3600000);
  return (
    <div>
      <PageHead title="Disputes & claims" sub="Decide within 5 business days. SLA timer starts at the report." />
      <div className="grid gap-4 px-5 pb-10 lg:grid-cols-[360px_1fr] lg:px-8">
        <div className="space-y-2">
          {data?.disputes.length === 0 && <EmptyState icon={<Gavel className="size-9" />} title="No disputes" />}
          {data?.disputes.map((x) => (
            <button key={x.id} onClick={() => setSel(x.id)} className="block w-full text-start">
              <Card className={cn("p-4 transition-colors hover:bg-surface-1", d?.id === x.id && "border-brand ring-2 ring-brand/20")}>
                <div className="flex items-center justify-between">
                  <Badge tone={TONE[x.status]}>{x.status}</Badge>
                  <span className={cn("text-caption", age(x.createdAt) > 48 && x.status === "open" ? "text-danger" : "text-fg-3")}>{relTime(x.createdAt)}</span>
                </div>
                <p className="mt-2 text-label capitalize">{x.kind} · {x.job?.code}</p>
                <p className="line-clamp-2 text-caption text-fg-2">{x.body}</p>
              </Card>
            </button>
          ))}
        </div>
        {d && (
          <motion.div key={d.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-title-m capitalize">{d.kind} · {d.job?.code}</p>
                  <p className="text-label text-fg-2">{d.userName} vs {d.job?.driverName ?? "—"} · {d.job?.pickup} → {d.job?.dropoff} · {formatDA(d.job?.total ?? 0)}</p>
                </div>
                <Badge tone={TONE[d.status]}>{d.status}</Badge>
              </div>
              <p className="mt-4 rounded-[12px] bg-surface-1 p-4 text-body-m">&ldquo;{d.body}&rdquo;</p>
              <p className="mb-2 mt-5 flex items-center gap-1.5 text-label text-fg-2"><Camera className="size-4" /> Evidence: pickup vs drop-off</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div><p className="mb-1 text-caption text-fg-3">Customer</p><div className="grid grid-cols-2 gap-1.5">{d.photos.length ? d.photos.map((p, i) => <img key={i} src={p} alt="" className="aspect-square rounded-[8px] object-cover" />) : <p className="text-caption text-fg-3">No photos</p>}</div></div>
                <div><p className="mb-1 text-caption text-fg-3">At pickup</p><div className="grid grid-cols-2 gap-1.5">{d.job?.proof.pickup.length ? d.job.proof.pickup.map((p, i) => <img key={i} src={p} alt="" className="aspect-square rounded-[8px] object-cover" />) : <p className="text-caption text-fg-3">None</p>}</div></div>
                <div><p className="mb-1 text-caption text-fg-3">At drop-off</p><div className="grid grid-cols-2 gap-1.5">{d.job?.proof.dropoff.length ? d.job.proof.dropoff.map((p, i) => <img key={i} src={p} alt="" className="aspect-square rounded-[8px] object-cover" />) : <p className="text-caption text-fg-3">None</p>}</div></div>
              </div>
              {d.resolution && <p className="mt-4 rounded-[12px] bg-success-soft p-3 text-body-m">Resolution: {d.resolution}{d.amount ? ` · ${formatDA(d.amount)} refunded` : ""}</p>}
              {(d.status === "open" || d.status === "investigating") && (
                <div className="mt-5 space-y-3 border-t border-line pt-5">
                  <Segmented value={status} onChange={setStatus} options={[{ value: "investigating", label: "Investigating" }, { value: "resolved", label: "Resolve" }, { value: "rejected", label: "Reject" }]} />
                  {status === "resolved" && (
                    <div className="flex flex-wrap items-end gap-3">
                      <Input className="w-48" label="Refund to wallet (DA)" inputMode="numeric" value={refund} onChange={(e) => setRefund(e.target.value.replace(/\D/g, ""))} />
                      <label className="flex items-center gap-2 pb-3 text-label text-fg-2"><Toggle checked={deduct} onChange={setDeduct} label="Deduct from driver" /> Deduct from driver</label>
                    </div>
                  )}
                  <TextArea label="Note to customer" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Explain the decision in one or two sentences." />
                  <Button onClick={async () => {
                    try {
                      await call("/api/admin/disputes", { body: { id: d.id, status, resolution: note, refund: Number(refund) || 0, deductDriver: deduct } });
                      toast("success", "Decision saved and customer notified");
                      setNote(""); setRefund("");
                      mutate();
                    } catch (e) { toast("error", (e as Error).message); }
                  }}>Save decision</Button>
                </div>
              )}
            </Card>
          </motion.div>
        )}
      </div>
    </div>
  );
}
