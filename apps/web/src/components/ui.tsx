"use client";
import { clsx } from "clsx";
import {
  forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes,
} from "react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, animate, type PanInfo } from "motion/react";
import { Check, ChevronRight, Loader2, Minus, Plus, Star, X, Camera, ImagePlus } from "lucide-react";
import type { JobStatus, VanSize } from "@/lib/types";
import { compressImage } from "@/lib/client";

export const cn = clsx;

/* ---------------- Button ---------------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "dark" | "success";
  size?: "sm" | "md" | "lg" | "xl";
  loading?: boolean;
  full?: boolean;
  icon?: ReactNode;
};
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "primary", size = "md", loading, full, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      whileTap={disabled || loading ? undefined : { scale: 0.97 }}
      transition={{ type: "spring", stiffness: 600, damping: 30 }}
      disabled={disabled || loading}
      className={cn(
        "relative inline-flex select-none items-center justify-center gap-2 rounded-[12px] font-semibold transition-colors duration-150 disabled:cursor-not-allowed",
        size === "sm" && "h-9 px-3.5 text-label",
        size === "md" && "h-12 px-5 text-body-m",
        size === "lg" && "h-14 px-6 text-body-l",
        size === "xl" && "h-16 px-6 text-body-l",
        full && "w-full",
        variant === "primary" && "bg-brand text-ink shadow-[0_6px_16px_-6px_color-mix(in_srgb,var(--brand)_70%,transparent)] hover:bg-brand-strong disabled:bg-surface-2 disabled:text-fg-3 disabled:shadow-none",
        variant === "secondary" && "border border-line bg-surface-0 text-fg hover:bg-surface-1 disabled:text-fg-3",
        variant === "ghost" && "text-fg hover:bg-surface-1 disabled:text-fg-3",
        variant === "danger" && "bg-danger text-white hover:opacity-90 disabled:opacity-50",
        variant === "success" && "bg-success text-white hover:opacity-90 disabled:opacity-50",
        variant === "dark" && "bg-ink text-white hover:bg-[#1f3277] dark:bg-white dark:text-ink dark:hover:bg-white/90",
        className,
      )}
      {...(rest as object)}
    >
      {loading ? <Loader2 className="size-5 animate-spin" /> : icon}
      {children}
    </motion.button>
  );
});

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <motion.button
      whileTap={{ scale: 0.92 }}
      aria-label={label}
      title={label}
      className={cn("inline-flex size-11 items-center justify-center rounded-full border border-line bg-surface-0 text-fg shadow-card transition-colors hover:bg-surface-1", className)}
      {...(rest as object)}
    >
      {children}
    </motion.button>
  );
}

/* ---------------- Inputs ---------------- */
export const Input = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> & { label?: string; error?: string; prefix?: ReactNode; suffix?: ReactNode; hint?: string }>(
  function Input({ label, error, prefix, suffix, hint, className, id, ...rest }, ref) {
    const auto = useId();
    const iid = id ?? auto;
    return (
      <div className={className}>
        {label && (
          <label htmlFor={iid} className="mb-1.5 block text-label text-fg-2">
            {label}
          </label>
        )}
        <div
          className={cn(
            "flex h-12 items-center gap-2 rounded-[10px] border bg-surface-0 px-3.5 transition-[border-color,box-shadow] focus-within:border-brand focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--brand)_15%,transparent)]",
            error ? "border-danger" : "border-line",
          )}
        >
          {prefix && <span className="flex shrink-0 items-center text-fg-3">{prefix}</span>}
          <input ref={ref} id={iid} aria-invalid={!!error} className="h-full min-w-0 flex-1 bg-transparent text-body-m text-fg outline-none placeholder:text-fg-3" {...rest} />
          {suffix && <span className="flex shrink-0 items-center text-fg-3">{suffix}</span>}
        </div>
        {error ? <p className="mt-1.5 text-caption text-danger">{error}</p> : hint ? <p className="mt-1.5 text-caption text-fg-3">{hint}</p> : null}
      </div>
    );
  },
);

export function TextArea({ label, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  const id = useId();
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-label text-fg-2">
          {label}
        </label>
      )}
      <textarea id={id} className="min-h-24 w-full rounded-[10px] border border-line bg-surface-0 px-3.5 py-3 text-body-m outline-none transition focus:border-brand focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--brand)_15%,transparent)]" {...rest} />
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className, size = "md" }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: "sm" | "md" }) {
  const id = useId();
  return (
    <div role="radiogroup" className={cn("flex rounded-[12px] bg-surface-1 p-1", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn("relative flex-1 rounded-[9px] font-semibold transition-colors", size === "sm" ? "h-8 px-2 text-caption" : "h-10 px-3 text-label", active ? "text-fg" : "text-fg-2 hover:text-fg")}
          >
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-[9px] bg-surface-0 shadow-card" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
            <span className="relative z-10 inline-flex items-center justify-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Chip({ active, onClick, children, icon, className }: { active?: boolean; onClick?: () => void; children: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <motion.button
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-label transition-colors",
        active ? "border-brand bg-brand-soft text-accent-ink" : "border-line bg-surface-0 text-fg hover:bg-surface-1",
        className,
      )}
    >
      {icon}
      {children}
    </motion.button>
  );
}

export function Toggle({ checked, onChange, label, big }: { checked: boolean; onChange: (v: boolean) => void; label: string; big?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative shrink-0 rounded-full transition-colors duration-200", big ? "h-9 w-16" : "h-7 w-12", checked ? "bg-success" : "bg-surface-2")}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 600, damping: 32 }}
        className={cn("absolute top-1 rounded-full bg-white shadow", big ? "size-7" : "size-5", checked ? (big ? "end-1" : "end-1") : "start-1")}
      />
    </button>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <motion.button whileTap={{ scale: 0.88 }} aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className="flex size-8 items-center justify-center rounded-full border border-line text-fg disabled:opacity-30">
        <Minus className="size-4" />
      </motion.button>
      <AnimatedNumber value={value} className="w-7 text-center text-body-m font-semibold" />
      <motion.button whileTap={{ scale: 0.88 }} aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className="flex size-8 items-center justify-center rounded-full bg-brand text-ink disabled:opacity-30">
        <Plus className="size-4" />
      </motion.button>
    </div>
  );
}

/* ---------------- Display ---------------- */
export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-[16px] border border-line bg-surface-0 shadow-card", className)} {...rest}>
      {children}
    </div>
  );
}

const STATUS_TONE: Partial<Record<JobStatus, string>> = {
  searching: "bg-info-soft text-info",
  no_driver: "bg-danger-soft text-danger",
  scheduled: "bg-surface-2 text-fg-2",
  open: "bg-warning-soft text-[color:var(--warning)]",
  assigned: "bg-info-soft text-info",
  accepted: "bg-info-soft text-info",
  arriving: "bg-info-soft text-info",
  arrived: "bg-warning-soft text-[color:var(--warning)]",
  loading: "bg-warning-soft text-[color:var(--warning)]",
  in_transit: "bg-brand-soft text-accent-ink",
  unloading: "bg-warning-soft text-[color:var(--warning)]",
  completed: "bg-success-soft text-success",
  cancelled: "bg-surface-2 text-fg-3",
};
export function Badge({ tone, children, className, dot }: { tone?: string; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold whitespace-nowrap", tone ?? "bg-surface-2 text-fg-2", className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
export function StatusBadge({ status, label }: { status: JobStatus; label: string }) {
  return (
    <Badge tone={STATUS_TONE[status]} dot>
      {label}
    </Badge>
  );
}

export function Avatar({ name, size = 44, className, src }: { name: string; size?: number; className?: string; src?: string }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  if (src) return <img src={src} alt="" width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} />;
  return (
    <div
      aria-hidden
      className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.36, background: `linear-gradient(135deg, hsl(${h} 55% 55%), hsl(${(h + 40) % 360} 60% 42%))` }}
    >
      {initials}
    </div>
  );
}

export function Stars({ value, onChange, size = 20, className }: { value: number; onChange?: (v: number) => void; size?: number; className?: string }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className={cn("flex items-center gap-1", className)} role={onChange ? "radiogroup" : "img"} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <motion.button
          key={i}
          type="button"
          disabled={!onChange}
          whileTap={onChange ? { scale: 0.8 } : undefined}
          animate={onChange && i <= shown ? { scale: [1, 1.18, 1] } : { scale: 1 }}
          transition={{ duration: 0.25 }}
          onMouseEnter={() => onChange && setHover(i)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange?.(i)}
          aria-label={`${i} star${i > 1 ? "s" : ""}`}
          className={cn(!onChange && "cursor-default")}
        >
          <Star style={{ width: size, height: size }} className={cn("transition-colors", i <= shown ? "fill-[var(--warning)] text-[color:var(--warning)]" : "fill-transparent text-fg-3")} strokeWidth={1.6} />
        </motion.button>
      ))}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-5 animate-spin text-fg-3", className)} />;
}

export function AnimatedNumber({ value, format, className }: { value: number; format?: (n: number) => string; className?: string }) {
  const mv = useMotionValue(value);
  const spring = useSpring(mv, { stiffness: 140, damping: 22, mass: 0.6 });
  const text = useTransform(spring, (v) => (format ? format(v) : String(Math.round(v))));
  useEffect(() => {
    mv.set(value);
  }, [mv, value]);
  return <motion.span className={cn("tabular", className)}>{text}</motion.span>;
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mb-4 flex size-20 items-center justify-center rounded-full bg-brand-soft text-accent-ink">
        {icon}
      </motion.div>
      <h3 className="text-title-m">{title}</h3>
      {body && <p className="mt-1 max-w-xs text-body-m text-fg-2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ListRow({ icon, title, sub, right, onClick, className }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; className?: string }) {
  const Comp = onClick ? motion.button : motion.div;
  return (
    <Comp whileTap={onClick ? { scale: 0.985 } : undefined} onClick={onClick} className={cn("flex w-full items-center gap-3 py-3 text-start", onClick && "rounded-[12px] hover:bg-surface-1", className)}>
      {icon && <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-1 text-fg-2">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-m font-medium">{title}</span>
        {sub && <span className="block truncate text-label font-normal text-fg-2">{sub}</span>}
      </span>
      {right ?? (onClick && <ChevronRight className="size-5 shrink-0 text-fg-3 rtl:rotate-180" />)}
    </Comp>
  );
}

/* ---------------- Overlays ---------------- */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[1500] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
          <motion.div className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            className={cn("relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-surface-0 shadow-modal sm:rounded-[20px]", wide ? "sm:max-w-3xl" : "sm:max-w-md")}
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-surface-2 sm:hidden" />
            {title !== undefined && (
              <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
                <h2 className="text-title-m">{title}</h2>
                <button onClick={onClose} aria-label="Close" className="flex size-9 items-center justify-center rounded-full text-fg-2 hover:bg-surface-1">
                  <X className="size-5" />
                </button>
              </div>
            )}
            <div className="flex-1 overflow-y-auto px-5 pb-5 pt-1">{children}</div>
            {footer && <div className="border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Map-first layout: draggable bottom sheet on mobile (snap points), fixed side panel on desktop. */
export function MapSheet({ children, footer, snap = "half", className }: { children: ReactNode; footer?: ReactNode; snap?: "peek" | "half" | "full"; className?: string }) {
  const [vh, setVh] = useState(800);
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const f = () => {
      setVh(window.innerHeight);
      setDesktop(window.innerWidth >= 1024);
    };
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const points = { peek: vh - 168, half: vh * 0.46, full: 64 };
  const y = useMotionValue(points[snap]);
  const lastSnap = useRef(snap);
  useEffect(() => {
    if (desktop) return;
    if (lastSnap.current !== snap || Math.abs(y.get() - points[snap]) > vh) {
      lastSnap.current = snap;
      animate(y, points[snap], { type: "spring", stiffness: 380, damping: 40 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, vh, desktop]);
  if (desktop) {
    return (
      <aside className={cn("absolute inset-y-4 start-4 z-[600] flex w-[420px] flex-col overflow-hidden rounded-[20px] border border-line bg-surface-0 shadow-modal", className)}>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="border-t border-line bg-surface-0 p-4">{footer}</div>}
      </aside>
    );
  }
  const onEnd = (_: unknown, info: PanInfo) => {
    const cur = y.get() + info.velocity.y * 0.15;
    const target = (Object.entries(points) as [keyof typeof points, number][]).reduce((a, b) => (Math.abs(b[1] - cur) < Math.abs(a[1] - cur) ? b : a));
    lastSnap.current = target[0];
    animate(y, target[1], { type: "spring", stiffness: 380, damping: 40 });
  };
  return (
    <>
      <motion.section
        style={{ y }}
        drag="y"
        dragConstraints={{ top: points.full, bottom: points.peek }}
        dragElastic={0.06}
        dragMomentum={false}
        onDragEnd={onEnd}
        className={cn("fixed inset-x-0 top-0 z-[600] flex h-dvh flex-col rounded-t-[20px] border-t border-line bg-surface-0 shadow-sheet", className)}
      >
        <div className="flex shrink-0 justify-center pb-1 pt-2.5">
          <div className="h-1 w-10 rounded-full bg-surface-2" />
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-48" onPointerDownCapture={(e) => (e.currentTarget.scrollTop > 0 ? e.stopPropagation() : undefined)}>
          {children}
        </div>
      </motion.section>
      {footer && <div className="fixed inset-x-0 bottom-0 z-[650] border-t border-line bg-surface-0/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">{footer}</div>}
    </>
  );
}

/* ---------------- Motion moments ---------------- */
export function SuccessCheck({ size = 96 }: { size?: number }) {
  return (
    <motion.svg width={size} height={size} viewBox="0 0 96 96" initial="hidden" animate="show" aria-hidden>
      <motion.circle cx="48" cy="48" r="44" fill="var(--success)" variants={{ hidden: { scale: 0 }, show: { scale: 1, transition: { type: "spring", stiffness: 260, damping: 16 } } }} style={{ originX: "50%", originY: "50%" }} />
      <motion.path d="M30 49l12 12 25-26" fill="none" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" variants={{ hidden: { pathLength: 0 }, show: { pathLength: 1, transition: { delay: 0.25, duration: 0.45, ease: "easeOut" } } }} />
      {[0, 60, 120, 180, 240, 300].map((a, i) => (
        <motion.circle
          key={a}
          cx={48 + Math.cos((a * Math.PI) / 180) * 46}
          cy={48 + Math.sin((a * Math.PI) / 180) * 46}
          r="3.5"
          fill={i % 2 ? "var(--brand)" : "var(--warning)"}
          variants={{ hidden: { opacity: 0, scale: 0 }, show: { opacity: [0, 1, 0], scale: [0, 1.4, 0.6], transition: { delay: 0.35, duration: 0.8 } } }}
        />
      ))}
    </motion.svg>
  );
}

export function CountdownRing({ total, endsAt, size = 120, children }: { total: number; endsAt: number; size?: number; children?: ReactNode }) {
  const [left, setLeft] = useState(Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    const i = setInterval(() => setLeft(Math.max(0, endsAt - Date.now())), 100);
    return () => clearInterval(i);
  }, [endsAt]);
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const p = left / total;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-2)" strokeWidth="6" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={p < 0.3 ? "var(--danger)" : "var(--brand)"} strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} style={{ transition: "stroke-dashoffset 100ms linear" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children ?? <span className="text-title-l tabular">{Math.ceil(left / 1000)}</span>}</div>
    </div>
  );
}

export function SwipeToAccept({ label, onAccept, disabled }: { label: string; onAccept: () => void; disabled?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const [w, setW] = useState(300);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (track.current) setW(track.current.offsetWidth - 64);
  }, []);
  const fill = useTransform(x, [0, w], ["0%", "100%"]);
  const textOpacity = useTransform(x, [0, w * 0.6], [1, 0]);
  return (
    <div ref={track} className="relative h-16 w-full overflow-hidden rounded-full bg-success/15 dark:bg-success/20" aria-label={label}>
      <motion.div className="absolute inset-y-0 start-0 rounded-full bg-success/30" style={{ width: fill }} />
      <motion.span style={{ opacity: textOpacity }} className="absolute inset-0 flex items-center justify-center text-body-l font-semibold text-success">
        {label} <ChevronRight className="ms-1 size-5 rtl:rotate-180" />
      </motion.span>
      <motion.button
        drag={disabled || done ? false : "x"}
        dragConstraints={{ left: 0, right: w }}
        dragElastic={0}
        dragMomentum={false}
        style={{ x }}
        onDragEnd={() => {
          if (x.get() > w * 0.82) {
            animate(x, w, { duration: 0.15 });
            setDone(true);
            navigator.vibrate?.(30);
            onAccept();
          } else animate(x, 0, { type: "spring", stiffness: 500, damping: 30 });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            setDone(true);
            onAccept();
          }
        }}
        aria-label={label}
        className="absolute start-1 top-1 flex size-14 cursor-grab items-center justify-center rounded-full bg-success text-white shadow-lg active:cursor-grabbing rtl:[transform:scaleX(-1)]"
      >
        {done ? <Check className="size-6" /> : <ChevronRight className="size-7" />}
      </motion.button>
    </div>
  );
}

/* ---------------- Photos ---------------- */
export function PhotoPicker({ photos, onChange, max = 8, min, label, capture }: { photos: string[]; onChange: (p: string[]) => void; max?: number; min?: number; label?: string; capture?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function add(files: FileList | null) {
    if (!files) return;
    setBusy(true);
    setErr(null);
    const out: string[] = [];
    try {
      for (const f of Array.from(files).slice(0, max - photos.length)) out.push(await compressImage(f));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      if (out.length) onChange([...photos, ...out]);
      setBusy(false);
    }
  }
  return (
    <div>
      {label && (
        <div className="mb-2 flex items-center justify-between text-label">
          <span className="text-fg-2">{label}</span>
          {min ? <span className={photos.length >= min ? "text-success" : "text-fg-3"}>{Math.min(photos.length, min)} of {min} required</span> : <span className="text-fg-3">{photos.length}/{max}</span>}
        </div>
      )}
      <div className="grid grid-cols-4 gap-2">
        <AnimatePresence>
          {photos.map((p, i) => (
            <motion.div key={p.slice(-40) + i} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} className="relative aspect-square overflow-hidden rounded-[10px] bg-surface-1">
              <img src={p} alt={`Photo ${i + 1}`} className="size-full object-cover" />
              <button onClick={() => onChange(photos.filter((_, k) => k !== i))} aria-label="Remove photo" className="absolute end-1 top-1 flex size-6 items-center justify-center rounded-full bg-ink/70 text-white">
                <X className="size-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {photos.length < max && (
          <motion.button whileTap={{ scale: 0.95 }} onClick={() => input.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[10px] border-2 border-dashed border-line text-fg-2 hover:border-brand hover:text-accent-ink">
            {busy ? <Spinner /> : capture ? <Camera className="size-6" /> : <ImagePlus className="size-6" />}
            <span className="text-caption">{capture ? "Camera" : "Add"}</span>
          </motion.button>
        )}
      </div>
      {err && <p role="alert" className="mt-2 text-caption text-danger">{err}</p>}
      <input ref={input} type="file" accept="image/*" multiple={!capture} capture={capture ? "environment" : undefined} className="hidden" onChange={(e) => add(e.target.files).then(() => (e.target.value = ""))} />
    </div>
  );
}

/* ---------------- Brand ---------------- */
/** Fourgo mark: an orange van over a teal return arrow, on an Atlas Navy tile ("vans never drive home empty"). */
export function Logo({ size = 32, className, mono }: { size?: number; className?: string; mono?: boolean }) {
  const van = mono ? "#ffffff" : "#ff6b1a";
  const teal = mono ? "#ffffff" : "#0fb5a2";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#16255c" />
      <rect x="11" y="14" width="27" height="21" rx="3.5" fill={van} />
      <path d="M40 20h7.2a3 3 0 0 1 2.5 1.35l4.1 6.1a3 3 0 0 1 .5 1.7V33a2 2 0 0 1-2 2H40z" fill={van} />
      <path d="M42.5 23h4.2l3.3 5h-7.5z" fill="#16255c" />
      <circle cx="19" cy="36" r="4.6" fill="#16255c" stroke={van} strokeWidth="2.6" />
      <circle cx="45" cy="36" r="4.6" fill="#16255c" stroke={van} strokeWidth="2.6" />
      <path d="M49 47.5C41 51.5 25 51.5 16 47.8" fill="none" stroke={teal} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M10.4 45.6L18.3 44.2L15.1 51.9Z" fill={teal} stroke={teal} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

/** Outlined wordmark (Inter ExtraBold, tracked −3.5%): "four" in navy/white, "go" in Sahara Orange. */
export function Wordmark({ className, height = 30 }: { className?: string; height?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)} dir="ltr">
      <Logo size={height} />
      <svg height={height * 0.72} viewBox="0 8 139.4 50" aria-label="fourgo" role="img" className="overflow-visible">
        <g className="fill-navy dark:fill-white" style={{ fill: undefined }}><path d="M16.738074779510498 21.98046875V27.542372703552246H0.4296875V21.98046875ZM4.470459938049316 46.0V20.689712047576904Q4.470459938049316 17.93626594543457 5.50514817237854 16.11524486541748Q6.539836406707764 14.29422378540039 8.385777473449707 13.389299392700195Q10.23171854019165 12.484375 12.641414642333984 12.484375Q14.22868299484253 12.484375 15.629040956497192 12.734453439712524Q17.029398918151855 12.984531879425049 17.68768310546875 13.1615629196167L16.482837677001953 18.658153533935547Q16.051429748535156 18.534403324127197 15.470061302185059 18.438153743743896Q14.888692855834961 18.341904163360596 14.317211627960205 18.341904163360596Q12.974873542785645 18.341904163360596 12.452377319335938 18.952915906906128Q11.92988109588623 19.56392765045166 11.92988109588623 20.634700298309326V46.0Z" /><path d="M30.11250587463379 46.4503116607666Q26.3570308303833 46.4503116607666 23.643980703353883 44.89527249336243Q20.930930576324464 43.34023332595825 19.48245306968689 40.55542874336243Q18.033975563049317 37.7706241607666 18.033975563049317 34.0753116607666Q18.033975563049317 30.36453104019165 19.48245306968689 27.5771484375Q20.930930576324464 24.78976583480835 23.643980703353883 23.234726667404175Q26.3570308303833 21.6796875 30.11250587463379 21.6796875Q33.87313695907593 21.6796875 36.57243677139282 23.234726667404175Q39.27173658370972 24.78976583480835 40.72021409034729 27.5771484375Q42.168691596984864 30.36453104019165 42.168691596984864 34.0753116607666Q42.168691596984864 37.7706241607666 40.72021409034729 40.55542874336243Q39.27173658370972 43.34023332595825 36.57243677139282 44.89527249336243Q33.87313695907593 46.4503116607666 30.11250587463379 46.4503116607666ZM30.11250587463379 40.721688747406006Q31.544211826324464 40.721688747406006 32.53291531562805 39.883803367614746Q33.52161880493164 39.045917987823486 34.0286469078064 37.538151264190674Q34.53567501068115 36.03038454055786 34.53567501068115 34.0426549911499Q34.53567501068115 32.03344106674194 34.0286469078064 30.545010805130005Q33.52161880493164 29.056580543518066 32.53291531562805 28.23244547843933Q31.544211826324464 27.408310413360596 30.11250587463379 27.408310413360596Q28.669627628326417 27.408310413360596 27.677916011810304 28.23244547843933Q26.68620439529419 29.056580543518066 26.179176292419434 30.54243278503418Q25.67214818954468 32.02828502655029 25.67214818954468 34.0426549911499Q25.67214818954468 36.03038454055786 26.179176292419434 37.538151264190674Q26.68620439529419 39.045917987823486 27.677916011810304 39.883803367614746Q28.669627628326417 40.721688747406006 30.11250587463379 40.721688747406006Z" /><path d="M52.98991243362427 46.30078125Q50.48053638458252 46.30078125 48.60280148506165 45.17929530143738Q46.72506658554077 44.057809352874756 45.6963946056366 42.021949768066406Q44.667722625732424 39.98609018325806 44.667722625732424 37.2670316696167V21.98046875H52.15980045318604V35.818110942840576Q52.15980045318604 37.838491916656494 53.19620124816895 38.99047875404358Q54.23260204315186 40.142465591430664 56.07681219100952 40.142465591430664Q57.305712146759035 40.142465591430664 58.22094075202942 39.610944986343384Q59.136169357299806 39.0794243812561 59.65350954055786 38.07825827598572Q60.17084972381592 37.07709217071533 60.17084972381592 35.689209938049316V21.98046875H67.66808359146118V46.0H60.61515037536621L60.484523696899416 39.932809352874756H60.80420867919922Q59.915617866516115 42.81600618362427 58.02714340209961 44.558393716812134Q56.13866893768311 46.30078125 52.98991243362427 46.30078125Z" /><path d="M71.07889450073242 46.0V21.98046875H78.34409606933593V26.361571311950684H78.60190856933593Q79.25159585952758 23.980236053466797 80.74733531951904 22.824805736541748Q82.2430747795105 21.6693754196167 84.21190059661865 21.6693754196167Q84.73955810546875 21.6693754196167 85.30588591575622 21.739844799041748Q85.8722137260437 21.810314178466797 86.3465904045105 21.946096897125244V28.46363067626953Q85.8154920387268 28.273706912994385 84.94021618843078 28.17960524559021Q84.06494033813476 28.085503578186035 83.37314451217651 28.085503578186035Q81.99728954315185 28.085503578186035 80.90244925498962 28.690931797027588Q79.80760896682739 29.29636001586914 79.18929064750671 30.373584270477295Q78.57097232818603 31.45080852508545 78.57097232818603 32.887681007385254V46.0Z" /></g>
        <g fill="#ff6b1a"><path d="M99.07047399520874 55.49609375Q95.9328897857666 55.49609375 93.58850964546204 54.70503759384155Q91.24412950515747 53.913981437683105 89.79994782447815 52.49471974372864Q88.35576614379883 51.07545804977417 87.91405138015747 49.193419456481934L94.43073543548584 47.85967826843262Q94.65245040893555 48.51452159881592 95.22736987113953 49.0666663646698Q95.80228933334351 49.61881113052368 96.75103482246399 49.94837808609009Q97.69978031158448 50.277945041656494 99.03781732559204 50.277945041656494Q101.32890352249146 50.277945041656494 102.55866106987 49.245840072631836Q103.78841861724854 48.21373510360718 103.78841861724854 46.06530809402466V41.807971477508545H103.22724422454834Q102.78638442993164 42.887351512908936 101.93903931617737 43.76735067367554Q101.0916942024231 44.64734983444214 99.79575785636902 45.16297221183777Q98.49982151031494 45.6785945892334 96.70201572418213 45.6785945892334Q94.06803449630738 45.6785945892334 91.88350471496582 44.444963455200195Q89.69897493362427 43.21133232116699 88.3914361858368 40.62289524078369Q87.08389743804932 38.03445816040039 87.08389743804932 33.9807825088501Q87.08389743804932 29.77413558959961 88.4352651500702 27.05120611190796Q89.78663286209107 24.32827663421631 91.97374066352845 23.003982067108154Q94.16084846496582 21.6796875 96.68998321533203 21.6796875Q98.6020873451233 21.6796875 99.96333703041077 22.328084468841553Q101.32458671569825 22.976481437683105 102.21533068656922 23.997419357299805Q103.10607465744019 25.018357276916504 103.56326278686524 26.103753566741943H103.78154214859009V21.98046875H111.18252643585205V45.46373510360718Q111.18252643585205 48.76975345611572 109.64725121498108 51.00499129295349Q108.11197599411011 53.24022912979126 105.3868933582306 54.36816143989563Q102.66181072235108 55.49609375 99.07047399520874 55.49609375ZM99.27329048156739 40.18372440338135Q100.7135933303833 40.18372440338135 101.71948536872864 39.44595432281494Q102.72537740707398 38.708184242248535 103.26205405235291 37.30998730659485Q103.79873069763184 35.91179037094116 103.79873069763184 33.960158348083496Q103.79873069763184 31.991337776184082 103.26463207244873 30.55318021774292Q102.73053344726563 29.115022659301758 101.72464140892029 28.326979875564575Q100.71874937057495 27.538937091827393 99.27329048156739 27.538937091827393Q97.82869180679322 27.538937091827393 96.8258078956604 28.342447996139526Q95.82292398452759 29.14595890045166 95.30515369415284 30.586694478988647Q94.78738340377808 32.027430057525635 94.78738340377808 33.960158348083496Q94.78738340377808 35.89202642440796 95.30773171424866 37.29280138015747Q95.82808002471924 38.69357633590698 96.83096393585205 39.438650369644165Q97.83384784698487 40.18372440338135 99.27329048156739 40.18372440338135Z" /><path d="M125.7454746246338 46.4503116607666Q121.98999958038331 46.4503116607666 119.2769494533539 44.89527249336243Q116.56389932632447 43.34023332595825 115.1154218196869 40.55542874336243Q113.66694431304933 37.7706241607666 113.66694431304933 34.0753116607666Q113.66694431304933 30.36453104019165 115.1154218196869 27.5771484375Q116.56389932632447 24.78976583480835 119.2769494533539 23.234726667404175Q121.98999958038331 21.6796875 125.7454746246338 21.6796875Q129.50610570907594 21.6796875 132.20540552139283 23.234726667404175Q134.90470533370973 24.78976583480835 136.3531828403473 27.5771484375Q137.80166034698487 30.36453104019165 137.80166034698487 34.0753116607666Q137.80166034698487 37.7706241607666 136.3531828403473 40.55542874336243Q134.90470533370973 43.34023332595825 132.20540552139283 44.89527249336243Q129.50610570907594 46.4503116607666 125.7454746246338 46.4503116607666ZM125.7454746246338 40.721688747406006Q127.17718057632447 40.721688747406006 128.16588406562806 39.883803367614746Q129.15458755493165 39.045917987823486 129.6616156578064 37.538151264190674Q130.16864376068116 36.03038454055786 130.16864376068116 34.0426549911499Q130.16864376068116 32.03344106674194 129.6616156578064 30.545010805130005Q129.15458755493165 29.056580543518066 128.16588406562806 28.23244547843933Q127.17718057632447 27.408310413360596 125.7454746246338 27.408310413360596Q124.30259637832643 27.408310413360596 123.31088476181031 28.23244547843933Q122.3191731452942 29.056580543518066 121.81214504241944 30.54243278503418Q121.30511693954469 32.02828502655029 121.30511693954469 34.0426549911499Q121.30511693954469 36.03038454055786 121.81214504241944 37.538151264190674Q122.3191731452942 39.045917987823486 123.31088476181031 39.883803367614746Q124.30259637832643 40.721688747406006 125.7454746246338 40.721688747406006Z" /></g>
      </svg>
    </span>
  );
}

/** Flat van illustration, scaled per size class. */
export function VanArt({ size, className, active }: { size: VanSize; className?: string; active?: boolean }) {
  const body = size === "S" ? 58 : size === "M" ? 74 : 92;
  const h = size === "S" ? 30 : size === "M" ? 36 : 44;
  const top = 52 - h;
  return (
    <svg viewBox="0 0 130 64" className={className} aria-hidden>
      <ellipse cx="64" cy="58" rx="54" ry="3.5" fill="currentColor" opacity="0.08" />
      <rect x={8} y={top} width={body} height={h} rx="6" fill={active ? "var(--brand)" : "var(--surface-2)"} className="transition-colors" />
      <rect x={14} y={top + 6} width={body - 18} height={3} rx="1.5" fill="white" opacity={active ? 0.5 : 0} />
      <path d={`M${8 + body + 2} ${top + h * 0.28}h${20 - (size === "L" ? 2 : 0)}a5 5 0 0 1 4.2 2.2l7 10.5a5 5 0 0 1 .8 2.8V${top + h}a4 4 0 0 1-4 4h-28z`} fill={active ? "var(--ink)" : "var(--text-3)"} className="transition-colors dark:fill-[#2a3954]" />
      <path d={`M${8 + body + 6} ${top + h * 0.38}h${12}l6 9h-18z`} fill="#bcd6ff" opacity="0.9" />
      <circle cx={24} cy={top + h + 2} r="7" fill="var(--ink)" className="dark:fill-[#05080f]" />
      <circle cx={24} cy={top + h + 2} r="3" fill="#c8ced8" />
      <circle cx={8 + body + 16} cy={top + h + 2} r="7" fill="var(--ink)" className="dark:fill-[#05080f]" />
      <circle cx={8 + body + 16} cy={top + h + 2} r="3" fill="#c8ced8" />
    </svg>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn("border-line", className)} />;
}
