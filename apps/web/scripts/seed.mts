/** pnpm --filter @fourgo/web seed — applies migrations, then loads demo data into an empty database. */
import { pool } from "@fourgo/db";
import { runMigrations } from "@fourgo/db/migrate";
import { seed } from "../src/lib/server/seed.ts";

await runMigrations();
const loaded = await seed();
console.log(loaded ? "✓ demo data loaded" : "• database already has data, seed skipped");
await pool().end();
process.exit(0);
