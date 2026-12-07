"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Briefcase, CalendarRange, Map, Wallet } from "lucide-react";
import { TabBar } from "@/components/chrome";
import { Spinner } from "@/components/ui";
import { useI18n } from "@/components/providers";
import { useMe } from "@/lib/client";

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const { user, driver, loading } = useMe();
  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(`/login?role=driver&next=${encodeURIComponent(path)}`);
    else if (user.role !== "driver") router.replace(user.role === "admin" ? "/admin" : "/app");
    else if (driver && driver.status !== "approved" && !path.startsWith("/driver/onboarding") && !path.startsWith("/driver/account")) router.replace("/driver/onboarding");
  }, [loading, user, driver, path, router]);
  if (loading || !user || user.role !== "driver") return <div className="flex h-dvh items-center justify-center"><Spinner className="size-8" /></div>;
  const approved = driver?.status === "approved";
  return (
    <div className="min-h-dvh pb-20 lg:pb-0">
      {children}
      {approved && (
        <TabBar
          items={[
            { href: "/driver", label: t("nav.home"), icon: <Map className="size-5" /> },
            { href: "/driver/board", label: t("nav.jobs"), icon: <Briefcase className="size-5" /> },
            { href: "/driver/plan", label: t("nav.plan").split(" ")[0], icon: <CalendarRange className="size-5" /> },
            { href: "/driver/earnings", label: t("nav.earnings"), icon: <Wallet className="size-5" /> },
          ]}
        />
      )}
    </div>
  );
}
