import { sweep } from "@/lib/server/engine";

/** Runs every minute (Vercel Schedules, see vercel.ts): releases scheduled jobs and repairs stalled dispatch. */
export async function GET(req: Request) {
  if (process.env.CRON_SECRET && req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await sweep());
}

export const POST = GET;
