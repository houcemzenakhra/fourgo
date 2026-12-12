import type { VercelConfig } from "@vercel/config/v1";

/**
 * Deployed as the "fourgo-web" Vercel project with Root Directory = apps/web.
 * Marketplace integrations add the env vars: Neon (DATABASE_URL), Upstash Redis (REDIS_URL), Vercel Blob (BLOB_READ_WRITE_TOKEN).
 */
export const config: VercelConfig = {
  framework: "nextjs",
  installCommand: "pnpm install --frozen-lockfile",
  // Migrations run on every deploy. SEED_DEMO=1 (staging) also loads the demo dataset into an empty database.
  buildCommand: 'if [ "$SEED_DEMO" = "1" ]; then pnpm seed; else pnpm --filter @fourgo/db migrate; fi && pnpm build',
  regions: ["fra1"], // Frankfurt: same city as the Neon database (aws-eu-central-1), ~35 ms from Algiers
  functions: {
    "src/app/api/ws/route.ts": { maxDuration: 300 }, // 800 on Pro
    // Delayed dispatch checks: send("dispatch", …, { delaySeconds: 20 }) is consumed here.
    "src/app/api/queues/dispatch/route.ts": { experimentalTriggers: [{ type: "queue/v2beta", topic: "dispatch" }] },
  },
  schedules: {
    // Hobby: at most every 15 min with a fixed 15-min jitter. On Pro, use "* * * * *" with jitter: 1.
    // Offer timeouts don't depend on this (Vercel Queues); the sweep only releases scheduled jobs and repairs stalls.
    sweep: { schedule: "*/15 * * * *", path: "/api/cron/sweep", requestMethod: "GET" },
  },
};
