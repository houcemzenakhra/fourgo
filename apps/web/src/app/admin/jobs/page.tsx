"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { Search, Camera, MessageCircle, Clock } from "lucide-react";
import { LiveMap } from "@/components/map/LiveMap";
import { Button, Card, Input, Modal, Segmented, Skeleton, StatusBadge, cn } from "@/components/ui";
import { PageHead, Table } from "@/components/admin/kit";
import { useI18n, useToast } from "@/components/providers";
import { call, fmtDate, fmtTime } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import { VAN_SPECS, type Job, type User, type Driver } from "@/lib/types";

type JV = Job & { customerName: string; driver: { id: string; name: string } | null; position: { lat: number; lng: number; heading: number } | null };

function JobsInner() {
  const { t, lang } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState("all");
  const [mode, setMode] = useState("all");
  const [q, setQ] = useState("");
  const { data } = useSWR<{ jobs: JV[]; total: number }>(`/api/admin/jobs?status=${status}&mode=${mode}&q=${encodeURIComponent(q)}`, { refreshInterval: 5000 });
  const sel = params.get("id");
  return (
    <div>
      <PageHead title="Jobs" sub={data ? `${data.total} jobs` : undefined} />
      <div className="flex flex-wrap items-center gap-3 px-5 pb-4 lg:px-8">
        <Segmented size="sm" value={status} onChange={setStatus} options={[["all", "All"], ["live", "Live"], ["open", "Flexible"], ["scheduled", "Scheduled"], ["completed", "Completed"], ["cancelled", "Cancelled"]].map(([v, l]) => ({ value: v, label: l }))} className="max-w-full overflow-x-auto" />
        <Segmented size="sm" value={mode} onChange={setMode} options={[["all", "Any mode"], ["now", "Now"], ["scheduled", "Scheduled"], ["flexible", "Flexible"]].map(([v, l]) => ({ value: v, label: l }))} />
        <Input className="w-64" placeholder="Search code or address" value={q} onChange={(e) => setQ(e.target.value)} prefix={<Search className="size-4" />} />
      </div>
      <div className="px-5 pb-10 lg:px-8">
        <Table head={["Code", "When", "Route", "Customer", "Driver", "Van", "Total", "Status"]}>
          {!data && <tr><td colSpan={8} className="p-4"><Skeleton className="h-40" /></td></tr>}
          {data?.jobs.map((j) => (
            <tr key={j.id} onClick={() => router.push(`/admin/jobs?id=${j.id}`)} className="cursor-pointer hover:bg-surface-1">
              <td className="px-4 py-3 text-label">{j.code}</td>
              <td className="whitespace-nowrap px-4 py-3 text-fg-2">{fmtDate(j.createdAt, lang)} {fmtTime(j.createdAt, lang)}</td>
              <td className="max-w-64 truncate px-4 py-3">{j.pickup.label} → {j.dropoff.label}</td>
              <td className="px-4 py-3">{j.customerName}</td>
              <td className="px-4 py-3 text-fg-2">{j.driver?.name ?? "—"}</td>
              <td className="px-4 py-3">{j.vanSize}{j.intercity ? " · IC" : ""}</td>
              <td className="px-4 py-3 tabular">{formatDA(j.total)}</td>
              <td className="px-4 py-3"><StatusBadge status={j.status} label={t(`status.${j.status}` as never)} /></td>
            </tr>
          ))}
        </Table>
      </div>
      {sel && <JobDrawer id={sel} onClose={() => router.push("/admin/jobs")} />}
    </div>
  );
}

function JobDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const { data, mutate } = useSWR<{ job: JV; customer: User; messages: { id: string; senderId: string; body: string; createdAt: number }[] }>(`/api/admin/jobs/${id}`, { refreshInterval: 3000 });
  const { data: drivers } = useSWR<{ drivers: Driver[] }>("/api/admin/drivers?status=approved");
  const [driverId, setDriverId] = useState("");
  const [refund, setRefund] = useState("");
  const [busy, setBusy] = useState(false);
  const j = data?.job;
  async function act(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try {
      await call(`/api/admin/jobs/${id}`, { body });
      toast("success", ok);
      mutate();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open onClose={onClose} title={j ? `${j.code} · ${t(`status.${j.status}` as never)}` : "Job"} wide>
      {!j ? <Skeleton className="h-80" /> : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div className="h-56 overflow-hidden rounded-[14px] border border-line">
              <LiveMap fit={[j.pickup, j.dropoff]} markers={[{ id: "p", kind: "pickup", ...j.pickup }, { id: "d", kind: "dropoff", ...j.dropoff }, ...(j.position ? [{ id: "v", kind: "van" as const, ...j.position }] : [])]} routes={[{ id: "r", from: j.pickup, to: j.dropoff }]} padding={[30, 30, 30, 30]} />
            </div>
            <Card className="p-4 text-body-m">
              <p><b>{data.customer?.name}</b> · <span dir="ltr">{data.customer?.phone}</span></p>
              <p className="mt-1 text-fg-2">{j.pickup.label} (floor {j.pickup.floor}{j.pickup.lift ? ", lift" : ""}) → {j.dropoff.label} (floor {j.dropoff.floor}{j.dropoff.lift ? ", lift" : ""})</p>
              <p className="mt-1 text-fg-2">{VAN_SPECS[j.vanSize].label} · {j.helpers} helpers · {j.price.distanceKm} km · {j.mode} · {j.payment}</p>
              <p className="mt-2 font-semibold">{formatDA(j.total)} <span className="font-normal text-fg-3">· driver {formatDA(j.price.driverNet)} · Fourgo {formatDA(j.total - j.price.driverNet)}</span></p>
              {j.extras.length > 0 && <p className="mt-1 text-caption text-fg-2">Extras: {j.extras.map((x) => `${x.label} ${formatDA(x.amount)} (${x.status})`).join(", ")}</p>}
            </Card>
            {(j.proof.pickup.length > 0 || j.proof.dropoff.length > 0) && (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-label text-fg-2"><Camera className="size-4" /> Photo proof</p>
                <div className="grid grid-cols-4 gap-2">{[...j.proof.pickup, ...j.proof.dropoff].map((p, i) => <img key={i} src={p} alt="" className="aspect-square rounded-[8px] object-cover" />)}</div>
              </div>
            )}
          </div>
          <div className="space-y-4">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-label text-fg-2"><Clock className="size-4" /> Timeline</p>
              <ol className="space-y-2 border-s-2 border-line ps-4">
                {j.statusLog.map((s, i) => (
                  <li key={i} className="relative text-body-m">
                    <span className={cn("absolute -start-[23px] top-1.5 size-3 rounded-full border-2 border-surface-0", i === j.statusLog.length - 1 ? "bg-brand" : "bg-fg-3")} />
                    <b>{t(`status.${s.status}` as never)}</b> <span className="text-caption text-fg-3">{fmtDate(s.at, lang)} {fmtTime(s.at, lang)}</span>
                    {s.note && <span className="block text-caption text-fg-2">{s.note}</span>}
                  </li>
                ))}
              </ol>
            </div>
            {data.messages.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-label text-fg-2"><MessageCircle className="size-4" /> Chat ({data.messages.length})</p>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-[12px] bg-surface-1 p-3 text-caption">
                  {data.messages.map((m) => <p key={m.id}><b>{m.senderId === j.customerId ? "Customer" : "Driver"}:</b> {m.body}</p>)}
                </div>
              </div>
            )}
            <Card className="space-y-3 p-4">
              <p className="text-label">Ops actions</p>
              <div className="flex gap-2">
                <select value={driverId} onChange={(e) => setDriverId(e.target.value)} className="h-10 flex-1 rounded-[10px] border border-line bg-surface-0 px-2 text-label" aria-label="Driver">
                  <option value="">Re-dispatch to nearest</option>
                  {drivers?.drivers.filter((d) => d.online).map((d) => <option key={d.userId} value={d.userId}>{d.name} · {d.vanSize}</option>)}
                </select>
                <Button size="sm" variant="secondary" className="!h-10" loading={busy} disabled={["completed", "cancelled"].includes(j.status)} onClick={() => act({ action: "reassign", driverId: driverId || undefined }, "Job re-dispatched")}>Reassign</Button>
              </div>
              <div className="flex gap-2">
                <Input className="flex-1" placeholder="Refund amount (DA)" inputMode="numeric" value={refund} onChange={(e) => setRefund(e.target.value.replace(/\D/g, ""))} />
                <Button size="sm" variant="secondary" className="!h-12" loading={busy} disabled={!refund} onClick={() => act({ action: "refund", amount: Number(refund) }, "Refund added to wallet")}>Refund</Button>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" loading={busy} disabled={!j.driverId || ["completed", "cancelled"].includes(j.status)} onClick={() => act({ action: "complete" }, "Marked completed")}>Force complete</Button>
                <Button size="sm" variant="danger" loading={busy} disabled={["completed", "cancelled"].includes(j.status)} onClick={() => act({ action: "cancel", reason: "Ops decision" }, "Job cancelled")}>Cancel job</Button>
              </div>
            </Card>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function JobsPage() {
  return <Suspense><JobsInner /></Suspense>;
}
