import { api, revokeCurrentSession } from "@/lib/server/http";

export const POST = api(async () => {
  await revokeCurrentSession();
  return { ok: true };
});
