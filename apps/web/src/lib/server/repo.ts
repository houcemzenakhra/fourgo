import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import {
  audit as auditT, db, disputes as disputesT, drivers as driversT, incidents, jobs as jobsT, messages as messagesT,
  notifications as notificationsT, payouts, routes as routesT, settings as settingsT, uid, users as usersT, xy, type Tx,
} from "@fourgo/db";
import type { Driver, Job, PostedRoute, Settings, User } from "@fourgo/core/types";
import { DEFAULT_SETTINGS } from "@fourgo/core/pricing";
import { publish } from "./live";

export { uid };
export class ConflictError extends Error {}

/* ---------- users ---------- */
type UserRow = typeof usersT.$inferSelect;
const mapUser = (r: UserRow): User => ({
  id: r.id, phone: r.phone, name: r.name, role: r.role, lang: r.lang, avatar: r.avatar, rating: r.rating,
  ratingCount: r.ratingCount, company: r.company, savedPlaces: r.savedPlaces, wallet: r.wallet, createdAt: r.createdAt,
});
export async function getUser(id: string, t: Tx = db()) {
  const [r] = await t.select().from(usersT).where(eq(usersT.id, id));
  return r ? mapUser(r) : null;
}
export async function getUserByPhone(phone: string) {
  const [r] = await db().select().from(usersT).where(eq(usersT.phone, phone));
  return r ? mapUser(r) : null;
}
export async function createUser(u: Pick<User, "phone" | "name" | "role"> & Partial<User>, t: Tx = db()) {
  const row = {
    id: u.id ?? uid("u_"), phone: u.phone, name: u.name, role: u.role, lang: u.lang ?? "en", avatar: u.avatar ?? "",
    rating: u.rating ?? 5, ratingCount: u.ratingCount ?? 0, company: u.company ?? null, savedPlaces: u.savedPlaces ?? [],
    wallet: u.wallet ?? 0, createdAt: u.createdAt ?? Date.now(),
  };
  await t.insert(usersT).values(row);
  return mapUser(row as UserRow);
}
export async function updateUser(id: string, p: Partial<User>, t: Tx = db()) {
  const { id: _i, phone: _p, role: _r, createdAt: _c, ...rest } = p;
  if (Object.keys(rest).length) await t.update(usersT).set(rest).where(eq(usersT.id, id));
  return getUser(id, t);
}
/** Atomic increments for money: never read-modify-write a balance. */
export async function addToWallet(userId: string, delta: number, t: Tx = db()) {
  await t.update(usersT).set({ wallet: sql`greatest(0, ${usersT.wallet} + ${delta})` }).where(eq(usersT.id, userId));
}
export async function applyRating(userId: string, rating: number, t: Tx = db()) {
  await t.update(usersT).set({
    rating: sql`round(((${usersT.rating} * ${usersT.ratingCount} + ${rating}) / (${usersT.ratingCount} + 1))::numeric, 2)`,
    ratingCount: sql`${usersT.ratingCount} + 1`,
  }).where(eq(usersT.id, userId));
}
export async function listUsers(role?: User["role"]) {
  const q = db().select().from(usersT).orderBy(desc(usersT.createdAt));
  return (role ? await q.where(eq(usersT.role, role)) : await q).map(mapUser);
}

/* ---------- drivers ---------- */
const driverCols = {
  d: driversT,
  name: usersT.name, phone: usersT.phone, avatar: usersT.avatar, rating: usersT.rating, ratingCount: usersT.ratingCount,
};
type DriverJoin = { d: typeof driversT.$inferSelect; name: string; phone: string; avatar: string; rating: number; ratingCount: number };
const mapDriver = ({ d, ...u }: DriverJoin): Driver => ({
  userId: d.userId, name: u.name, phone: u.phone, avatar: u.avatar, rating: u.rating, ratingCount: u.ratingCount,
  status: d.status, vanSize: d.vanSize, vanModel: d.vanModel, plate: d.plate, vanColor: d.vanColor, capacityM3: d.capacityM3,
  online: d.online, lat: d.location.y, lng: d.location.x, heading: d.heading, home: d.home, jobsDone: d.jobsDone,
  acceptance: d.acceptance, cashOwed: d.cashOwed, balance: d.balance, docs: d.docs, sim: d.sim, corridors: d.corridors,
  intercity: d.intercity, createdAt: d.createdAt,
});
const driverQuery = (t: Tx) => t.select(driverCols).from(driversT).innerJoin(usersT, eq(usersT.id, driversT.userId));

export async function getDriver(userId: string, t: Tx = db()) {
  const [r] = await driverQuery(t).where(eq(driversT.userId, userId));
  return r ? mapDriver(r) : null;
}
export async function listDrivers(where?: SQL) {
  return (await (where ? driverQuery(db()).where(where) : driverQuery(db()))).map(mapDriver);
}
export async function insertDriver(d: Omit<Driver, "name" | "phone" | "avatar" | "rating" | "ratingCount">, t: Tx = db()) {
  const { userId, lat, lng, ...rest } = d;
  await t.insert(driversT).values({ userId, ...rest, location: xy({ lat, lng }), locationAt: Date.now() });
}
export async function updateDriver(userId: string, p: Partial<Driver>, t: Tx = db()) {
  const { userId: _u, name: _n, phone: _p, avatar: _a, rating: _r, ratingCount: _rc, createdAt: _c, lat, lng, ...rest } = p;
  const set: Record<string, unknown> = { ...rest };
  if (lat !== undefined && lng !== undefined) { set.location = xy({ lat, lng }); set.locationAt = Date.now(); }
  if (Object.keys(set).length) await t.update(driversT).set(set).where(eq(driversT.userId, userId));
  return getDriver(userId, t);
}
export async function adjustDriverMoney(userId: string, delta: { balance?: number; cashOwed?: number; jobsDone?: number }, t: Tx = db()) {
  await t.update(driversT).set({
    ...(delta.balance ? { balance: sql`${driversT.balance} + ${delta.balance}` } : {}),
    ...(delta.cashOwed ? { cashOwed: sql`greatest(0, ${driversT.cashOwed} + ${delta.cashOwed})` } : {}),
    ...(delta.jobsDone ? { jobsDone: sql`${driversT.jobsDone} + ${delta.jobsDone}` } : {}),
  }).where(eq(driversT.userId, userId));
}

/**
 * Dispatch candidates: approved, online, recent GPS, big enough van, not on an active job, not already declined.
 * PostGIS does the distance filter and ordering on the GiST index.
 */
export async function nearestFreeDrivers(opts: {
  at: { lat: number; lng: number }; radiusKm: number; minSize: Driver["vanSize"]; exclude: string[]; cashLimit: number; limit?: number; staleAfterMs: number;
}) {
  const p = sql`ST_SetSRID(ST_MakePoint(${opts.at.lng}, ${opts.at.lat}), 4326)`;
  const sizes = (["S", "M", "L"] as const).slice(["S", "M", "L"].indexOf(opts.minSize));
  const rows = await db()
    .select({ ...driverCols, km: sql<number>`ST_Distance(${driversT.location}::geography, ${p}::geography) / 1000` })
    .from(driversT)
    .innerJoin(usersT, eq(usersT.id, driversT.userId))
    .where(and(
      eq(driversT.status, "approved"),
      eq(driversT.online, true),
      inArray(driversT.vanSize, [...sizes]),
      sql`${driversT.locationAt} > ${Date.now() - opts.staleAfterMs}`,
      sql`ST_DWithin(${driversT.location}::geography, ${p}::geography, ${opts.radiusKm * 1000})`,
      opts.exclude.length ? sql`${driversT.userId} not in (${sql.join(opts.exclude.map((e) => sql`${e}`), sql`, `)})` : undefined,
      sql`not exists (select 1 from jobs j where j.driver_id = ${driversT.userId} and j.status in ('accepted','arriving','arrived','loading','in_transit','unloading'))`,
      sql`not exists (select 1 from jobs j where j.offer_driver_id = ${driversT.userId} and j.status = 'searching')`,
    ))
    .orderBy(sql`${driversT.location} <-> ${p}`)
    .limit(opts.limit ?? 10);
  return rows.map(({ km, ...r }) => ({ d: mapDriver(r), km: Number(km), cashOk: r.d.cashOwed < opts.cashLimit }));
}

/* ---------- jobs ---------- */
type JobRow = typeof jobsT.$inferSelect;
export type StoredJob = Job & { version: number; paymentStatus: JobRow["paymentStatus"] };
const mapJob = (r: JobRow): StoredJob => {
  const { pickupPoint: _p, dropoffPoint: _d, offerDriverId: _o, ...j } = r;
  return j as StoredJob;
};
export async function getJob(id: string, t: Tx = db()) {
  const [r] = await t.select().from(jobsT).where(eq(jobsT.id, id));
  return r ? mapJob(r) : null;
}
/** Row lock for the duration of a transaction: serialises dispatch / accept on one job. */
export async function lockJob(id: string, t: Tx) {
  const [r] = await t.select().from(jobsT).where(eq(jobsT.id, id)).for("update");
  return r ? mapJob(r) : null;
}
export async function getJobByShare(token: string) {
  const [r] = await db().select().from(jobsT).where(eq(jobsT.shareToken, token));
  return r ? mapJob(r) : null;
}
export async function listJobs(where?: SQL, opts: { order?: "new" | "old" | "scheduled"; limit?: number } = {}) {
  const order = opts.order === "old" ? asc(jobsT.createdAt) : opts.order === "scheduled" ? asc(jobsT.scheduledAt) : desc(jobsT.createdAt);
  const q = db().select().from(jobsT).where(where).orderBy(order);
  return (await (opts.limit ? q.limit(opts.limit) : q)).map(mapJob);
}
const jobWrite = (j: Job) => {
  const { version: _v, paymentStatus: _ps, ...rest } = j as StoredJob;
  return { ...rest, pickupPoint: xy(j.pickup), dropoffPoint: xy(j.dropoff), offerDriverId: j.offer?.driverId || null };
};
export async function insertJob(j: Job, t: Tx = db()) {
  await t.insert(jobsT).values({ ...jobWrite(j), version: 1, paymentStatus: j.payment === "card" ? "pending" : "not_required" });
  return { ...j, version: 1 } as StoredJob;
}
/**
 * Save with optimistic concurrency. Throws ConflictError when someone else saved the job since it was read,
 * and publishes job.updated so every open screen refreshes.
 */
export async function saveJob(j: Job, t: Tx = db()) {
  const cur = (j as StoredJob).version ?? 1;
  j.updatedAt = Date.now();
  const res = await t.update(jobsT).set({ ...jobWrite(j), version: cur + 1 }).where(and(eq(jobsT.id, j.id), eq(jobsT.version, cur))).returning({ id: jobsT.id });
  if (!res.length) throw new ConflictError("This job changed while you were looking at it. Refresh and try again.");
  (j as StoredJob).version = cur + 1;
  await publish(`job:${j.id}`, { type: "job.updated", jobId: j.id, status: j.status, at: j.updatedAt });
  if (j.driverId) await publish(`driver:${j.driverId}`, { type: "job.updated", jobId: j.id, status: j.status, at: j.updatedAt });
  await publish("ops", { type: "job.updated", jobId: j.id, status: j.status, at: j.updatedAt });
  return j as StoredJob;
}
export async function setPaymentStatus(jobId: string, status: JobRow["paymentStatus"], t: Tx = db()) {
  await t.update(jobsT).set({ paymentStatus: status, version: sql`${jobsT.version} + 1` }).where(eq(jobsT.id, jobId));
}

/* ---------- messages ---------- */
export type Message = { id: string; jobId: string; senderId: string; body: string; image: string | null; createdAt: number };
export async function listMessages(jobId: string): Promise<Message[]> {
  return db().select().from(messagesT).where(eq(messagesT.jobId, jobId)).orderBy(asc(messagesT.createdAt));
}
export async function addMessage(jobId: string, senderId: string, body: string, image?: string | null, at = Date.now(), t: Tx = db()) {
  const id = uid("m_");
  await t.insert(messagesT).values({ id, jobId, senderId, body, image: image ?? null, createdAt: at });
  await publish(`job:${jobId}`, { type: "job.message", jobId, id, senderId, body, image: image ?? null, at });
  return id;
}

/* ---------- posted routes ---------- */
type RouteRow = typeof routesT.$inferSelect;
const mapRoute = (r: RouteRow): PostedRoute => ({
  id: r.id, driverId: r.driverId, from: r.fromStop, to: r.toStop, departAt: r.departAt, freeM3: r.freeM3, status: r.status, createdAt: r.createdAt,
});
export async function listRoutes(where?: SQL) {
  return (await db().select().from(routesT).where(where).orderBy(asc(routesT.departAt))).map(mapRoute);
}
export async function getRoute(id: string, t: Tx = db()) {
  const [r] = await t.select().from(routesT).where(eq(routesT.id, id));
  return r ? mapRoute(r) : null;
}
export async function insertRoute(r: PostedRoute, t: Tx = db()) {
  await t.insert(routesT).values({
    id: r.id, driverId: r.driverId, fromStop: r.from, toStop: r.to, fromPoint: xy(r.from), toPoint: xy(r.to),
    departAt: r.departAt, freeM3: r.freeM3, status: r.status, createdAt: r.createdAt,
  });
}
export async function updateRoute(id: string, p: Partial<PostedRoute>, t: Tx = db()) {
  const set: Partial<RouteRow> = {};
  if (p.freeM3 !== undefined) set.freeM3 = p.freeM3;
  if (p.status) set.status = p.status;
  if (p.departAt) set.departAt = p.departAt;
  if (Object.keys(set).length) await t.update(routesT).set(set).where(eq(routesT.id, id));
}
/** Take space on a posted route atomically; returns false when there isn't enough left. */
export async function reserveRouteSpace(id: string, m3: number, t: Tx) {
  const res = await t.update(routesT).set({
    freeM3: sql`round((${routesT.freeM3} - ${m3})::numeric, 1)`,
    status: sql`case when ${routesT.freeM3} - ${m3} <= 0.3 then 'full' else 'open' end`,
  }).where(and(eq(routesT.id, id), eq(routesT.status, "open"), sql`${routesT.freeM3} >= ${m3}`)).returning({ id: routesT.id });
  return res.length > 0;
}

/* ---------- disputes ---------- */
export type Dispute = typeof disputesT.$inferSelect;
export async function listDisputes(where?: SQL) {
  return db().select().from(disputesT).where(where).orderBy(desc(disputesT.createdAt));
}
export async function insertDispute(d: Pick<Dispute, "jobId" | "userId" | "kind" | "body" | "photos">, t: Tx = db()) {
  const id = uid("d_");
  const now = Date.now();
  await t.insert(disputesT).values({ id, ...d, status: "open", resolution: null, amount: 0, createdAt: now, updatedAt: now });
  return id;
}
export async function updateDispute(id: string, status: Dispute["status"], resolution: string | null, amount: number) {
  await db().update(disputesT).set({ status, resolution, amount, updatedAt: Date.now() }).where(eq(disputesT.id, id));
}

/* ---------- payouts, incidents ---------- */
export async function insertPayout(p: { driverId: string; amount: number; method: string; status: string }, t: Tx = db()) {
  await t.insert(payouts).values({ id: uid("p_"), ...p, createdAt: Date.now() });
}
export async function listPayouts(driverId: string) {
  return db().select().from(payouts).where(eq(payouts.driverId, driverId)).orderBy(desc(payouts.createdAt)).limit(20);
}
export async function insertIncident(i: { jobId: string | null; userId: string; kind: string; lat: number | null; lng: number | null }) {
  const id = uid("i_");
  await db().insert(incidents).values({ id, ...i, status: "open", createdAt: Date.now() });
  await publish("ops", { type: "notification", title: "SOS", body: `${i.kind} reported`, link: i.jobId ? `/admin/jobs?id=${i.jobId}` : null, at: Date.now() });
  return id;
}
export async function listIncidents(status = "open") {
  return db().select().from(incidents).where(eq(incidents.status, status)).orderBy(desc(incidents.createdAt));
}

/* ---------- settings (cached per instance for 10 s) ---------- */
let settingsCache: { at: number; v: Settings } | null = null;
export async function getSettings(): Promise<Settings> {
  if (settingsCache && Date.now() - settingsCache.at < 10_000) return settingsCache.v;
  const [r] = await db().select().from(settingsT).where(eq(settingsT.key, "main"));
  const v = { ...DEFAULT_SETTINGS, ...(r?.value ?? {}) } as Settings;
  settingsCache = { at: Date.now(), v };
  return v;
}
export async function saveSettings(s: Settings, t: Tx = db()) {
  await t.insert(settingsT).values({ key: "main", value: s }).onConflictDoUpdate({ target: settingsT.key, set: { value: s } });
  settingsCache = null;
}

/* ---------- audit + notifications ---------- */
export async function audit(actorId: string, action: string, target: string, detail: unknown, t: Tx = db()) {
  await t.insert(auditT).values({ id: uid("a_"), actorId, action, target, detail: detail ?? {}, createdAt: Date.now() });
}
export async function listAudit(limit = 100) {
  const rows = await db().select({ a: auditT, actorName: usersT.name }).from(auditT).leftJoin(usersT, eq(usersT.id, auditT.actorId)).orderBy(desc(auditT.createdAt)).limit(limit);
  return rows.map(({ a, actorName }) => ({ id: a.id, actor: actorName ?? a.actorId, action: a.action, target: a.target, detail: a.detail, createdAt: a.createdAt }));
}
export async function notify(userId: string, title: string, body: string, link?: string, t: Tx = db()) {
  const at = Date.now();
  await t.insert(notificationsT).values({ id: uid("n_"), userId, title, body, link: link ?? null, read: false, createdAt: at });
  await publish(`user:${userId}`, { type: "notification", title, body, link: link ?? null, at });
}
export async function listNotifications(userId: string) {
  return db().select().from(notificationsT).where(eq(notificationsT.userId, userId)).orderBy(desc(notificationsT.createdAt)).limit(30);
}
export async function markNotificationsRead(userId: string) {
  await db().update(notificationsT).set({ read: true }).where(eq(notificationsT.userId, userId));
}
