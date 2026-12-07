import type { LatLng } from "./geo";

export type Role = "customer" | "driver" | "admin";
export type VanSize = "S" | "M" | "L";
export type Mode = "now" | "scheduled" | "flexible";
export type Payment = "cash" | "card" | "wallet";

export type JobStatus =
  | "searching"
  | "no_driver"
  | "scheduled"
  | "open" // flexible job waiting for a route / chain
  | "assigned" // flexible / scheduled job matched to a driver, not started
  | "accepted"
  | "arriving"
  | "arrived"
  | "loading"
  | "in_transit"
  | "unloading"
  | "completed"
  | "cancelled";

export const ACTIVE_STATUSES: JobStatus[] = ["accepted", "arriving", "arrived", "loading", "in_transit", "unloading"];

export type Stop = LatLng & {
  label: string;
  area?: string;
  floor: number;
  lift: boolean;
  notes?: string;
};

export type ItemLine = { id: string; label: string; qty: number; m3: number };

export type PriceBreakdown = {
  base: number;
  distance: number;
  floors: number;
  helpers: number;
  extras: number;
  bookingFee: number;
  discount: number;
  discountLabel?: string;
  surge: number;
  total: number;
  driverNet: number;
  commission: number;
  distanceKm: number;
  durationMin: number;
};

export type Extra = { id: string; kind: "item" | "stop" | "waiting"; label: string; amount: number; status: "pending" | "approved" | "declined"; at: number };

export type StatusEntry = { status: JobStatus; at: number; note?: string };

export type Job = {
  id: string;
  code: string;
  customerId: string;
  driverId: string | null;
  mode: Mode;
  status: JobStatus;
  vanSize: VanSize;
  helpers: number;
  category: string;
  items: ItemLine[];
  photos: string[];
  pickup: Stop;
  dropoff: Stop;
  stops: Stop[];
  scheduledAt: number | null;
  windowStart: number | null;
  windowEnd: number | null;
  price: PriceBreakdown;
  total: number;
  payment: Payment;
  promo: string | null;
  statusLog: StatusEntry[];
  pin: string;
  proof: { pickup: string[]; dropoff: string[] };
  rating: number | null;
  ratingTags: string[];
  tip: number;
  driverRatingOfCustomer: number | null;
  offer: { driverId: string; expiresAt: number; declined: string[] } | null;
  chainId: string | null;
  routeId: string | null;
  shareToken: string;
  extras: Extra[];
  waitingStartedAt: number | null;
  cancelReason: string | null;
  volumeM3: number;
  intercity: boolean;
  createdAt: number;
  updatedAt: number;
  startPos: LatLng | null;
};

export type DriverDocs = Record<"identity" | "licence" | "registration" | "insurance" | "photos", { status: "todo" | "review" | "approved" | "rejected"; file?: string; reason?: string; expires?: string }>;

export type Driver = {
  userId: string;
  name: string;
  phone: string;
  avatar: string;
  rating: number;
  ratingCount: number;
  status: "pending" | "approved" | "rejected" | "suspended";
  vanSize: VanSize;
  vanModel: string;
  plate: string;
  vanColor: string;
  capacityM3: number;
  online: boolean;
  lat: number;
  lng: number;
  heading: number;
  home: LatLng & { label: string };
  jobsDone: number;
  acceptance: number;
  cashOwed: number;
  balance: number;
  docs: DriverDocs;
  sim: boolean;
  corridors: string[];
  intercity: boolean;
  createdAt: number;
};

export type User = {
  id: string;
  phone: string;
  name: string;
  role: Role;
  lang: "en" | "fr" | "ar";
  avatar: string;
  rating: number;
  ratingCount: number;
  company: string | null;
  savedPlaces: { label: string; place: Stop }[];
  wallet: number;
  createdAt: number;
};

export type RateCard = {
  base: number;
  perKm: number;
  perFloor: number;
  perHelper: number;
  waitPerMin: number;
  minimum: number;
};

export type Settings = {
  rateCards: Record<VanSize, RateCard>;
  commission: number; // 0.15
  bookingFee: number;
  surge: number;
  freeWaitMin: number;
  intercityKmFactor: number; // multiplier on per-km beyond 50 km
  flexDiscounts: { sameDay: number; twoDays: number; fiveDays: number };
  corridors: Record<string, number>; // "Annaba>Algiers": direction discount 0..0.2
  cashLimit: number;
  chainBonus: number;
};

export type PostedRoute = {
  id: string;
  driverId: string;
  from: Stop & { city: string };
  to: Stop & { city: string };
  departAt: number;
  freeM3: number;
  status: "open" | "full" | "done";
  createdAt: number;
};

export const VAN_SPECS: Record<VanSize, { m3: number; label: string; fits: string; kg: number; dims: string }> = {
  S: { m3: 3, label: "Small", fits: "Boxes, a fridge or a single sofa", kg: 600, dims: "1.8 × 1.2 × 1.2 m" },
  M: { m3: 6, label: "Medium", fits: "Studio flat or a sofa + 10 boxes", kg: 1100, dims: "2.6 × 1.6 × 1.5 m" },
  L: { m3: 12, label: "Large", fits: "1–2 bedroom flat or shop stock", kg: 1500, dims: "3.7 × 1.8 × 1.9 m" },
};

export const SIZE_RANK: Record<VanSize, number> = { S: 1, M: 2, L: 3 };

export const CATALOG: { id: string; label: string; m3: number; icon: string }[] = [
  { id: "box", label: "Box", m3: 0.08, icon: "package" },
  { id: "sofa", label: "Sofa", m3: 1.4, icon: "sofa" },
  { id: "bed", label: "Bed", m3: 1.6, icon: "bed-double" },
  { id: "mattress", label: "Mattress", m3: 0.6, icon: "bed-single" },
  { id: "fridge", label: "Fridge", m3: 0.9, icon: "refrigerator" },
  { id: "washer", label: "Washing machine", m3: 0.5, icon: "washing-machine" },
  { id: "wardrobe", label: "Wardrobe", m3: 1.8, icon: "door-closed" },
  { id: "table", label: "Table", m3: 0.7, icon: "table" },
  { id: "chair", label: "Chair", m3: 0.2, icon: "armchair" },
  { id: "tv", label: "TV", m3: 0.2, icon: "tv" },
  { id: "cooker", label: "Cooker", m3: 0.5, icon: "cooking-pot" },
  { id: "bike", label: "Bicycle", m3: 0.4, icon: "bike" },
];

export const QUICK_CATEGORIES: { id: string; label: string; m3: number; van: VanSize; helpers: number }[] = [
  { id: "boxes", label: "Few boxes", m3: 1, van: "S", helpers: 0 },
  { id: "item", label: "Single item", m3: 1.5, van: "S", helpers: 1 },
  { id: "studio", label: "Studio", m3: 5, van: "M", helpers: 1 },
  { id: "flat2", label: "1–2 rooms", m3: 10, van: "L", helpers: 2 },
  { id: "flat3", label: "3+ rooms", m3: 16, van: "L", helpers: 2 },
];

export function recommendVan(m3: number): VanSize {
  if (m3 <= VAN_SPECS.S.m3 * 0.9) return "S";
  if (m3 <= VAN_SPECS.M.m3 * 0.9) return "M";
  return "L";
}

export const STATUS_FLOW: JobStatus[] = ["accepted", "arriving", "arrived", "loading", "in_transit", "unloading", "completed"];
