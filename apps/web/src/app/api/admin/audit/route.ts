import { api, requireUser } from "@/lib/server/http";
import { listAudit } from "@/lib/server/repo";
export const GET = api(async () => {
  await requireUser("admin");
  return { audit: await listAudit(150) };
});
