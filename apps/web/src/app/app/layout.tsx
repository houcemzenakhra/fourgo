"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Package, Route, UserRound } from "lucide-react";
import { TabBar, NotificationBell, LangSwitch, ThemeSwitch } from "@/components/chrome";
import { Avatar, Wordmark, cn } from "@/components/ui";
import { useI18n } from "@/components/providers";
import { useMe } from "@/lib/client";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const { user } = useMe();
  const mapPage = path === "/app" || path.startsWith("/app/book") || path.startsWith("/app/track");
  const nav = [
    { href: "/app", label: t("nav.home"), icon: <Home className="size-5" /> },
    { href: "/app/moves", label: t("nav.moves"), icon: <Package className="size-5" /> },
    { href: "/app/routes", label: t("nav.routes").split(" ")[0], icon: <Route className="size-5" /> },
    { href: "/app/account", label: t("nav.account"), icon: <UserRound className="size-5" /> },
  ];
  return (
    <div className={cn("min-h-dvh", !mapPage && "pb-20 lg:pb-0")}>
      <header className={cn("z-[800] hidden lg:block", mapPage ? "fixed end-4 top-4" : "sticky top-0 border-b border-line bg-surface-0/90 backdrop-blur")}>
        <div className={cn("flex items-center gap-2", mapPage ? "rounded-full border border-line bg-surface-0/95 p-1 ps-4 shadow-card backdrop-blur" : "mx-auto h-16 max-w-6xl justify-between px-6")}>
          {!mapPage && (
            <Link href="/" aria-label="Fourgo home">
              <Wordmark />
            </Link>
          )}
          <nav className="flex items-center gap-1">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={cn("rounded-full px-3 py-2 text-label", path === n.href ? "bg-brand-soft text-accent-ink" : "text-fg-2 hover:text-fg")}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center">
            <LangSwitch compact />
            <ThemeSwitch />
            {user ? (
              <>
                <NotificationBell />
                <Link href="/app/account" className="ms-1" aria-label="Account"><Avatar name={user.name} size={36} /></Link>
              </>
            ) : (
              <Link href={`/login?next=${encodeURIComponent(path)}`} className="ms-1 rounded-full bg-ink px-4 py-2 text-label text-white dark:bg-white dark:text-ink">{t("nav.signin")}</Link>
            )}
          </div>
        </div>
      </header>
      {children}
      {!path.startsWith("/app/book") && !path.startsWith("/app/track") && <TabBar items={nav.map((n) => ({ ...n, match: (p: string) => p === n.href }))} />}
    </div>
  );
}
