"use client";
import { useState } from "react";
import useSWR from "swr";
import { motion } from "motion/react";
import { Award, Banknote, CreditCard, Star, Zap, TrendingUp, ThumbsUp, Percent, Trophy } from "lucide-react";
import { AnimatedNumber, Badge, Button, Card, Skeleton, cn } from "@/components/ui";
import { BarChart, CHART, Donut, compact } from "@/components/charts";
import { DriverNav } from "../DriverNav";
import { useI18n, useToast } from "@/components/providers";
import { call, fmtDate } from "@/lib/client";
import { formatDA } from "@/lib/pricing";

type E = {
  days: { date: string; earnings: number; jobs: number }[];
  jobs: { id: string; code: string; at: number; from: string; to: string; net: number; tip: number; payment: string; rating: number | null; km: number }[];
  balance: number;
  cashOwed: number;
  payouts: { id: string; amount: number; method: string; created_at: number }[];
  stats: { rating: number; ratingCount: number; acceptance: number; completion: number; jobsDone: number; recentReviews: { rating: number; tags: string[]; at: number }[] };
};

export default function Earnings() {
  const { lang } = useI18n();
  const toast = useToast();
  const { data, mutate } = useSWR<E>("/api/driver/earnings");
  const [busy, setBusy] = useState(false);
  async function act(action: string) {
    setBusy(true);
    try {
      const r = await call<{ settled?: number; paid?: number; fee?: number }>("/api/driver/action", { body: { action } });
      toast("success", r.settled ? `${formatDA(r.settled)} settled from your balance` : `${formatDA(r.paid ?? 0)} sent to your CCP (fee ${formatDA(r.fee ?? 0)})`);
      mutate();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <>
        <DriverNav />
        <div className="mx-auto max-w-4xl space-y-4 px-5 pt-8"><Skeleton className="h-64" /><Skeleton className="h-32" /></div>
      </>
    );
  const week = data.days.slice(-7);
  const weekTotal = week.reduce((a, d) => a + d.earnings, 0);
  const badges = [
    data.stats.rating >= 4.8 && { i: <Trophy className="size-4" />, l: "Top rated" },
    data.stats.jobsDone >= 100 && { i: <Award className="size-4" />, l: `${Math.floor(data.stats.jobsDone / 100) * 100}+ jobs` },
    data.stats.acceptance >= 0.9 && { i: <ThumbsUp className="size-4" />, l: "Reliable" },
  ].filter(Boolean) as { i: React.ReactNode; l: string }[];

  return (
    <>
      <DriverNav />
      <div className="mx-auto max-w-4xl px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] lg:pt-8">
        <h1 className="text-title-l">Earnings</h1>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card className="p-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-label text-fg-2">Last 14 days</p>
                <p className="text-display"><AnimatedNumber value={data.days.reduce((a, d) => a + d.earnings, 0)} format={(n) => formatDA(n)} /></p>
                <p className="text-caption text-fg-2">This week {formatDA(weekTotal)} · {data.days.reduce((a, d) => a + d.jobs, 0)} jobs</p>
              </div>
              <Badge tone="bg-brand-soft text-accent-ink">Today highlighted</Badge>
            </div>
            <div className="mt-4">
              <BarChart data={data.days.map((d) => ({ ...d, date: d.date }))} series={[{ key: "earnings", label: "Earnings", color: CHART.navy }]} highlightLast format={compact} height={200} />
            </div>
            <div className="mt-5 border-t border-line pt-5">
              <p className="mb-3 text-label text-fg-2">How you were paid · 14 days</p>
              <Donut size={130} sub="jobs" data={[{ label: "Cash", value: data.jobs.filter((j) => j.payment === "cash").length, color: CHART.navy }, { label: "Card", value: data.jobs.filter((j) => j.payment === "card").length, color: CHART.orange }, { label: "Wallet", value: data.jobs.filter((j) => j.payment === "wallet").length, color: CHART.teal }]} />
            </div>
          </Card>
          <div className="space-y-4">
            <Card className="border-transparent bg-gradient-to-br from-[#0b7d70] to-[#095f56] p-5 text-white">
              <p className="flex items-center gap-1.5 text-label text-white/80"><CreditCard className="size-4" /> Balance</p>
              <p className="mt-1 text-title-l tabular"><AnimatedNumber value={data.balance} format={(n) => formatDA(n)} /></p>
              <p className="text-caption text-white/70">Next automatic payout: Monday</p>
              <Button size="sm" className="mt-4 !bg-white !text-[#0b7d70]" icon={<Zap className="size-4" />} loading={busy} onClick={() => act("instant_payout")}>Cash out now · 2% fee</Button>
            </Card>
            <Card className={cn("p-5", data.cashOwed > 0 && "border-warning/40")}>
              <p className="flex items-center gap-1.5 text-label text-fg-2"><Banknote className="size-4" /> Cash commission owed</p>
              <p className="mt-1 text-title-l tabular">{formatDA(data.cashOwed)}</p>
              <p className="text-caption text-fg-3">From cash jobs. Netted from card earnings or paid at a partner point.</p>
              <Button size="sm" variant="secondary" className="mt-4" disabled={!data.cashOwed} loading={busy} onClick={() => act("settle_cash")}>Settle from balance</Button>
            </Card>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { i: <Star className="size-4" />, l: "Rating", v: `${data.stats.rating.toFixed(2)}`, s: `${data.stats.ratingCount} ratings` },
            { i: <Percent className="size-4" />, l: "Acceptance", v: `${Math.round(data.stats.acceptance * 100)}%`, s: "last 100 offers" },
            { i: <TrendingUp className="size-4" />, l: "Completion", v: `${Math.round(data.stats.completion * 100)}%`, s: "jobs finished" },
            { i: <Award className="size-4" />, l: "Jobs done", v: String(data.stats.jobsDone), s: "all time" },
          ].map((s) => (
            <Card key={s.l} className="p-4">
              <p className="flex items-center gap-1.5 text-caption text-fg-2">{s.i}{s.l}</p>
              <p className="mt-1 text-title-m tabular">{s.v}</p>
              <p className="text-caption text-fg-3">{s.s}</p>
            </Card>
          ))}
        </div>
        {badges.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{badges.map((b) => <Badge key={b.l} tone="bg-brand-soft text-accent-ink">{b.i}{b.l}</Badge>)}</div>}

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div>
            <h2 className="mb-3 text-title-m">Recent jobs</h2>
            <Card className="divide-y divide-line">
              {data.jobs.length === 0 && <p className="p-5 text-body-m text-fg-3">No completed jobs in the last 14 days.</p>}
              {data.jobs.slice(0, 10).map((j) => (
                <div key={j.id} className="flex items-center gap-3 p-4">
                  <span className="flex size-9 items-center justify-center rounded-full bg-surface-1 text-fg-2">{j.payment === "cash" ? <Banknote className="size-4" /> : <CreditCard className="size-4" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body-m">{j.from} → {j.to}</p>
                    <p className="text-caption text-fg-3">{fmtDate(j.at, lang)} · {j.km} km{j.rating ? ` · ${j.rating}★` : ""}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-body-m font-semibold tabular">{formatDA(j.net)}</p>
                    {j.tip > 0 && <p className="text-caption text-success">+{formatDA(j.tip)} tip</p>}
                  </div>
                </div>
              ))}
            </Card>
          </div>
          <div>
            <h2 className="mb-3 text-title-m">Payouts</h2>
            <Card className="divide-y divide-line">
              {data.payouts.map((p) => (
                <div key={p.id} className="flex items-center justify-between p-4">
                  <div>
                    <p className="text-body-m">{p.method}</p>
                    <p className="text-caption text-fg-3">{fmtDate(p.created_at, lang)}</p>
                  </div>
                  <p className="text-body-m font-semibold tabular">{formatDA(p.amount)}</p>
                </div>
              ))}
            </Card>
            <h2 className="mb-3 mt-6 text-title-m">What customers say</h2>
            <div className="flex flex-wrap gap-2">
              {[...new Set(data.stats.recentReviews.flatMap((r) => r.tags))].map((tag) => <Badge key={tag} tone="bg-success-soft text-success">{tag}</Badge>)}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
