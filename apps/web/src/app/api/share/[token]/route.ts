import { api, HttpError } from "@/lib/server/http";
import { jobView } from "@/lib/server/engine";
import { getJobByShare } from "@/lib/server/repo";

/** Public tracking link: only what a recipient needs, first name only, no phone, no PIN. */
export const GET = api(async (_req, ctx: RouteContext<"/api/share/[token]">) => {
  const { token } = await ctx.params;
  const job = await getJobByShare(token);
  if (!job) throw new HttpError(404, "This tracking link is not valid");
  const v = await jobView(job, null);
  return {
    job: {
      code: v.code, status: v.status, statusLog: v.statusLog, pickup: { label: v.pickup.label, lat: v.pickup.lat, lng: v.pickup.lng },
      dropoff: { label: v.dropoff.label, lat: v.dropoff.lat, lng: v.dropoff.lng }, driver: v.driver ? { name: v.driver.name.split(" ")[0], vanModel: v.driver.vanModel, vanColor: v.driver.vanColor, plate: v.driver.plate, rating: v.driver.rating } : null,
      position: v.position, vanSize: v.vanSize,
    },
  };
});
