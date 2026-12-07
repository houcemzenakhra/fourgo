"use client";
import useSWR from "swr";
import { Skeleton } from "@/components/ui";
import { PageHead, Table } from "@/components/admin/kit";
import { fmtDate, fmtTime } from "@/lib/client";

export default function Audit() {
  const { data } = useSWR<{ audit: { id: string; actor: string; action: string; target: string; detail: unknown; createdAt: number }[] }>("/api/admin/audit", { refreshInterval: 10000 });
  return (
    <div>
      <PageHead title="Audit log" sub="Every admin action with who, when and the before / after values" />
      <div className="px-5 pb-10 lg:px-8">
        <Table head={["When", "Who", "Action", "Target", "Detail"]}>
          {!data && <tr><td colSpan={5} className="p-4"><Skeleton className="h-40" /></td></tr>}
          {data?.audit.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-fg-3">No actions yet. Approve a driver or change pricing to see entries here.</td></tr>}
          {data?.audit.map((a) => (
            <tr key={a.id}>
              <td className="whitespace-nowrap px-4 py-3 text-fg-2">{fmtDate(a.createdAt)} {fmtTime(a.createdAt)}</td>
              <td className="px-4 py-3">{a.actor}</td>
              <td className="px-4 py-3 text-label">{a.action}</td>
              <td className="px-4 py-3 font-mono text-caption">{a.target}</td>
              <td className="max-w-md truncate px-4 py-3 font-mono text-caption text-fg-2" title={JSON.stringify(a.detail)}>{JSON.stringify(a.detail).slice(0, 140)}</td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
