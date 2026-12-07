import type { VercelConfig } from "@vercel/config/v1";

/**
 * Deployed as the "fourgo-web" Vercel project with Root Directory = apps/web.
 * Marketplace integrations add the env vars: Neon (DATABASE_URL), Upstash Redis (REDIS_URL), Vercel Blob (BLOB_READ_WRITE_TOKEN).
 */
export const config: VercelConfig = {
  framework: "nextjs",
  installCommand: "pnpm install --frozen-lockfile",
  buildCommand: "pnpm --filter @fourgo/db migrate && pnpm build",
  regions: ["cdg1"], // Paris: closest Vercel region to Algeria; put the Neon database in eu-central/eu-west too
  functions: {
    "src/app/api/ws/route.ts": { maxDuration: 800 },
    // Delayed dispatch checks: send("dispatch", …, { delaySeconds: 20 }) is consumed here.
    "src/app/api/queues/dispatch/route.ts": { experimentalTriggers: [{ type: "queue/v2beta", topic: "dispatch" }] },
  },
  schedules: {
    sweep: { schedule: "* * * * *", path: "/api/cron/sweep" },
  },
};
