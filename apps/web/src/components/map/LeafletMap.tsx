"use client";
import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, Polyline, CircleMarker, useMap, useMapEvents, Tooltip } from "react-leaflet";
import { curve, type LatLng } from "@/lib/geo";
import { useTheme } from "@/components/providers";

export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  kind: "pickup" | "dropoff" | "stop" | "van" | "user" | "city" | "dot" | "home";
  heading?: number;
  label?: string;
  tone?: "brand" | "ink" | "muted" | "success" | "danger" | "info";
  pulse?: boolean;
  onClick?: () => void;
};
export type MapRoute = { id: string; from: LatLng; to: LatLng; style?: "active" | "muted" | "dashed" | "chain" | "done"; color?: string; weight?: number };

export type LiveMapProps = {
  markers?: MapMarker[];
  routes?: MapRoute[];
  fit?: LatLng[];
  center?: LatLng;
  zoom?: number;
  padding?: [number, number, number, number]; // top, right, bottom, left
  onPick?: (p: LatLng) => void;
  heat?: [number, number][];
  pulseAt?: LatLng | null;
  className?: string;
  zoomControl?: boolean;
  interactive?: boolean;
};

const TONES = { brand: "var(--brand)", ink: "var(--ink)", muted: "#8a94a6", success: "var(--success)", danger: "var(--danger)", info: "var(--info)" };

function iconFor(m: MapMarker) {
  const tone = TONES[m.tone ?? "brand"];
  let html = "";
  let size: [number, number] = [24, 24];
  let anchor: [number, number] = [12, 12];
  if (m.kind === "van") {
    size = [44, 44];
    anchor = [22, 22];
    html = `<div style="position:relative;width:44px;height:44px">
      ${m.pulse ? `<span class="fg-pulse" style="position:absolute;inset:6px;border-radius:999px;background:${tone};opacity:.35"></span>` : ""}
      <div class="fg-van" style="position:absolute;inset:4px;border-radius:999px;background:white;box-shadow:0 4px 14px rgba(14,27,44,.28);display:flex;align-items:center;justify-content:center;transform:rotate(${(m.heading ?? 0) - 90}deg)">
        <svg width="26" height="26" viewBox="0 0 64 64"><path d="M6 18h30a4 4 0 0 1 4 4v4h8.5a4 4 0 0 1 3.3 1.8l5.6 8.3a4 4 0 0 1 .6 2.2V46a4 4 0 0 1-4 4h-2.4a7 7 0 0 1-13.2 0H25.6a7 7 0 0 1-13.2 0H10a4 4 0 0 1-4-4z" fill="${tone}"/><circle cx="19" cy="48" r="4" fill="white"/><circle cx="45" cy="48" r="4" fill="white"/></svg>
      </div></div>`;
  } else if (m.kind === "pickup" || m.kind === "dropoff" || m.kind === "stop" || m.kind === "home") {
    size = [36, 46];
    anchor = [18, 44];
    const fill = m.kind === "pickup" ? "var(--ink)" : m.kind === "home" ? "var(--success)" : "var(--brand)";
    const inner = m.kind === "pickup" ? `<circle cx="18" cy="17" r="5.5" fill="white"/>` : m.kind === "home" ? `<path d="M11 19l7-6 7 6v7h-4.5v-4.5h-5V26H11z" fill="white"/>` : `<rect x="12.5" y="11.5" width="11" height="11" rx="2" fill="white"/>`;
    html = `<svg width="36" height="46" viewBox="0 0 36 46" style="filter:drop-shadow(0 4px 6px rgba(14,27,44,.3))"><path d="M18 45c-1-4-14-14-14-27a14 14 0 0 1 28 0c0 13-13 23-14 27z" fill="${fill}" stroke="white" stroke-width="2.5"/>${inner}</svg>`;
  } else if (m.kind === "user") {
    size = [22, 22];
    anchor = [11, 11];
    html = `<div style="width:22px;height:22px;border-radius:999px;background:var(--info);border:3px solid white;box-shadow:0 0 0 6px color-mix(in srgb, var(--info) 25%, transparent)"></div>`;
  } else if (m.kind === "city") {
    size = [14, 14];
    anchor = [7, 7];
    html = `<div style="width:14px;height:14px;border-radius:999px;background:${tone};border:3px solid white;box-shadow:0 2px 6px rgba(14,27,44,.3)"></div>`;
  } else {
    size = [12, 12];
    anchor = [6, 6];
    html = `<div style="width:12px;height:12px;border-radius:999px;background:${tone};border:2px solid white;box-shadow:0 1px 4px rgba(14,27,44,.3)"></div>`;
  }
  return L.divIcon({ html, className: "fg-marker", iconSize: size, iconAnchor: anchor });
}

function FitBounds({ fit, padding }: { fit?: LatLng[]; padding?: LiveMapProps["padding"] }) {
  const map = useMap();
  const key = fit?.map((p) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`).join("|");
  useEffect(() => {
    if (!fit || fit.length === 0) return;
    const [t, r, b0, l] = padding ?? [60, 60, 60, 60];
    // Bottom padding large values mean "a bottom sheet covers the map": adapt to the device.
    const desktop = window.innerWidth >= 1024;
    const b = b0 >= 300 ? (desktop ? 60 : Math.round(window.innerHeight * 0.56)) : b0;
    if (fit.length === 1) map.flyTo([fit[0].lat, fit[0].lng], Math.max(map.getZoom(), 14), { duration: 0.8 });
    else map.flyToBounds(L.latLngBounds(fit.map((p) => [p.lat, p.lng])), { paddingTopLeft: [l, t], paddingBottomRight: [r, b], duration: 0.8, maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function Picker({ onPick }: { onPick?: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Resize() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

function AnimatedMarker({ m }: { m: MapMarker }) {
  const headingBucket = Math.round((m.heading ?? 0) / 10);
  const { kind, tone, pulse } = m;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const icon = useMemo(() => iconFor({ ...m, heading: headingBucket * 10 }), [kind, tone, pulse, headingBucket]);
  const ref = useRef<L.Marker>(null);
  return (
    <Marker ref={ref} position={[m.lat, m.lng]} icon={icon} eventHandlers={m.onClick ? { click: m.onClick } : undefined} keyboard={!!m.onClick}>
      {m.label && (
        <Tooltip direction="top" offset={[0, m.kind === "van" ? -18 : -40]} opacity={1}>
          {m.label}
        </Tooltip>
      )}
    </Marker>
  );
}

export default function LeafletMap({ markers = [], routes = [], fit, center, zoom = 12, padding, onPick, heat, pulseAt, className, zoomControl = false, interactive = true }: LiveMapProps) {
  const { resolved } = useTheme();
  const c = center ?? fit?.[0] ?? { lat: 36.7538, lng: 3.0588 };
  const tiles = resolved === "dark" ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
  return (
    <MapContainer
      center={[c.lat, c.lng]}
      zoom={zoom}
      zoomControl={zoomControl}
      className={className}
      style={{ width: "100%", height: "100%" }}
      attributionControl
      dragging={interactive}
      scrollWheelZoom={interactive}
      doubleClickZoom={interactive}
      touchZoom={interactive}
    >
      <TileLayer key={resolved} url={tiles} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>' subdomains="abcd" maxZoom={19} />
      <Resize />
      <FitBounds fit={fit} padding={padding} />
      <Picker onPick={onPick} />
      {heat?.map(([lat, lng], i) => (
        <CircleMarker key={i} center={[lat, lng]} radius={14} pathOptions={{ stroke: false, fillColor: "#ff6b1a", fillOpacity: 0.08 }} />
      ))}
      {routes.map((r) => {
        const pts = curve(r.from, r.to).map((p) => [p.lat, p.lng] as [number, number]);
        const color = r.color ?? (r.style === "muted" || r.style === "done" ? "#9aa4b5" : r.style === "chain" ? "#0fb5a2" : "#ff6b1a");
        return (
          <span key={r.id}>
            {r.style !== "dashed" && r.style !== "done" && <Polyline positions={pts} pathOptions={{ color: "white", weight: (r.weight ?? 5) + 4, opacity: 0.9, lineCap: "round" }} />}
            <Polyline
              positions={pts}
              pathOptions={{
                color,
                weight: r.weight ?? 5,
                opacity: r.style === "done" ? 0.7 : 1,
                lineCap: "round",
                dashArray: r.style === "dashed" || r.style === "done" ? "2 10" : r.style === "chain" ? "12 12" : undefined,
                className: r.style === "chain" || r.style === "dashed" ? "fg-route-anim" : undefined,
              }}
            />
          </span>
        );
      })}
      {pulseAt && <CircleMarker center={[pulseAt.lat, pulseAt.lng]} radius={10} pathOptions={{ color: "#ff6b1a", weight: 2, fillColor: "#ff6b1a", fillOpacity: 0.2, className: "fg-pulse" }} />}
      {markers.map((m) => (
        <AnimatedMarker key={m.id} m={m} />
      ))}
    </MapContainer>
  );
}
