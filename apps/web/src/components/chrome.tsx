"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Globe, Moon, Sun, Monitor, Check } from "lucide-react";
import { useI18n, useTheme } from "./providers";
import { cn } from "./ui";
import type { Lang } from "@/lib/i18n/dict";
import { call, relTime } from "@/lib/client";

export function LangSwitch({ compact }: { compact?: boolean }) {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const opts: { v: Lang; label: string; short: string }[] = [
    { v: "en", label: "English", short: "EN" },
    { v: "fr", label: "Français", short: "FR" },
    { v: "ar", label: "العربية", short: "ع" },
  ];
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label="Language" className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-label text-fg-2 hover:bg-surface-1 hover:text-fg">
        <Globe className="size-4" />
        {!compact && opts.find((o) => o.v === lang)?.short}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-[900]" onClick={() => setOpen(false)} />
            <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className="absolute end-0 z-[901] mt-2 w-40 overflow-hidden rounded-[14px] border border-line bg-surface-0 p-1 shadow-modal">
              {opts.map((o) => (
                <button key={o.v} onClick={() => { setLang(o.v); setOpen(false); }} className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-body-m hover:bg-surface-1">
                  {o.label}
                  {lang === o.v && <Check className="size-4 text-accent-ink" />}
                </button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <button onClick={() => setTheme(next)} aria-label={`Theme: ${theme}`} title={`Theme: ${theme}`} className="inline-flex size-10 items-center justify-center rounded-full text-fg-2 hover:bg-surface-1 hover:text-fg">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.18 }}>
          <Icon className="size-[18px]" />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

type Notif = { id: string; title: string; body: string; link: string | null; read: boolean; createdAt: number };
export function NotificationBell() {
  const { data, mutate } = useSWR<{ notifications: Notif[] }>("/api/notifications", { refreshInterval: 60000 });
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { lang } = useI18n();
  const unread = data?.notifications.filter((n) => !n.read).length ?? 0;
  const prev = useRef(0);
  useEffect(() => {
    if (!data) return;
    const newest = data.notifications.find((n) => !n.read);
    if (unread > prev.current && newest && typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      new Notification(newest.title, { body: newest.body, icon: "/pwa-icon/192" });
    }
    prev.current = unread;
  }, [data, unread]);
  return (
    <div className="relative">
      <button
        onClick={() => {
          setOpen((o) => !o);
          if (!open && unread) call("/api/notifications", { method: "POST" }).then(() => mutate());
          if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission();
        }}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className="relative inline-flex size-10 items-center justify-center rounded-full text-fg-2 hover:bg-surface-1 hover:text-fg"
      >
        <Bell className="size-[19px]" />
        <AnimatePresence>
          {unread > 0 && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute end-1.5 top-1.5 flex min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-4 text-ink">
              {unread}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-[900]" onClick={() => setOpen(false)} />
            <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className="absolute end-0 z-[901] mt-2 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-[16px] border border-line bg-surface-0 shadow-modal">
              <div className="border-b border-line px-4 py-3 text-label">Notifications</div>
              <div className="max-h-96 overflow-y-auto">
                {data?.notifications.length ? (
                  data.notifications.map((n) => (
                    <button key={n.id} onClick={() => { setOpen(false); if (n.link) router.push(n.link); }} className="flex w-full gap-3 border-b border-line px-4 py-3 text-start last:border-0 hover:bg-surface-1">
                      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand")} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-label">{n.title}</span>
                        <span className="block text-caption font-normal text-fg-2">{n.body}</span>
                        <span className="mt-1 block text-caption text-fg-3">{relTime(n.createdAt, lang)}</span>
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-4 py-8 text-center text-body-m text-fg-3">You&apos;re all caught up</p>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export function TabBar({ items }: { items: { href: string; label: string; icon: React.ReactNode; match?: (p: string) => boolean }[] }) {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-[700] border-t border-line bg-surface-0/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Main">
      <div className="mx-auto flex max-w-lg">
        {items.map((it) => {
          const active = it.match ? it.match(path) : path === it.href;
          return (
            <Link key={it.href} href={it.href} className={cn("relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-caption", active ? "text-accent-ink" : "text-fg-3")}>
              {active && <motion.span layoutId="tab-dot" className="absolute top-0 h-0.5 w-10 rounded-full bg-brand" />}
              {it.icon}
              {it.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
