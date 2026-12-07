"use client";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { motion } from "motion/react";
import { Package, ChevronRight, Star, Download } from "lucide-react";
import { Button, Card, EmptyState, Segmented, Skeleton, StatusBadge, VanArt } from "@/components/ui";
import { useI18n } from "@/components/providers";
import { fmtDate, fmtTime, useMe } from "@/lib/client";
import { formatDA } from "@/lib/pricing";
import type { Job } from "@/lib/types";

export default function Moves() {
  const { t, lang } = useI18n();
  const { user, loading } = useMe();
  const { data } = useSWR<{ jobs: (Job & { driver: { name: string } | null })[] }>(user ? "/api/jobs" : null, { refreshInterval: 8000 });
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const done = ["completed", "cancelled"];
  const list = (data?.jobs ?? []).filter((j) => (tab === "past" ? done.includes(j.status) : !done.includes(j.status)));

  function exportCsv() {
    const rows = [["Code", "Date", "From", "To", "Status", "Total DA", "Payment"], ...(data?.jobs ?? []).map((j) => [j.code, new Date(j.createdAt).toISOString().slice(0, 10), j.pickup.label, j.dropoff.label, j.status, String(j.total), j.payment])];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "fourgo-moves.csv";
    a.click();
  }

  if (!loading && !user)
    return (
      <div className="mx-auto max-w-2xl px-5 pt-10">
        <EmptyState icon={<Package className="size-9" />} title={t("moves.empty")} body="Sign in to see your moves." action={<Link href="/login?next=/app/moves"><Button>{t("nav.signin")}</Button></Link>} />
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl px-5 pt-[max(1.5rem,env(safe-area-inset-top))] lg:pt-8">
      <div className="flex items-center justify-between">
        <h1 className="text-title-l">{t("nav.moves")}</h1>
        {user?.company && <Button size="sm" variant="secondary" icon={<Download className="size-4" />} onClick={exportCsv}>CSV</Button>}
      </div>
      <Segmented className="mt-4" value={tab} onChange={setTab} options={[{ value: "upcoming", label: t("moves.upcoming") }, { value: "past", label: t("moves.past") }]} />
      <div className="mt-4 space-y-3">
        {!data && [0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        {data && list.length === 0 && <EmptyState icon={<Package className="size-9" />} title={t("moves.empty")} body={t("moves.emptySub")} action={<Link href="/app/book"><Button>{t("nav.book")}</Button></Link>} />}
        {list.map((j, i) => (
          <motion.div key={j.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
            <Link href={`/app/track/${j.id}`}>
              <Card className="flex items-center gap-4 p-4 transition-colors hover:bg-surface-1">
                <div className="hidden w-16 shrink-0 text-fg sm:block"><VanArt size={j.vanSize} active={!done.includes(j.status)} className="h-9 w-16" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={j.status} label={t(`status.${j.status}` as never)} />
                    <span className="text-caption text-fg-3">{fmtDate(j.scheduledAt ?? j.createdAt, lang)} · {fmtTime(j.scheduledAt ?? j.createdAt, lang)}</span>
                  </div>
                  <p className="mt-1.5 truncate text-body-m font-semibold">{j.pickup.label} → {j.dropoff.label}</p>
                  <p className="flex items-center gap-1 text-caption text-fg-2">
                    {j.driver?.name ?? "—"} {j.rating ? <><span>·</span><Star className="size-3 fill-[var(--warning)] text-[color:var(--warning)]" />{j.rating}</> : null}
                  </p>
                </div>
                <div className="text-end">
                  <p className="text-body-m font-semibold tabular">{formatDA(j.total)}</p>
                  <ChevronRight className="ms-auto mt-1 size-4 text-fg-3 rtl:rotate-180" />
                </div>
              </Card>
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
