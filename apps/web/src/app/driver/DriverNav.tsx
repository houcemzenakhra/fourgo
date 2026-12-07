"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark, cn } from "@/components/ui";
import { NotificationBell, LangSwitch, ThemeSwitch } from "@/components/chrome";
import { useI18n } from "@/components/providers";
import { UserRound } from "lucide-react";

/** Desktop top navigation for the driver app (tab bar handles mobile). */
export function DriverNav({ floating }: { floating?: boolean }) {
  const { t } = useI18n();
  const path = usePathname();
  const items = [
    { href: "/driver", label: t("nav.home") },
    { href: "/driver/board", label: t("nav.jobs") },
    { href: "/driver/plan", label: t("nav.plan") },
    { href: "/driver/earnings", label: t("nav.earnings") },
  ];
  return (
    <header className={cn("z-[800] hidden lg:block", floating ? "fixed end-4 top-4" : "sticky top-0 border-b border-line bg-surface-0/90 backdrop-blur")}>
      <div className={cn("flex items-center gap-2", floating ? "rounded-full border border-line bg-surface-0/95 p-1 ps-4 shadow-card" : "mx-auto h-16 max-w-6xl justify-between px-6")}>
        {!floating && <Link href="/driver"><Wordmark /></Link>}
        <nav className="flex gap-1">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={cn("rounded-full px-3 py-2 text-label", path === i.href ? "bg-brand-soft text-accent-ink" : "text-fg-2 hover:text-fg")}>{i.label}</Link>
          ))}
        </nav>
        <div className="flex items-center">
          <LangSwitch compact />
          <ThemeSwitch />
          <NotificationBell />
          <Link href="/driver/account" aria-label="Account" className="inline-flex size-10 items-center justify-center rounded-full text-fg-2 hover:bg-surface-1"><UserRound className="size-[19px]" /></Link>
        </div>
      </div>
    </header>
  );
}
