import { sweep } from "@/lib/server/engine";

/** Runs every 15 minutes (Vercel Schedules, see vercel.ts): releases scheduled jobs and repairs stalled dispatch. */
export async function GET(req: Request) {
  // Public route (path schedule): always require the secret in production, even if it was forgotten.
  const secret = process.env.CRON_SECRET;
  if ((secret || process.env.VERCEL_ENV === "production") && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await sweep());
}

export const POST = GET;
