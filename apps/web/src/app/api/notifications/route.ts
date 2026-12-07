import { api, requireUser } from "@/lib/server/http";
import { listNotifications, markNotificationsRead } from "@/lib/server/repo";

export const GET = api(async () => {
  const u = await requireUser();
  return { notifications: await listNotifications(u.id) };
});
export const POST = api(async () => {
  const u = await requireUser();
  await markNotificationsRead(u.id);
  return { ok: true };
});
