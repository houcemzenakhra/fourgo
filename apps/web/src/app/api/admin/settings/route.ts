import { z } from "zod";
import { api, body, HttpError, requireUser } from "@/lib/server/http";
import { audit, getSettings, saveSettings } from "@/lib/server/repo";

const card = z.object({ base: z.number().min(0), perKm: z.number().min(0), perFloor: z.number().min(0), perHelper: z.number().min(0), waitPerMin: z.number().min(0), minimum: z.number().min(0) });
const schema = z.object({
  rateCards: z.object({ S: card, M: card, L: card }),
  commission: z.number().min(0).max(0.4),
  bookingFee: z.number().min(0).max(2000),
  surge: z.number().min(1).max(1.5),
  freeWaitMin: z.number().min(0).max(60),
  intercityKmFactor: z.number().min(0.3).max(1),
  flexDiscounts: z.object({ sameDay: z.number().min(0).max(0.4), twoDays: z.number().min(0).max(0.4), fiveDays: z.number().min(0).max(0.4) }),
  corridors: z.record(z.string(), z.number().min(0).max(0.2)),
  cashLimit: z.number().min(0),
  chainBonus: z.number().min(0),
});

export const GET = api(async () => {
  await requireUser("admin");
  return { settings: await getSettings() };
});

export const PUT = api(async (req) => {
  const admin = await requireUser("admin");
  const parsed = schema.safeParse(await body(req));
  if (!parsed.success) throw new HttpError(400, `${parsed.error.issues[0]?.path.join(".")}: ${parsed.error.issues[0]?.message}`);
  const before = await getSettings();
  await saveSettings(parsed.data);
  await audit(admin.id, "settings.update", "pricing", { before, after: parsed.data });
  return { settings: await getSettings() };
});
