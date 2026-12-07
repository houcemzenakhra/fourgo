"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { CheckCircle2, XCircle, ZoomIn, Star } from "lucide-react";
import { Avatar, Badge, Button, Input, Modal, Segmented, Skeleton, cn } from "@/components/ui";
import { PageHead, Table } from "@/components/admin/kit";
import { useToast } from "@/components/providers";
import { call, fmtDate, relTime } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import type { Driver, DriverDocs } from "@/lib/types";

const DOC_LABEL: Record<keyof DriverDocs, string> = { identity: "National ID", licence: "Driving licence", registration: "Registration", insurance: "Insurance", photos: "Van photos" };
const TONE: Record<string, string> = { approved: "bg-success-soft text-success", pending: "bg-info-soft text-info", rejected: "bg-danger-soft text-danger", suspended: "bg-warning-soft text-[color:var(--warning)]", review: "bg-info-soft text-info", todo: "bg-surface-2 text-fg-2" };

function DriversInner() {
  const params = useSearchParams();
  const [status, setStatus] = useState(params.get("status") ?? "pending");
  const { data, mutate } = useSWR<{ drivers: Driver[] }>(`/api/admin/drivers?status=${status}`, { refreshInterval: 6000 });
  const [sel, setSel] = useState<string | null>(null);
  const driver = data?.drivers.find((d) => d.userId === sel) ?? null;
  return (
    <div>
      <PageHead title="Drivers" sub="Verification queue and driver management" />
      <div className="px-5 pb-4 lg:px-8">
        <Segmented size="sm" value={status} onChange={(s) => { setStatus(s); setSel(null); }} options={[["pending", "To verify"], ["approved", "Approved"], ["suspended", "Suspended"], ["rejected", "Rejected"], ["all", "All"]].map(([v, l]) => ({ value: v, label: l }))} className="max-w-xl" />
      </div>
      <div className="px-5 pb-10 lg:px-8">
        <Table head={["Driver", "Van", "Status", "Documents", "Rating", "Jobs", "Cash owed", "Joined"]}>
          {!data && <tr><td colSpan={8} className="p-4"><Skeleton className="h-40" /></td></tr>}
          {data?.drivers.map((d) => {
            const docs = Object.values(d.docs);
            return (
              <tr key={d.userId} onClick={() => setSel(d.userId)} className="cursor-pointer hover:bg-surface-1">
                <td className="px-4 py-3"><span className="flex items-center gap-2.5"><Avatar name={d.name} size={32} /><span><span className="block text-label">{d.name}</span><span className="block text-caption text-fg-3" dir="ltr">{d.phone}</span></span></span></td>
                <td className="px-4 py-3 text-fg-2">{d.vanModel || "—"} · {d.vanSize}</td>
                <td className="px-4 py-3"><Badge tone={TONE[d.status]}>{d.status}{d.online && d.status === "approved" ? " · online" : ""}</Badge></td>
                <td className="px-4 py-3">{docs.filter((x) => x.status === "approved").length}/{docs.length} approved</td>
                <td className="px-4 py-3">{d.rating.toFixed(2)}</td>
                <td className="px-4 py-3">{d.jobsDone}</td>
                <td className={cn("px-4 py-3 tabular", d.cashOwed > 10000 && "text-danger")}>{formatDA(d.cashOwed)}</td>
                <td className="px-4 py-3 text-fg-2">{relTime(d.createdAt)}</td>
              </tr>
            );
          })}
        </Table>
      </div>
      {driver && <DriverModal driver={driver} onClose={() => setSel(null)} onChange={() => mutate()} />}
    </div>
  );
}

function DriverModal({ driver: d, onClose, onChange }: { driver: Driver; onClose: () => void; onChange: () => void }) {
  const toast = useToast();
  const [zoom, setZoom] = useState<string | null>(null);
  const [reason, setReason] = useState("Photo is blurry, retake in daylight");
  const [busy, setBusy] = useState(false);
  async function act(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try {
      await call("/api/admin/drivers", { body: { driverId: d.userId, ...body } });
      toast("success", ok);
      onChange();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open onClose={onClose} title={d.name} wide>
      <div className="flex flex-wrap items-center gap-3">
        <Avatar name={d.name} size={52} />
        <div className="flex-1">
          <p className="text-body-m">{d.vanColor} {d.vanModel || "No vehicle yet"} · <span dir="ltr">{d.plate || "—"}</span> · {d.capacityM3} m³</p>
          <p className="flex items-center gap-1 text-label text-fg-2"><Star className="size-3.5" />{d.rating.toFixed(2)} · {d.jobsDone} jobs · acceptance {Math.round(d.acceptance * 100)}% · home {d.home.label}</p>
        </div>
        <Badge tone={TONE[d.status]}>{d.status}</Badge>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {(Object.keys(DOC_LABEL) as (keyof DriverDocs)[]).map((k) => {
          const doc = d.docs[k];
          return (
            <div key={k} className="rounded-[14px] border border-line p-3">
              <div className="flex items-center justify-between">
                <p className="text-label">{DOC_LABEL[k]}</p>
                <Badge tone={TONE[doc?.status ?? "todo"]}>{doc?.status ?? "todo"}</Badge>
              </div>
              {doc?.file ? (
                <button onClick={() => setZoom(doc.file!)} className="group relative mt-2 block w-full overflow-hidden rounded-[10px]">
                  <img src={doc.file} alt={DOC_LABEL[k]} className="aspect-[16/10] w-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-ink/0 text-white opacity-0 transition group-hover:bg-ink/40 group-hover:opacity-100"><ZoomIn className="size-6" /></span>
                </button>
              ) : <p className="mt-2 rounded-[10px] bg-surface-1 p-6 text-center text-caption text-fg-3">Not uploaded</p>}
              {doc?.expires && <p className={cn("mt-1.5 text-caption", new Date(doc.expires).getTime() - Date.now() < 30 * 86400000 ? "text-danger" : "text-fg-3")}>Expires {fmtDate(new Date(doc.expires).getTime())}</p>}
              {doc?.reason && <p className="mt-1 text-caption text-danger">{doc.reason}</p>}
              {doc?.file && doc.status !== "approved" && (
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="success" icon={<CheckCircle2 className="size-4" />} loading={busy} onClick={() => act({ action: "approve_doc", doc: k }, `${DOC_LABEL[k]} approved`)}>Approve</Button>
                  <Button size="sm" variant="secondary" icon={<XCircle className="size-4" />} loading={busy} onClick={() => act({ action: "reject_doc", doc: k, reason }, `${DOC_LABEL[k]} rejected`)}>Reject</Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Input className="mt-4" label="Rejection reason (sent to the driver)" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
        {d.status === "pending" && <Button loading={busy} onClick={() => act({ action: "approve" }, "Driver approved")}>Approve driver</Button>}
        {d.status === "pending" && <Button variant="secondary" loading={busy} onClick={() => act({ action: "reject", reason }, "Application rejected")}>Reject application</Button>}
        {d.status === "approved" && <Button variant="danger" loading={busy} onClick={() => act({ action: "suspend" }, "Driver suspended")}>Suspend</Button>}
        {d.status === "suspended" && <Button loading={busy} onClick={() => act({ action: "unsuspend" }, "Driver reinstated")}>Reinstate</Button>}
      </div>
      <Modal open={!!zoom} onClose={() => setZoom(null)} title="Document" wide>{zoom && <img src={zoom} alt="Document" className="w-full rounded-[12px]" />}</Modal>
    </Modal>
  );
}

export default function DriversPage() {
  return <Suspense><DriversInner /></Suspense>;
}
