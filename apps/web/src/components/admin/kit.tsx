"use client";
import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { AnimatedNumber, Card, cn } from "@/components/ui";

export function PageHead({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 px-5 pb-4 pt-6 lg:px-8">
      <div>
        <h1 className="text-title-l">{title}</h1>
        {sub && <p className="mt-0.5 text-body-m text-fg-2">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Kpi({ label, value, format, icon, tone, sub, i = 0 }: { label: string; value: number; format?: (n: number) => string; icon: ReactNode; tone?: string; sub?: string; i?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-label text-fg-2">{label}</p>
          <span className={cn("flex size-8 items-center justify-center rounded-full", tone ?? "bg-surface-1 text-fg-2")}>{icon}</span>
        </div>
        <p className="mt-2 text-title-l"><AnimatedNumber value={value} format={format} /></p>
        {sub && <p className="text-caption text-fg-3">{sub}</p>}
      </Card>
    </motion.div>
  );
}

export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-[16px] border border-line bg-surface-0", className)}>
      <table className="w-full min-w-[720px] text-start text-body-m">
        <thead>
          <tr className="border-b border-line text-start text-label text-fg-2">{head.map((h, i) => <th key={i} className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

/** Minimal hoverable bar / line chart in SVG, theme-aware. */
export function Chart({ data, keys, labels, colors, type = "bar", format = (n) => String(n), height = 220, stacked }: { data: Record<string, number | string | null>[]; keys: string[]; labels: string[]; colors: string[]; type?: "bar" | "line"; format?: (n: number) => string; height?: number; stacked?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = height;
  const pad = { l: 8, r: 8, t: 12, b: 24 };
  const vals = data.map((d) => (stacked ? keys.reduce((a, k) => a + (Number(d[k]) || 0), 0) : Math.max(...keys.map((k) => Number(d[k]) || 0))));
  const max = Math.max(1, ...vals) * 1.1;
  const x = (i: number) => pad.l + (i + 0.5) * ((W - pad.l - pad.r) / data.length);
  const y = (v: number) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const bw = ((W - pad.l - pad.r) / data.length) * (stacked || keys.length === 1 ? 0.6 : 0.36);
  const h = hover !== null ? data[hover] : null;
  return (
    <div className="relative">
      <div className="mb-2 flex flex-wrap gap-4 text-caption text-fg-2">
        {labels.map((l, i) => <span key={l} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: colors[i] }} />{l}{h ? `: ${h[keys[i]] == null ? "—" : format(Number(h[keys[i]]))}` : ""}</span>)}
        {h && <span className="ms-auto text-fg-3">{String(h.date)}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setHover(null)} role="img" aria-label={labels.join(", ")}>
        {[0.25, 0.5, 0.75, 1].map((g) => <line key={g} x1={pad.l} x2={W - pad.r} y1={y(max * g / 1.1)} y2={y(max * g / 1.1)} stroke="var(--border)" strokeDasharray="3 4" />)}
        {type === "bar"
          ? data.map((d, i) => {
              let acc = 0;
              return (
                <g key={i}>
                  {keys.map((k, ki) => {
                    const v = Number(d[k]) || 0;
                    const y0 = stacked ? y(acc + v) : y(v);
                    const hh = stacked ? y(acc) - y(acc + v) : H - pad.b - y(v);
                    const xx = stacked || keys.length === 1 ? x(i) - bw / 2 : x(i) - bw + ki * bw;
                    acc += v;
                    return <motion.rect key={k} x={xx} width={bw} rx={3} fill={colors[ki]} initial={{ y: H - pad.b, height: 0 }} animate={{ y: y0, height: Math.max(0, hh) }} transition={{ delay: i * 0.015, type: "spring", stiffness: 140, damping: 20 }} opacity={hover === null || hover === i ? 1 : 0.45} />;
                  })}
                </g>
              );
            })
          : keys.map((k, ki) => {
              const pts = data.map((d, i) => (d[k] == null ? null : `${x(i)},${y(Number(d[k]))}`)).filter(Boolean).join(" ");
              return <motion.polyline key={k} points={pts} fill="none" stroke={colors[ki]} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />;
            })}
        {type === "line" && hover !== null && keys.map((k, ki) => data[hover][k] != null && <circle key={k} cx={x(hover)} cy={y(Number(data[hover][k]))} r={4.5} fill={colors[ki]} stroke="var(--surface-0)" strokeWidth={2} />)}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--text-3)" strokeDasharray="2 3" />}
        {data.map((d, i) => (
          <g key={i}>
            <rect x={x(i) - (W - pad.l - pad.r) / data.length / 2} y={0} width={(W - pad.l - pad.r) / data.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
            {(i % Math.ceil(data.length / 7) === 0 || i === data.length - 1) && <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--text-3)">{String(d.date).slice(5)}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}
