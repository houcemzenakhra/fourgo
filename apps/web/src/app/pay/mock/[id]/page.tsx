"use client";
import { use, useState } from "react";
import useSWR from "swr";
import { CreditCard, Lock } from "lucide-react";
import { Button, Card, Logo } from "@/components/ui";
import { call } from "@/lib/client";

/** Development stand-in for the Chargily Pay hosted page. Never reachable when PAYMENTS_PROVIDER=chargily. */
export default function MockCheckout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data } = useSWR<{ amount: number; purpose: string }>(`/api/payments?id=${id}`, (u: string) => call<{ amount: number; purpose: string }>(u));
  const [busy, setBusy] = useState<string | null>(null);
  const finish = async (result: "paid" | "failed") => {
    setBusy(result);
    const r = await call<{ redirect: string }>("/api/payments/mock", { method: "POST", body: { paymentId: id, result } }).catch(() => null);
    if (r) window.location.href = r.redirect;
    else setBusy(null);
  };
  return (
    <main className="grid min-h-dvh place-items-center bg-surface-1 p-5">
      <Card className="w-full max-w-sm p-6">
        <div className="flex items-center justify-between"><Logo size={36} /><span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning">Test payment</span></div>
        <p className="mt-6 text-sm text-fg-2">{data?.purpose === "topup" ? "Wallet top-up" : "Fourgo move"}</p>
        <p className="tabular-nums text-[34px] font-bold leading-10 tracking-tight">{data ? `${data.amount.toLocaleString("fr-DZ")} DA` : "…"}</p>
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-line p-3 text-sm"><CreditCard className="size-5 text-fg-2" />Edahabia •••• 4242</div>
        <Button full className="mt-5" loading={busy === "paid"} onClick={() => finish("paid")}>Pay now</Button>
        <Button full variant="secondary" className="mt-2" loading={busy === "failed"} onClick={() => finish("failed")}>Simulate a declined card</Button>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-fg-3"><Lock className="size-3.5" />In production this page is Chargily Pay (CIB / Edahabia)</p>
      </Card>
    </main>
  );
}
