import { and, eq, gt } from "drizzle-orm";
import { routes as routesT } from "@fourgo/db";
import { api } from "@/lib/server/http";
import { getDriver, listRoutes } from "@/lib/server/repo";

/** Public: vans heading somewhere with free space ("Vans heading your way"). */
export const GET = api(async (req) => {
  const url = new URL(req.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  let routes = await listRoutes(and(eq(routesT.status, "open"), gt(routesT.departAt, Date.now())));
  if (from) routes = routes.filter((r) => r.from.city === from);
  if (to) routes = routes.filter((r) => r.to.city === to);
  return {
    routes: await Promise.all(routes.map(async (r) => {
      const d = await getDriver(r.driverId);
      return { ...r, driver: d ? { name: d.name, rating: d.rating, jobsDone: d.jobsDone, vanModel: d.vanModel, vanSize: d.vanSize, capacityM3: d.capacityM3 } : null };
    })),
  };
});
