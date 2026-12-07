import { z } from "zod";
import { stop } from "@fourgo/core/contract";
import { api, currentUser, parse, requireUser } from "@/lib/server/http";
import { getDriver, updateUser } from "@/lib/server/repo";

export const GET = api(async () => {
  const user = await currentUser();
  if (!user) return { user: null };
  return { user, driver: user.role === "driver" ? await getDriver(user.id) : null };
});

const patch = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  lang: z.enum(["en", "fr", "ar"]).optional(),
  company: z.string().max(80).nullable().optional(),
  savedPlaces: z.array(z.object({ label: z.string().max(30), place: stop })).max(10).optional(),
});

/** Profile edits. Wallet top-ups go through /api/payments (a real card payment), never through this route. */
export const PATCH = api(async (req) => {
  const u = await requireUser();
  const b = await parse(req, patch);
  return { user: await updateUser(u.id, b) };
});
