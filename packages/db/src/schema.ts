/**
 * Fourgo database schema — Postgres 16 + PostGIS (Neon in production).
 *
 * Conventions
 * - ids are prefixed text ids (u_, j_, m_…) so they are readable in logs and URLs.
 * - times are epoch milliseconds in bigint columns; the apps work in ms everywhere.
 * - nested value objects that are always read with their parent (price breakdown, status log,
 *   stops, proof photos) are jsonb; anything we filter or join on is a real column.
 * - positions we search by distance are PostGIS points (SRID 4326, x = lng, y = lat) with GiST indexes.
 */
import { sql } from "drizzle-orm";
import {
  boolean, check, customType, index, integer, jsonb, pgTable, real, text, uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  DriverDocs, Extra, ItemLine, Job, PriceBreakdown, Settings, StatusEntry, Stop,
} from "@fourgo/core/types";
import type { LatLng } from "@fourgo/core/geo";

/** Epoch milliseconds (bigint). Rounds on write so computed times like `now - 1.5 * DAY` are always valid. */
const ms = customType<{ data: number; driverData: string | number }>({
  dataType: () => "bigint",
  toDriver: (v) => Math.round(v),
  fromDriver: (v) => Number(v),
});
/** PostGIS point in WGS84 (SRID 4326). Written as EWKT, read back from hex EWKB. */
const point = customType<{ data: { x: number; y: number }; driverData: string }>({
  dataType: () => "geometry(Point,4326)",
  toDriver: (v) => `SRID=4326;POINT(${v.x} ${v.y})`,
  fromDriver: (hex) => {
    // EWKB little-endian point: 1 byte order, 4 type (with SRID flag), 4 SRID, 8 x, 8 y
    const b = Buffer.from(hex, "hex");
    const le = b[0] === 1;
    const type = le ? b.readUInt32LE(1) : b.readUInt32BE(1);
    const off = type & 0x20000000 ? 9 : 5;
    return le ? { x: b.readDoubleLE(off), y: b.readDoubleLE(off + 8) } : { x: b.readDoubleBE(off), y: b.readDoubleBE(off + 8) };
  },
});

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    phone: text("phone").notNull(),
    name: text("name").notNull(),
    role: text("role", { enum: ["customer", "driver", "admin"] }).notNull(),
    lang: text("lang", { enum: ["en", "fr", "ar"] }).notNull().default("en"),
    avatar: text("avatar").notNull().default(""),
    rating: real("rating").notNull().default(5),
    ratingCount: integer("rating_count").notNull().default(0),
    company: text("company"),
    savedPlaces: jsonb("saved_places").$type<{ label: string; place: Stop }[]>().notNull().default([]),
    wallet: integer("wallet").notNull().default(0),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [uniqueIndex("users_phone_key").on(t.phone), index("users_role_idx").on(t.role)],
);

/** Opaque session tokens. Only the SHA-256 of the token is stored. Used by the web cookie and the app bearer token. */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    client: text("client", { enum: ["web", "driver_app", "customer_app"] }).notNull(),
    userAgent: text("user_agent"),
    createdAt: ms("created_at").notNull(),
    lastSeenAt: ms("last_seen_at").notNull(),
    expiresAt: ms("expires_at").notNull(),
    revokedAt: ms("revoked_at"),
  },
  (t) => [uniqueIndex("sessions_token_key").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

export const drivers = pgTable(
  "drivers",
  {
    userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["pending", "approved", "rejected", "suspended"] }).notNull(),
    vanSize: text("van_size", { enum: ["S", "M", "L"] }).notNull(),
    vanModel: text("van_model").notNull(),
    plate: text("plate").notNull(),
    vanColor: text("van_color").notNull(),
    capacityM3: real("capacity_m3").notNull(),
    online: boolean("online").notNull().default(false),
    location: point("location").notNull(),
    heading: real("heading").notNull().default(0),
    locationAt: ms("location_at").notNull().default(0),
    home: jsonb("home").$type<LatLng & { label: string }>().notNull(),
    jobsDone: integer("jobs_done").notNull().default(0),
    acceptance: real("acceptance").notNull().default(0.95),
    cashOwed: integer("cash_owed").notNull().default(0),
    balance: integer("balance").notNull().default(0),
    docs: jsonb("docs").$type<DriverDocs>().notNull(),
    sim: boolean("sim").notNull().default(false),
    corridors: jsonb("corridors").$type<string[]>().notNull().default([]),
    intercity: boolean("intercity").notNull().default(false),
    pushToken: text("push_token"),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [
    index("drivers_location_gist").using("gist", t.location),
    index("drivers_dispatch_idx").on(t.status, t.online),
    check("drivers_balance_nonneg", sql`${t.cashOwed} >= 0`),
  ],
);

export const jobs = pgTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    customerId: text("customer_id").notNull().references(() => users.id),
    driverId: text("driver_id").references(() => users.id),
    mode: text("mode", { enum: ["now", "scheduled", "flexible"] }).notNull(),
    status: text("status").$type<Job["status"]>().notNull(),
    vanSize: text("van_size", { enum: ["S", "M", "L"] }).notNull(),
    helpers: integer("helpers").notNull(),
    category: text("category").notNull(),
    items: jsonb("items").$type<ItemLine[]>().notNull(),
    photos: jsonb("photos").$type<string[]>().notNull(),
    pickup: jsonb("pickup").$type<Stop>().notNull(),
    dropoff: jsonb("dropoff").$type<Stop>().notNull(),
    pickupPoint: point("pickup_point").notNull(),
    dropoffPoint: point("dropoff_point").notNull(),
    stops: jsonb("stops").$type<Stop[]>().notNull(),
    scheduledAt: ms("scheduled_at"),
    windowStart: ms("window_start"),
    windowEnd: ms("window_end"),
    price: jsonb("price").$type<PriceBreakdown>().notNull(),
    total: integer("total").notNull(),
    payment: text("payment", { enum: ["cash", "card", "wallet"] }).notNull(),
    paymentStatus: text("payment_status", { enum: ["not_required", "pending", "paid", "failed", "refunded"] }).notNull().default("not_required"),
    promo: text("promo"),
    statusLog: jsonb("status_log").$type<StatusEntry[]>().notNull(),
    pin: text("pin").notNull(),
    proof: jsonb("proof").$type<{ pickup: string[]; dropoff: string[] }>().notNull(),
    rating: integer("rating"),
    ratingTags: jsonb("rating_tags").$type<string[]>().notNull().default([]),
    tip: integer("tip").notNull().default(0),
    driverRatingOfCustomer: integer("driver_rating_of_customer"),
    offer: jsonb("offer").$type<Job["offer"]>(),
    offerDriverId: text("offer_driver_id"),
    chainId: text("chain_id"),
    routeId: text("route_id"),
    shareToken: text("share_token").notNull(),
    extras: jsonb("extras").$type<Extra[]>().notNull().default([]),
    waitingStartedAt: ms("waiting_started_at"),
    cancelReason: text("cancel_reason"),
    volumeM3: real("volume_m3").notNull().default(0),
    intercity: boolean("intercity").notNull().default(false),
    startPos: jsonb("start_pos").$type<LatLng>(),
    /** Optimistic concurrency: every write bumps it and checks the value it read. */
    version: integer("version").notNull().default(1),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
  },
  (t) => [
    index("jobs_customer_idx").on(t.customerId, t.createdAt),
    index("jobs_driver_idx").on(t.driverId, t.status),
    index("jobs_status_idx").on(t.status),
    index("jobs_offer_driver_idx").on(t.offerDriverId),
    uniqueIndex("jobs_share_key").on(t.shareToken),
    uniqueIndex("jobs_code_key").on(t.code),
    index("jobs_pickup_gist").using("gist", t.pickupPoint),
    index("jobs_dropoff_gist").using("gist", t.dropoffPoint),
    /** Postgres enforces "one active job per driver", so two concurrent accepts can never both win. */
    uniqueIndex("jobs_one_active_per_driver")
      .on(t.driverId)
      .where(sql`${t.status} in ('accepted','arriving','arrived','loading','in_transit','unloading')`),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    senderId: text("sender_id").notNull(),
    body: text("body").notNull(),
    image: text("image"),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [index("messages_job_idx").on(t.jobId, t.createdAt)],
);

export const routes = pgTable(
  "routes",
  {
    id: text("id").primaryKey(),
    driverId: text("driver_id").notNull().references(() => users.id),
    fromStop: jsonb("from_stop").$type<Stop & { city: string }>().notNull(),
    toStop: jsonb("to_stop").$type<Stop & { city: string }>().notNull(),
    fromPoint: point("from_point").notNull(),
    toPoint: point("to_point").notNull(),
    departAt: ms("depart_at").notNull(),
    freeM3: real("free_m3").notNull(),
    status: text("status", { enum: ["open", "full", "done"] }).notNull(),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [index("routes_status_idx").on(t.status, t.departAt), index("routes_from_gist").using("gist", t.fromPoint)],
);

export const disputes = pgTable("disputes", {
  id: text("id").primaryKey(),
  jobId: text("job_id").notNull().references(() => jobs.id),
  userId: text("user_id").notNull().references(() => users.id),
  kind: text("kind").notNull(),
  body: text("body").notNull(),
  photos: jsonb("photos").$type<string[]>().notNull().default([]),
  status: text("status", { enum: ["open", "investigating", "resolved", "rejected"] }).notNull(),
  resolution: text("resolution"),
  amount: integer("amount").notNull().default(0),
  createdAt: ms("created_at").notNull(),
  updatedAt: ms("updated_at").notNull(),
});

export const payouts = pgTable("payouts", {
  id: text("id").primaryKey(),
  driverId: text("driver_id").notNull().references(() => users.id),
  amount: integer("amount").notNull(),
  method: text("method").notNull(),
  status: text("status").notNull(),
  createdAt: ms("created_at").notNull(),
});

/** Online payments (CIB / Edahabia through Chargily Pay). One row per checkout attempt. */
export const payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    purpose: text("purpose", { enum: ["job", "topup"] }).notNull(),
    jobId: text("job_id").references(() => jobs.id),
    userId: text("user_id").notNull().references(() => users.id),
    provider: text("provider").notNull(),
    providerRef: text("provider_ref"),
    method: text("method").notNull(),
    amount: integer("amount").notNull(),
    status: text("status", { enum: ["pending", "paid", "failed", "canceled", "refunded"] }).notNull(),
    checkoutUrl: text("checkout_url"),
    raw: jsonb("raw"),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
  },
  (t) => [index("payments_job_idx").on(t.jobId), uniqueIndex("payments_provider_ref_key").on(t.provider, t.providerRef)],
);

/** Webhook deliveries already processed, so a retried delivery is a no-op. */
export const webhookEvents = pgTable("webhook_events", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  receivedAt: ms("received_at").notNull(),
});

export const incidents = pgTable("incidents", {
  id: text("id").primaryKey(),
  jobId: text("job_id"),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(),
  lat: real("lat"),
  lng: real("lng"),
  status: text("status").notNull(),
  createdAt: ms("created_at").notNull(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Partial<Settings>>().notNull(),
});

export const audit = pgTable(
  "audit",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id").notNull(),
    action: text("action").notNull(),
    target: text("target").notNull(),
    detail: jsonb("detail").notNull(),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    read: boolean("read").notNull().default(false),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);
