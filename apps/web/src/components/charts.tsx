"use client";
import { useId, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "./ui";

/* Fourgo chart kit — Atlas Navy (series 1), Sahara Orange (series 2), Route Teal (series 3).
   SVG + motion, theme-aware through CSS variables, hover tooltips, no chart library. */

export const CHART = { navy: "var(--chart-1)", orange: "var(--chart-2)", teal: "var(--chart-3)", muted: "var(--chart-muted)", grid: "var(--chart-grid)" };

export const compact = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  return String(Math.round(n));
};

type Row = Record<string, string | number | null>;
type Series = { key: string; label: string; color: string; area?: boolean };

/** Monotone cubic path (Fritsch–Carlson): smooth without overshooting the data. */
function monotone(pts: [number, number][]) {
  const n = pts.length;
  if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : "";
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const m = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / dx[i]);
  const t = [m[0], ...m.slice(1).map((v, i) => (m[i] * v <= 0 ? 0 : (3 * (dx[i] + dx[i + 1])) / ((2 * dx[i + 1] + dx[i]) / m[i] + (dx[i + 1] + 2 * dx[i]) / v))), m[n - 2]];
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

function Legend({ series, hover }: { series: { label: string; color: string; value?: string }[]; hover?: string | null }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-2">
      {series.map((s) => (
        <span key={s.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: s.color }} />
          {s.label}
          {s.value && <b className="font-semibold text-fg tabular">{s.value}</b>}
        </span>
      ))}
      {hover && <span className="ms-auto text-fg-3">{hover}</span>}
    </div>
  );
}

function Tip({ x, y, W, children }: { x: number; y: number; W: number; children: ReactNode }) {
  const left = x / W > 0.65;
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="pointer-events-none absolute z-10 min-w-32 rounded-[12px] border border-line bg-surface-0 px-3 py-2 text-caption shadow-modal"
      style={{ left: `${(x / W) * 100}%`, top: y, transform: `translateX(${left ? "calc(-100% - 12px)" : "12px"})` }}
    >
      {children}
    </motion.div>
  );
}

/* ---------------- Area / line ---------------- */
export function AreaChart({ data, x = "date", series, format = compact, height = 240, xLabel = (v) => String(v).slice(5) }: { data: Row[]; x?: string; series: Series[]; format?: (n: number) => string; height?: number; xLabel?: (v: string | number | null) => string }) {
  const id = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, pad = { l: 44, r: 12, t: 12, b: 26 };
  const max = niceMax(Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0))));
  const X = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, data.length - 1);
  const Y = (v: number) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const paths = series.map((s) => {
    const pts = data.map((d, i) => (d[s.key] == null ? null : ([X(i), Y(Number(d[s.key]))] as [number, number]))).filter(Boolean) as [number, number][];
    const line = monotone(pts);
    const area = pts.length ? `${line}L${pts.at(-1)![0]},${H - pad.b}L${pts[0][0]},${H - pad.b}Z` : "";
    return { s, line, area };
  });
  const h = hover !== null ? data[hover] : null;
  return (
    <div className="relative">
      <Legend series={series.map((s) => ({ label: s.label, color: s.color }))} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={series.map((s) => s.label).join(", ")} onMouseLeave={() => setHover(null)}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity="0.28" />
              <stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={Y(max * g)} y2={Y(max * g)} stroke={CHART.grid} strokeDasharray={g ? "3 5" : undefined} />
            <text x={pad.l - 8} y={Y(max * g) + 4} textAnchor="end" fontSize="11" fill="var(--text-3)">{format(max * g)}</text>
          </g>
        ))}
        {paths.map(({ s, line, area }, k) => (
          <g key={s.key}>
            {s.area !== false && <motion.path d={area} fill={`url(#${id}-${s.key})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 + k * 0.15, duration: 0.6 }} />}
            <motion.path d={line} fill="none" stroke={s.color} strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, delay: k * 0.15, ease: [0.2, 0, 0, 1] }} />
          </g>
        ))}
        {hover !== null && (
          <g>
            <line x1={X(hover)} x2={X(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--text-3)" strokeDasharray="2 4" />
            {series.map((s) => h![s.key] != null && <circle key={s.key} cx={X(hover)} cy={Y(Number(h![s.key]))} r={5} fill={s.color} stroke="var(--surface-0)" strokeWidth={2.5} />)}
          </g>
        )}
        {data.map((d, i) => (
          <g key={i}>
            <rect x={X(i) - (W - pad.l - pad.r) / Math.max(1, data.length - 1) / 2} y={0} width={(W - pad.l - pad.r) / Math.max(1, data.length - 1)} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
            {(i % Math.ceil(data.length / 7) === 0 || i === data.length - 1) && <text x={X(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--text-3)">{xLabel(d[x])}</text>}
          </g>
        ))}
      </svg>
      <AnimatePresence>
        {h && (
          <Tip x={X(hover!)} y={8} W={W}>
            <p className="mb-1 text-fg-3">{String(h[x])}</p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-fg-2"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
                <b className="tabular">{h[s.key] == null ? "—" : format(Number(h[s.key]))}</b>
              </p>
            ))}
          </Tip>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- Bars ---------------- */
export function BarChart({ data, x = "date", series, stacked, format = compact, height = 220, highlightLast, xLabel = (v) => String(v).slice(5), axis = true }: { data: Row[]; x?: string; series: Series[]; stacked?: boolean; format?: (n: number) => string; height?: number; highlightLast?: boolean; xLabel?: (v: string | number | null) => string; axis?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, pad = { l: axis ? 44 : 4, r: 4, t: 10, b: 26 };
  const totals = data.map((d) => (stacked ? series.reduce((a, s) => a + (Number(d[s.key]) || 0), 0) : Math.max(...series.map((s) => Number(d[s.key]) || 0))));
  const max = niceMax(Math.max(1, ...totals));
  const slot = (W - pad.l - pad.r) / data.length;
  const bw = Math.min(28, slot * (stacked || series.length === 1 ? 0.62 : 0.34));
  const Y = (v: number) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const h = hover !== null ? data[hover] : null;
  return (
    <div className="relative">
      {series.length > 1 && <Legend series={series.map((s) => ({ label: s.label, color: s.color }))} />}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={series.map((s) => s.label).join(", ")} onMouseLeave={() => setHover(null)}>
        {axis && [0, 0.5, 1].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={Y(max * g)} y2={Y(max * g)} stroke={CHART.grid} strokeDasharray={g ? "3 5" : undefined} />
            <text x={pad.l - 8} y={Y(max * g) + 4} textAnchor="end" fontSize="11" fill="var(--text-3)">{format(max * g)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.l + slot * (i + 0.5);
          let acc = 0;
          return (
            <g key={i} opacity={hover === null || hover === i ? 1 : 0.4} style={{ transition: "opacity 150ms" }}>
              {series.map((s, k) => {
                const v = Number(d[s.key]) || 0;
                const top = stacked ? Y(acc + v) : Y(v);
                const bottom = stacked ? Y(acc) : H - pad.b;
                const bx = stacked || series.length === 1 ? cx - bw / 2 : cx - bw + k * bw + (k ? 2 : -2);
                const isTop = !stacked || k === series.length - 1 || series.slice(k + 1).every((n) => !Number(d[n.key]));
                acc += v;
                const hh = Math.max(0, bottom - top);
                const r = isTop ? Math.min(6, bw / 2, hh) : 0;
                const fill = highlightLast && i === data.length - 1 && k === 0 ? CHART.orange : s.color;
                return (
                  <motion.path
                    key={s.key}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    style={{ originY: 1, transformBox: "fill-box" }}
                    transition={{ delay: i * 0.02 + k * 0.05, type: "spring", stiffness: 160, damping: 22 }}
                    d={`M${bx},${bottom}V${top + r}Q${bx},${top} ${bx + r},${top}H${bx + bw - r}Q${bx + bw},${top} ${bx + bw},${top + r}V${bottom}Z`}
                    fill={fill}
                  />
                );
              })}
              <rect x={cx - slot / 2} y={0} width={slot} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
              {(i % Math.ceil(data.length / 8) === 0 || i === data.length - 1) && <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--text-3)">{xLabel(d[x])}</text>}
            </g>
          );
        })}
      </svg>
      <AnimatePresence>
        {h && (
          <Tip x={pad.l + slot * (hover! + 0.5)} y={8} W={W}>
            <p className="mb-1 text-fg-3">{String(h[x])}</p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-fg-2"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
                <b className="tabular">{format(Number(h[s.key]) || 0)}</b>
              </p>
            ))}
          </Tip>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- Donut ---------------- */
export function Donut({ data, center, sub, format = compact, size = 180 }: { data: { label: string; value: number; color: string }[]; center?: string; sub?: string; format?: (n: number) => string; size?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  const r = 70, sw = 22, C = 2 * Math.PI * r, gap = data.length > 1 ? 4 : 0;
  const arcs = data.map((d, i) => {
    const off = data.slice(0, i).reduce((a, x) => a + (x.value / total) * C, 0);
    return { ...d, len: Math.max(0, (d.value / total) * C - gap), off };
  });
  const h = hover !== null ? arcs[hover] : null;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 180 180" className="size-full -rotate-90" role="img" aria-label={data.map((d) => `${d.label} ${d.value}`).join(", ")}>
          <circle cx="90" cy="90" r={r} fill="none" stroke="var(--surface-2)" strokeWidth={sw} />
          {arcs.map((a, i) => (
            <motion.circle
              key={a.label}
              cx="90"
              cy="90"
              r={r}
              fill="none"
              stroke={a.color}
              strokeWidth={hover === i ? sw + 6 : sw}
              strokeLinecap="butt"
              strokeDashoffset={-a.off}
              initial={{ strokeDasharray: `0 ${C}` }}
              animate={{ strokeDasharray: `${a.len} ${C}` }}
              transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease: [0.2, 0, 0, 1] }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              style={{ transition: "stroke-width 150ms", cursor: "default" }}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <AnimatePresence mode="wait">
            <motion.div key={h ? h.label : "total"} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              <p className="text-title-m tabular">{h ? `${Math.round((h.value / total) * 100)}%` : center ?? format(total)}</p>
              <p className="text-caption text-fg-2">{h ? h.label : sub}</p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <ul className="min-w-36 flex-1 space-y-2">
        {data.map((d, i) => (
          <li key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={cn("flex items-center gap-2 rounded-[8px] px-2 py-1 text-label transition-colors", hover === i && "bg-surface-1")}>
            <span className="size-2.5 rounded-full" style={{ background: d.color }} />
            <span className="flex-1 font-normal text-fg-2">{d.label}</span>
            <span className="tabular">{format(d.value)}</span>
            <span className="w-10 text-end text-caption font-normal text-fg-3 tabular">{Math.round((d.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Radial gauge ---------------- */
export function Gauge({ value, target, label, color = CHART.teal, size = 200 }: { value: number; target?: number; label: string; color?: string; size?: number }) {
  const v = Math.max(0, Math.min(1, value));
  const R = 80, sweep = 240, start = 150;
  const polar = (deg: number, r = R) => [100 + r * Math.cos((deg * Math.PI) / 180), 100 + r * Math.sin((deg * Math.PI) / 180)];
  const arc = (a: number, b: number) => {
    const [x1, y1] = polar(a);
    const [x2, y2] = polar(b);
    return `M${x1},${y1}A${R},${R} 0 ${b - a > 180 ? 1 : 0} 1 ${x2},${y2}`;
  };
  const tgt = target !== undefined ? start + sweep * target : null;
  const ok = target === undefined || v >= target;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size * 0.82 }}>
      <svg viewBox="0 0 200 164" className="size-full" role="img" aria-label={`${label}: ${Math.round(v * 100)}%`}>
        <path d={arc(start, start + sweep)} fill="none" stroke="var(--surface-2)" strokeWidth="16" strokeLinecap="round" />
        <motion.path d={arc(start, start + sweep)} fill="none" stroke={ok ? color : CHART.orange} strokeWidth="16" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: v }} transition={{ duration: 1.2, ease: [0.2, 0, 0, 1] }} />
        {tgt !== null && (() => {
          const [a, b] = polar(tgt, R - 14);
          const [c, d] = polar(tgt, R + 14);
          return <line x1={a} y1={b} x2={c} y2={d} stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round" />;
        })()}
      </svg>
      <div className="absolute inset-x-0 top-[34%] text-center">
        <p className="text-title-l tabular">{Math.round(v * 100)}%</p>
        <p className="mx-auto max-w-[60%] text-caption leading-tight text-fg-2">{label}</p>
        {target !== undefined && <p className="text-caption text-fg-3">target {Math.round(target * 100)}%</p>}
      </div>
    </div>
  );
}

/* ---------------- Sparkline ---------------- */
export function Sparkline({ values, color = CHART.navy, height = 36 }: { values: number[]; color?: string; height?: number }) {
  const id = useId().replace(/:/g, "");
  const W = 120, H = height;
  const max = Math.max(1, ...values), min = Math.min(0, ...values);
  const pts = values.map((v, i) => [(i * W) / Math.max(1, values.length - 1), H - 3 - ((v - min) / (max - min || 1)) * (H - 6)] as [number, number]);
  const line = monotone(pts);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} aria-hidden preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.25" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {pts.length > 1 && <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${id})`} />}
      <motion.path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
      {pts.length > 0 && <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="3" fill={color} />}
    </svg>
  );
}

/* ---------------- Funnel ---------------- */
export function Funnel({ steps, color = CHART.navy }: { steps: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const pct = s.value / max;
        const conv = i > 0 && steps[i - 1].value ? s.value / steps[i - 1].value : null;
        return (
          <li key={s.label}>
            <div className="mb-1 flex items-baseline justify-between text-label">
              <span className="font-normal text-fg-2">{s.label}</span>
              <span className="tabular">
                {compact(s.value)}
                {conv !== null && <span className={cn("ms-2 text-caption font-semibold", conv < 0.7 ? "text-accent-ink" : "text-teal-ink")}>{Math.round(conv * 100)}%</span>}
              </span>
            </div>
            <div className="h-7 overflow-hidden rounded-[8px] bg-surface-1">
              <motion.div className="h-full rounded-[8px]" style={{ background: i === steps.length - 1 ? CHART.teal : color, opacity: 1 - i * 0.12 }} initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ duration: 0.9, delay: i * 0.12, ease: [0.2, 0, 0, 1] }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------------- KPI with sparkline ---------------- */
export function KpiSpark({ label, value, delta, spark, color = CHART.navy, icon }: { label: string; value: ReactNode; delta?: number | null; spark?: number[]; color?: string; icon?: ReactNode }) {
  const up = (delta ?? 0) >= 0;
  return (
    <div className="flex h-full flex-col rounded-[16px] border border-line bg-surface-0 p-4 shadow-card">
      <div className="flex items-center justify-between text-label text-fg-2">
        <span className="flex items-center gap-1.5">{icon}{label}</span>
        {delta != null && Number.isFinite(delta) && (
          <span className={cn("rounded-full px-2 py-0.5 text-caption font-semibold", up ? "bg-teal-soft text-teal-ink" : "bg-brand-soft text-accent-ink")}>
            {up ? "▲" : "▼"} {Math.abs(Math.round(delta * 100))}%
          </span>
        )}
      </div>
      <div className="mt-1.5 text-title-l tabular">{value}</div>
      {spark && spark.length > 1 && <div className="mt-auto pt-2"><Sparkline values={spark} color={color} /></div>}
    </div>
  );
}

export const useSeries = <T,>(rows: T[] | undefined, key: keyof T) => useMemo(() => (rows ?? []).map((r) => Number(r[key]) || 0), [rows, key]);
