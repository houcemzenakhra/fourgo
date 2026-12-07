"use client";
import dynamic from "next/dynamic";
export const Hero3D = dynamic(() => import("./HeroScene"), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse rounded-full bg-brand-soft/60" />,
});
