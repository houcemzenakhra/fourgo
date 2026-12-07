"use client";
import dynamic from "next/dynamic";
import type { LiveMapProps } from "./LeafletMap";
export type { MapMarker, MapRoute, LiveMapProps } from "./LeafletMap";

const Inner = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <div className="size-full skeleton !rounded-none" />,
});

export function LiveMap(props: LiveMapProps) {
  return <Inner {...props} />;
}
