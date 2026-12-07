import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, pool } from "./index";

const here = path.dirname(fileURLToPath(import.meta.url));

export async function runMigrations() {
  // PostGIS must exist before the first migration creates geometry columns. Neon supports it out of the box.
  await pool().query("CREATE EXTENSION IF NOT EXISTS postgis");
  await migrate(db(), { migrationsFolder: path.join(here, "..", "migrations") });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runMigrations()
    .then(() => { console.log("✓ migrations applied"); return pool().end(); })
    .catch((e) => { console.error(e); process.exit(1); });
}
