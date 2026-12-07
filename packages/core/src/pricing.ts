import { cityOf, driveMinutes, roadKm, type LatLng } from "./geo";
import type { Mode, PriceBreakdown, Settings, Stop, VanSize } from "./types";
import { VAN_SPECS } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  rateCards: {
    S: { base: 1200, perKm: 60, perFloor: 300, perHelper: 1500, waitPerMin: 20, minimum: 1800 },
    M: { base: 1800, perKm: 80, perFloor: 400, perHelper: 1500, waitPerMin: 25, minimum: 2500 },
    L: { base: 2800, perKm: 110, perFloor: 500, perHelper: 1500, waitPerMin: 35, minimum: 4000 },
  },
  commission: 0.15,
  bookingFee: 100,
  surge: 1,
  freeWaitMin: 15,
  intercityKmFactor: 0.5,
  flexDiscounts: { sameDay: 0, twoDays: 0.1, fiveDays: 0.2 },
  corridors: {
    "Annaba>Algiers": 0.05,
    "Algiers>Annaba": 0.15,
    "Algiers>Oran": 0.05,
    "Oran>Algiers": 0.12,
    "Oran>Annaba": 0.2,
    "Annaba>Oran": 0.18,
    "Algiers>Constantine": 0.08,
    "Constantine>Algiers": 0.12,
    "Sétif>Algiers": 0.1,
    "Algiers>Sétif": 0.06,
  },
  cashLimit: 15000,
  chainBonus: 2000,
};

export type QuoteInput = {
  pickup: Stop | (LatLng & { floor?: number; lift?: boolean });
  dropoff: Stop | (LatLng & { floor?: number; lift?: boolean });
  stops?: (Stop | (LatLng & { floor?: number; lift?: boolean }))[];
  vanSize: VanSize;
  helpers: number;
  mode: Mode;
  windowDays?: number; // flexible window width
  shared?: boolean;
  volumeM3?: number;
  promo?: string | null;
  extras?: number;
  /** Measured road route from the routing provider. Without it, distance is estimated from straight-line km. */
  route?: { km: number; minutes: number } | null;
};

export const PROMOS: Record<string, { kind: "pct" | "flat"; value: number; cap?: number; label: string }> = {
  FOURGO10: { kind: "pct", value: 0.1, cap: 1000, label: "10% off" },
  WELCOME: { kind: "flat", value: 500, label: "500 DA off your first move" },
};

const r10 = (n: number) => Math.round(n / 10) * 10;

export function routeDistanceKm(points: LatLng[]) {
  let km = 0;
  for (let i = 0; i < points.length - 1; i++) km += roadKm(points[i], points[i + 1]);
  return Math.round(km * 10) / 10;
}

export function quote(input: QuoteInput, s: Settings): PriceBreakdown {
  const card = s.rateCards[input.vanSize];
  const pts = [input.pickup, ...(input.stops ?? []), input.dropoff];
  const km = input.route ? Math.round(input.route.km * 10) / 10 : routeDistanceKm(pts);
  const durationMin = input.route ? Math.round(input.route.minutes) : driveMinutes(km);

  const nearKm = Math.min(km, 50);
  const farKm = Math.max(0, km - 50);
  const distance = nearKm * card.perKm + farKm * card.perKm * s.intercityKmFactor;

  const floors = pts.reduce((acc, p) => acc + (p.lift ? 0 : Math.max(0, p.floor ?? 0)), 0) * card.perFloor;
  const helpers = input.helpers * card.perHelper;
  const extras = input.extras ?? 0;
  const raw = Math.max(card.minimum, card.base + distance + floors + helpers + extras) * s.surge;

  let discountPct = 0;
  const labels: string[] = [];
  if (input.mode === "flexible") {
    const w = input.windowDays ?? 0;
    const dw = w >= 3 ? s.flexDiscounts.fiveDays : w >= 1 ? s.flexDiscounts.twoDays : s.flexDiscounts.sameDay;
    if (dw > 0) labels.push(`Flexible ${Math.round(dw * 100)}%`);
    discountPct += dw;
    const key = `${cityOf(input.pickup)}>${cityOf(input.dropoff)}`;
    const dd = km > 60 ? (s.corridors[key] ?? 0) : 0;
    if (dd > 0) labels.push(`Return-trip ${Math.round(dd * 100)}%`);
    discountPct += dd;
  }
  let fare = raw * (1 - Math.min(0.4, discountPct));
  if (input.shared && input.volumeM3) {
    const share = Math.max(0.3, Math.min(1, input.volumeM3 / VAN_SPECS[input.vanSize].m3));
    fare *= share;
    labels.push(`Shared van ${Math.round(share * 100)}%`);
  }

  let promoOff = 0;
  const promo = input.promo ? PROMOS[input.promo.toUpperCase()] : undefined;
  if (promo) {
    promoOff = promo.kind === "pct" ? Math.min(promo.cap ?? Infinity, fare * promo.value) : promo.value;
    labels.push(promo.label);
  }

  fare = r10(fare);
  const commission = r10(fare * s.commission);
  const total = Math.max(0, r10(fare + s.bookingFee - promoOff));
  return {
    base: r10(card.base),
    distance: r10(distance),
    floors: r10(floors),
    helpers: r10(helpers),
    extras: r10(extras),
    bookingFee: s.bookingFee,
    discount: r10(raw - fare + promoOff),
    discountLabel: labels.join(" · ") || undefined,
    surge: s.surge,
    total,
    driverNet: fare - commission,
    commission,
    distanceKm: km,
    durationMin,
  };
}

export function formatDA(n: number) {
  return `${Math.round(n).toLocaleString("fr-DZ").replace(/ | /g, " ")} DA`;
}
