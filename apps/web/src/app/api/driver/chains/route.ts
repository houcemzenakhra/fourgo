import { z } from "zod";
import { cityOf } from "@fourgo/core/geo";
import { api, parse, requireDriver } from "@/lib/server/http";
import { acceptChain, driverStartPoint, proposeChains } from "@/lib/server/chain";

export const GET = api(async (req) => {
  const { driver } = await requireDriver();
  const url = new URL(req.url);
  const days = Number(url.searchParams.get("days") ?? 7);
  const openEnded = url.searchParams.get("open") === "1";
  const start = await driverStartPoint(driver);
  const plans = await proposeChains(driver, { returnBy: Date.now() + Math.min(14, Math.max(1, days)) * 86_400_000, openEnded });
  return { plans, start: { ...start, city: cityOf(start.at) }, home: driver.home };
});

export const POST = api(async (req) => {
  const { driver } = await requireDriver();
  const b = await parse(req, z.object({ jobIds: z.array(z.string()).min(1, "Pick a chain").max(4) }));
  return acceptChain(driver, b.jobIds);
});
