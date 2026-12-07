"use client";
import useSWR from "swr";
import { Banknote, Coins, Package, Star } from "lucide-react";
import { Card, Skeleton } from "@/components/ui";
import { PageHead } from "@/components/admin/kit";
import { AreaChart, BarChart, CHART, Donut, Funnel, KpiSpark, compact } from "@/components/charts";
import { formatDA } from "@/lib/pricing";

type S = { date: string; bookings: number; completed: number; cancelled: number; gmv: number; commission: number; rating: number | null; matchSec: number | null };
type A = { series: S[]; bySize: Record<string, number>; byMode: Record<string, number>; byPayment: Record<string, number>; funnel: { booked: number; matched: number; completed: number; rated: number } };

const half = (s: S[], k: keyof S) => {
  const a = s.slice(-7).reduce((x, d) => x + (Number(d[k]) || 0), 0);
  const b = s.slice(-14, -7).reduce((x, d) => x + (Number(d[k]) || 0), 0);
  return b ? a / b - 1 : null;
};

export default function Analytics() {
  const { data } = useSWR<A>("/api/admin/analytics");
  if (!data)
    return (
      <div>
        <PageHead title="Analytics" />
        <div className="grid gap-4 px-5 md:grid-cols-4 lg:px-8">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
      </div>
    );
  const s = data.series;
  const sum = (k: keyof S) => s.slice(-7).reduce((a, d) => a + (Number(d[k]) || 0), 0);
  const rated = s.filter((d) => d.rating);
  const avgRating = rated.length ? rated.reduce((a, d) => a + (d.rating ?? 0), 0) / rated.length : 0;
  return (
    <div>
      <PageHead title="Analytics" sub="Last 21 days · week-over-week change on the cards" />
      <div className="grid grid-cols-2 gap-3 px-5 lg:grid-cols-4 lg:px-8">
        <KpiSpark label="Bookings · 7 d" icon={<Package className="size-4" />} value={sum("bookings")} delta={half(s, "bookings")} spark={s.map((d) => d.bookings)} />
        <KpiSpark label="GMV · 7 d" icon={<Banknote className="size-4" />} value={formatDA(sum("gmv"))} delta={half(s, "gmv")} spark={s.map((d) => d.gmv)} color={CHART.orange} />
        <KpiSpark label="Commission · 7 d" icon={<Coins className="size-4" />} value={formatDA(sum("commission"))} delta={half(s, "commission")} spark={s.map((d) => d.commission)} color={CHART.teal} />
        <KpiSpark label="Avg rating" icon={<Star className="size-4" />} value={avgRating.toFixed(2)} spark={s.map((d) => d.rating ?? avgRating)} />
      </div>
      <div className="grid gap-4 px-5 pb-10 pt-4 lg:grid-cols-3 lg:px-8">
        <Card className="p-5 lg:col-span-2">
          <p className="text-title-m">GMV and commission</p>
          <p className="mb-4 text-caption text-fg-2">Completed jobs, Algerian dinars per day</p>
          <AreaChart data={s} series={[{ key: "gmv", label: "GMV", color: CHART.navy }, { key: "commission", label: "Commission", color: CHART.orange }]} format={compact} />
        </Card>
        <Card className="p-5">
          <p className="text-title-m">Booking funnel</p>
          <p className="mb-4 text-caption text-fg-2">All bookings in the period</p>
          <Funnel steps={[{ label: "Booked", value: data.funnel.booked }, { label: "Driver matched", value: data.funnel.matched }, { label: "Completed", value: data.funnel.completed }, { label: "Rated", value: data.funnel.rated }]} />
        </Card>
        <Card className="p-5 lg:col-span-2">
          <p className="text-title-m">Bookings per day</p>
          <p className="mb-4 text-caption text-fg-2">Completed vs. cancelled</p>
          <BarChart data={s} stacked series={[{ key: "completed", label: "Completed", color: CHART.navy }, { key: "cancelled", label: "Cancelled", color: CHART.muted }]} />
        </Card>
        <Card className="p-5">
          <p className="mb-4 text-title-m">Van size</p>
          <Donut sub="bookings" data={[{ label: "Small", value: data.bySize.S, color: CHART.teal }, { label: "Medium", value: data.bySize.M, color: CHART.navy }, { label: "Large", value: data.bySize.L, color: CHART.orange }]} size={150} />
        </Card>
        <Card className="p-5 lg:col-span-2">
          <p className="text-title-m">Time to match</p>
          <p className="mb-4 text-caption text-fg-2">Median seconds from booking to accepted driver</p>
          <AreaChart data={s} height={200} series={[{ key: "matchSec", label: "Median seconds", color: CHART.teal }]} format={(n) => `${Math.round(n)} s`} />
        </Card>
        <Card className="p-5">
          <p className="mb-4 text-title-m">Payment method</p>
          <Donut sub="bookings" data={[{ label: "Cash", value: data.byPayment.cash ?? 0, color: CHART.navy }, { label: "Card", value: data.byPayment.card ?? 0, color: CHART.orange }, { label: "Wallet", value: data.byPayment.wallet ?? 0, color: CHART.teal }]} size={150} />
          <p className="mb-3 mt-6 text-label text-fg-2">Booking mode</p>
          <Donut sub="bookings" data={[{ label: "Now", value: data.byMode.now, color: CHART.navy }, { label: "Scheduled", value: data.byMode.scheduled, color: CHART.orange }, { label: "Flexible", value: data.byMode.flexible, color: CHART.teal }]} size={150} />
        </Card>
      </div>
    </div>
  );
}
