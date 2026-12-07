/**
 * Key-value store and pub/sub bus.
 *
 * Production: Upstash Redis (REDIS_URL=rediss://default:<token>@<host>:6379) over TCP with ioredis,
 * so SUBSCRIBE works and every WebSocket instance receives every event.
 * Without REDIS_URL (unit tests, a quick local run) an in-process implementation is used; it only
 * fans out inside one process, which is fine for a single dev server.
 */
import { EventEmitter } from "node:events";
import { Redis } from "ioredis";

export interface Kv {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSec?: number): Promise<void>;
  /** Set only if the key does not exist. Returns true when it was set. */
  setNx(key: string, value: string, ttlSec: number): Promise<boolean>;
  incr(key: string, ttlSec: number): Promise<number>;
  del(key: string): Promise<void>;
}

export interface Bus {
  publish(channel: string, message: unknown): Promise<void>;
  /** Returns an unsubscribe function. */
  subscribe(channel: string, onMessage: (message: unknown) => void): Promise<() => Promise<void>>;
}

declare global {
  var __fourgoRedis: { cmd: Redis; sub: Redis; handlers: Map<string, Set<(m: unknown) => void>> } | undefined;
  var __fourgoMem: { kv: Map<string, { v: string; exp: number }>; bus: EventEmitter } | undefined;
}

export const hasRedis = () => !!process.env.REDIS_URL;

function redis() {
  if (!globalThis.__fourgoRedis) {
    const url = process.env.REDIS_URL!;
    const opts = { maxRetriesPerRequest: 3, enableAutoPipelining: true, lazyConnect: false } as const;
    const cmd = new Redis(url, opts);
    const sub = new Redis(url, opts);
    const handlers = new Map<string, Set<(m: unknown) => void>>();
    sub.on("message", (channel: string, raw: string) => {
      const set = handlers.get(channel);
      if (!set) return;
      let msg: unknown = raw;
      try { msg = JSON.parse(raw); } catch { /* plain string */ }
      for (const h of set) h(msg);
    });
    for (const c of [cmd, sub]) c.on("error", (e: Error) => console.error("[redis]", e.message));
    globalThis.__fourgoRedis = { cmd, sub, handlers };
  }
  return globalThis.__fourgoRedis;
}

function mem() {
  if (!globalThis.__fourgoMem) {
    const bus = new EventEmitter();
    bus.setMaxListeners(0);
    globalThis.__fourgoMem = { kv: new Map(), bus };
  }
  return globalThis.__fourgoMem;
}

export const kv: Kv = {
  async get(key) {
    if (hasRedis()) return redis().cmd.get(key);
    const e = mem().kv.get(key);
    if (!e) return null;
    if (e.exp && e.exp < Date.now()) { mem().kv.delete(key); return null; }
    return e.v;
  },
  async set(key, value, ttlSec) {
    if (hasRedis()) { if (ttlSec) await redis().cmd.set(key, value, "EX", ttlSec); else await redis().cmd.set(key, value); return; }
    mem().kv.set(key, { v: value, exp: ttlSec ? Date.now() + ttlSec * 1000 : 0 });
  },
  async setNx(key, value, ttlSec) {
    if (hasRedis()) return (await redis().cmd.set(key, value, "EX", ttlSec, "NX")) === "OK";
    if ((await kv.get(key)) !== null) return false;
    await kv.set(key, value, ttlSec);
    return true;
  },
  async incr(key, ttlSec) {
    if (hasRedis()) {
      const n = await redis().cmd.incr(key);
      if (n === 1) await redis().cmd.expire(key, ttlSec);
      return n;
    }
    const n = Number((await kv.get(key)) ?? 0) + 1;
    const e = mem().kv.get(key);
    mem().kv.set(key, { v: String(n), exp: e?.exp || Date.now() + ttlSec * 1000 });
    return n;
  },
  async del(key) {
    if (hasRedis()) { await redis().cmd.del(key); return; }
    mem().kv.delete(key);
  },
};

export const bus: Bus = {
  async publish(channel, message) {
    if (hasRedis()) { await redis().cmd.publish(channel, JSON.stringify(message)); return; }
    mem().bus.emit(channel, message);
  },
  async subscribe(channel, onMessage) {
    if (hasRedis()) {
      const r = redis();
      let set = r.handlers.get(channel);
      if (!set) { set = new Set(); r.handlers.set(channel, set); await r.sub.subscribe(channel); }
      set.add(onMessage);
      return async () => {
        const s = r.handlers.get(channel);
        if (!s) return;
        s.delete(onMessage);
        if (s.size === 0) { r.handlers.delete(channel); await r.sub.unsubscribe(channel); }
      };
    }
    mem().bus.on(channel, onMessage);
    return async () => { mem().bus.off(channel, onMessage); };
  },
};

/** Cache-aside helper. */
export async function cached<T>(key: string, ttlSec: number, load: () => Promise<T>): Promise<T> {
  const hit = await kv.get(key);
  if (hit) return JSON.parse(hit) as T;
  const v = await load();
  await kv.set(key, JSON.stringify(v), ttlSec);
  return v;
}

/** Fixed-window rate limit. Returns true when the call is allowed. */
export async function rateLimit(key: string, max: number, windowSec: number) {
  const n = await kv.incr(`rl:${key}`, windowSec);
  return n <= max;
}
