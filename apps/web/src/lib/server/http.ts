import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { z } from "zod";
import { db, sessions, uid } from "@fourgo/db";
import { kv } from "@fourgo/services/redis";
import { SmsError } from "@fourgo/services/sms";
import type { Role } from "@fourgo/core/types";
import { ConflictError, getDriver, getUser } from "./repo";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const COOKIE = "fg_session";
const WEB_TTL = 30 * 86400_000;
const APP_TTL = 90 * 86400_000;
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/**
 * Sessions are opaque random tokens; the database keeps only their SHA-256, so a leaked database can't be used
 * to log in. Revoking a session (logout, admin suspends a driver) takes effect within the 60 s Redis cache.
 */
export async function createSession(userId: string, client: "web" | "driver_app" | "customer_app") {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = Date.now();
  await db().insert(sessions).values({
    id: uid("s_"), tokenHash: sha(token), userId, client, userAgent: (await headers()).get("user-agent")?.slice(0, 200) ?? null,
    createdAt: now, lastSeenAt: now, expiresAt: now + (client === "web" ? WEB_TTL : APP_TTL),
  });
  return token;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: WEB_TTL / 1000, secure: process.env.NODE_ENV === "production" });
}

/** Resolve a raw token (cookie, bearer header or WebSocket query) to a user id. */
export async function userIdFromToken(token: string | null | undefined): Promise<string | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const h = sha(token);
  const hit = await kv.get(`sess:${h}`);
  if (hit) return hit === "-" ? null : hit;
  const [s] = await db().select({ userId: sessions.userId }).from(sessions)
    .where(and(eq(sessions.tokenHash, h), isNull(sessions.revokedAt), gt(sessions.expiresAt, Date.now())));
  await kv.set(`sess:${h}`, s?.userId ?? "-", 60);
  if (s) void db().update(sessions).set({ lastSeenAt: Date.now() }).where(eq(sessions.tokenHash, h)).catch(() => {});
  return s?.userId ?? null;
}

async function requestToken() {
  const auth = (await headers()).get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim();
  return (await cookies()).get(COOKIE)?.value ?? null;
}

export async function revokeCurrentSession() {
  const token = await requestToken();
  if (token) {
    await db().update(sessions).set({ revokedAt: Date.now() }).where(eq(sessions.tokenHash, sha(token)));
    await kv.del(`sess:${sha(token)}`);
  }
  (await cookies()).delete(COOKIE);
}

export async function revokeAllSessions(userId: string) {
  const rows = await db().update(sessions).set({ revokedAt: Date.now() }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt))).returning({ h: sessions.tokenHash });
  await Promise.all(rows.map((r) => kv.del(`sess:${r.h}`)));
}

export async function currentUser() {
  const id = await userIdFromToken(await requestToken());
  return id ? getUser(id) : null;
}

export async function requireUser(role?: Role | Role[]) {
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Sign in to continue");
  if (role) {
    const roles = Array.isArray(role) ? role : [role];
    if (!roles.includes(u.role)) throw new HttpError(403, "You don't have access to this");
  }
  return u;
}

export async function requireDriver() {
  const u = await requireUser("driver");
  const d = await getDriver(u.id);
  if (!d) throw new HttpError(404, "Driver profile not found");
  if (d.status === "suspended") throw new HttpError(403, "Your account is suspended. Contact Fourgo support.");
  return { user: u, driver: d };
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

type Handler<C> = (req: Request, ctx: C) => Promise<unknown> | unknown;

export function api<C = unknown>(fn: Handler<C>) {
  return async (req: Request, ctx: C) => {
    try {
      const data = await fn(req, ctx);
      if (data instanceof Response) return data;
      return Response.json(data ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError || e instanceof SmsError) return Response.json({ error: e.message }, { status: e.status });
      if (e instanceof ConflictError) return Response.json({ error: e.message }, { status: 409 });
      if ((e as { code?: string }).code === "23505") return Response.json({ error: "This was just taken by someone else." }, { status: 409 });
      console.error(e);
      return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Invalid request body");
  }
}

/** Parse and validate a JSON body against a zod schema; the first issue becomes the error message. */
export async function parse<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  const r = schema.safeParse(await body(req));
  if (!r.success) throw new HttpError(400, r.error.issues[0]?.message ?? "Check the details and try again");
  return r.data;
}
