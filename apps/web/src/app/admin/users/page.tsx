"use client";
import useSWR from "swr";
import { Avatar, Badge, Skeleton } from "@/components/ui";
import { PageHead, Table } from "@/components/admin/kit";
import { relTime } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import type { User } from "@/lib/types";

export default function Users() {
  const { data } = useSWR<{ users: (User & { jobs: number; spent: number })[] }>("/api/admin/users");
  return (
    <div>
      <PageHead title="Customers" sub={data ? `${data.users.length} customers` : undefined} />
      <div className="px-5 pb-10 lg:px-8">
        <Table head={["Customer", "Phone", "Type", "Moves", "Spent", "Wallet", "Rating", "Joined"]}>
          {!data && <tr><td colSpan={8} className="p-4"><Skeleton className="h-40" /></td></tr>}
          {data?.users.map((u) => (
            <tr key={u.id} className="hover:bg-surface-1">
              <td className="px-4 py-3"><span className="flex items-center gap-2.5"><Avatar name={u.name} size={30} /><span className="text-label">{u.name}</span></span></td>
              <td className="px-4 py-3 text-fg-2" dir="ltr">{u.phone}</td>
              <td className="px-4 py-3">{u.company ? <Badge tone="bg-info-soft text-info">{u.company}</Badge> : "Personal"}</td>
              <td className="px-4 py-3">{u.jobs}</td>
              <td className="px-4 py-3 tabular">{formatDA(u.spent)}</td>
              <td className="px-4 py-3 tabular">{formatDA(u.wallet)}</td>
              <td className="px-4 py-3">{u.rating.toFixed(1)}</td>
              <td className="px-4 py-3 text-fg-2">{relTime(u.createdAt)}</td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
