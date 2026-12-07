import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

export * from "./schema";
export { schema };
export type Db = NodePgDatabase<typeof schema>;
/** A database handle or an open transaction: repo functions accept either. */
export type Tx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

declare global {
  var __fourgoPool: pg.Pool | undefined;
  var __fourgoDb: Db | undefined;
}

// bigint columns hold epoch-ms values well inside Number.MAX_SAFE_INTEGER.
pg.types.setTypeParser(20, (v) => Number(v));

export function databaseUrl() {
  return process.env.DATABASE_URL ?? "postgres://fourgo:fourgo@localhost:5432/fourgo";
}

/** One pool per process. On Vercel Fluid Compute the instance is reused across requests, so the pool is too. */
export function pool(): pg.Pool {
  if (!globalThis.__fourgoPool) {
    const url = databaseUrl();
    globalThis.__fourgoPool = new pg.Pool({
      connectionString: url,
      max: Number(process.env.DB_POOL_MAX ?? 10),
      idleTimeoutMillis: 10_000,
      ssl: /sslmode=require|neon\.tech/.test(url) ? { rejectUnauthorized: true } : undefined,
    });
  }
  return globalThis.__fourgoPool;
}

export function db(): Db {
  if (!globalThis.__fourgoDb) globalThis.__fourgoDb = drizzle(pool(), { schema });
  return globalThis.__fourgoDb;
}

/** "POINT(lng lat)" for PostGIS from a {lat,lng}. Drizzle's xy mode takes {x,y}. */
export const xy = (p: { lat: number; lng: number }) => ({ x: p.lng, y: p.lat });

let counter = 0;
export function uid(prefix = "") {
  counter = (counter + 1) % 1e6;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
