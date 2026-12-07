/**
 * Road routing: distance, duration and the line to draw on the map.
 *
 * ROUTING_PROVIDER=mapbox  Mapbox Directions (MAPBOX_TOKEN). Good coverage of Algerian roads.
 * ROUTING_PROVIDER=osrm    Any OSRM server (OSRM_URL, e.g. a self-hosted Algeria extract).
 * ROUTING_PROVIDER=estimate  No network: straight-line distance × road factor (the default, and the
 *                            automatic fallback when a provider times out, so booking never blocks).
 * Results are cached in Redis for 6 hours on coordinates rounded to ~100 m.
 */
import { driveMinutes, roadKm, type LatLng } from "@fourgo/core/geo";
import { cached } from "./redis";

export type Route = { km: number; minutes: number; line: [number, number][]; provider: string };

const round = (p: LatLng) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;

function estimate(points: LatLng[]): Route {
  let km = 0;
  for (let i = 0; i < points.length - 1; i++) km += roadKm(points[i], points[i + 1]);
  return { km: Math.round(km * 10) / 10, minutes: driveMinutes(km), line: points.map((p) => [p.lat, p.lng]), provider: "estimate" };
}

/** Decode a Google-style encoded polyline (precision 6 for Mapbox/OSRM polyline6). */
export function decodePolyline(str: string, precision = 6): [number, number][] {
  const factor = 10 ** precision;
  const out: [number, number][] = [];
  let lat = 0, lng = 0, i = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let result = 0, shift = 0, b: number;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d; else lng += d;
    }
    out.push([lat / factor, lng / factor]);
  }
  return out;
}

async function fromProvider(points: LatLng[]): Promise<Route> {
  const provider = process.env.ROUTING_PROVIDER ?? "estimate";
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
  let url: string;
  if (provider === "mapbox") {
    if (!process.env.MAPBOX_TOKEN) throw new Error("MAPBOX_TOKEN is not set");
    url = `https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?overview=simplified&geometries=polyline6&access_token=${process.env.MAPBOX_TOKEN}`;
  } else if (provider === "osrm") {
    url = `${(process.env.OSRM_URL ?? "").replace(/\/$/, "")}/route/v1/driving/${coords}?overview=simplified&geometries=polyline6`;
  } else return estimate(points);

  const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) throw new Error(`${provider} ${res.status}`);
  const json = (await res.json()) as { routes?: { distance: number; duration: number; geometry: string }[] };
  const r = json.routes?.[0];
  if (!r) throw new Error(`${provider}: no route`);
  // Loaded vans are slower than cars: +20% on provider durations.
  return { km: Math.round((r.distance / 1000) * 10) / 10, minutes: Math.round((r.duration / 60) * 1.2), line: decodePolyline(r.geometry), provider };
}

export async function route(points: LatLng[]): Promise<Route> {
  if (points.length < 2) return estimate(points);
  const key = `route:${process.env.ROUTING_PROVIDER ?? "estimate"}:${points.map(round).join("|")}`;
  try {
    return await cached(key, 6 * 3600, () => fromProvider(points));
  } catch (e) {
    console.warn("[routing] falling back to estimate:", (e as Error).message);
    return estimate(points);
  }
}
