"use client";
import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Activity, BarChart3, FileClock, Gavel, LayoutDashboard, LogOut, Package, Route, Tags, Truck, Users } from "lucide-react";
import { Wordmark, Spinner, cn } from "@/components/ui";
import { LangSwitch, NotificationBell, ThemeSwitch } from "@/components/chrome";
import { call, useMe } from "@/lib/client";

const NAV = [
  { href: "/admin", label: "Live ops", icon: LayoutDashboard },
  { href: "/admin/jobs", label: "Jobs", icon: Package },
  { href: "/admin/drivers", label: "Drivers", icon: Truck },
  { href: "/admin/disputes", label: "Disputes", icon: Gavel },
  { href: "/admin/pricing", label: "Pricing", icon: Tags },
  { href: "/admin/corridors", label: "Corridors", icon: Route },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/users", label: "Customers", icon: Users },
  { href: "/admin/audit", label: "Audit log", icon: FileClock },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { user, loading, mutate } = useMe();
  useEffect(() => {
    if (!loading && (!user || user.role !== "admin")) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [loading, user, path, router]);
  if (loading || !user || user.role !== "admin") return <div className="flex h-dvh items-center justify-center"><Spinner className="size-8" /></div>;
  return (
    <div className="min-h-dvh bg-surface-1 lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 z-40 border-b border-line bg-surface-0 lg:h-dvh lg:border-b-0 lg:border-e">
        <div className="flex h-16 items-center justify-between px-5">
          <Link href="/admin" className="flex items-center gap-2"><Wordmark /><span className="rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white dark:bg-white dark:text-ink">Ops</span></Link>
          <div className="flex items-center lg:hidden"><NotificationBell /><ThemeSwitch /></div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 no-scrollbar lg:flex-col lg:overflow-visible lg:pb-0">
          {NAV.map((n) => {
            const active = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} className={cn("relative flex shrink-0 items-center gap-3 rounded-[10px] px-3 py-2.5 text-label transition-colors", active ? "text-accent-ink" : "text-fg-2 hover:bg-surface-1 hover:text-fg")}>
                {active && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-[10px] bg-brand-soft" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                <n.icon className="relative size-[18px]" />
                <span className="relative">{n.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="absolute inset-x-3 bottom-4 hidden lg:block">
          <div className="flex items-center gap-1 rounded-[12px] border border-line p-1">
            <LangSwitch compact />
            <ThemeSwitch />
            <NotificationBell />
            <button onClick={async () => { await call("/api/auth/logout", { method: "POST" }); await mutate(); router.replace("/"); }} aria-label="Sign out" className="ms-auto inline-flex size-10 items-center justify-center rounded-full text-fg-2 hover:bg-surface-1"><LogOut className="size-[18px]" /></button>
          </div>
          <p className="mt-2 flex items-center gap-1.5 px-1 text-caption text-fg-3"><Activity className="size-3.5 text-success" /> {user.name} · Algiers ops</p>
        </div>
      </aside>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
