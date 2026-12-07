import { z } from "zod";
import { rateLimit } from "@fourgo/services/redis";
import { api, HttpError, parse, requireUser } from "@/lib/server/http";
import { addMessage, getJob, listMessages, notify } from "@/lib/server/repo";

async function access(id: string) {
  const u = await requireUser();
  const job = await getJob(id);
  if (!job) throw new HttpError(404, "Job not found");
  if (u.role !== "admin" && job.customerId !== u.id && job.driverId !== u.id) throw new HttpError(403, "Not your job");
  return { u, job };
}

export const GET = api(async (_req, ctx: RouteContext<"/api/jobs/[id]/messages">) => {
  const { id } = await ctx.params;
  const { u } = await access(id);
  return { messages: await listMessages(id), me: u.id };
});

const schema = z.object({ body: z.string().max(1000).default(""), image: z.string().url().max(2048).or(z.string().startsWith("/api/files/")).optional() });

export const POST = api(async (req, ctx: RouteContext<"/api/jobs/[id]/messages">) => {
  const { id } = await ctx.params;
  const { u, job } = await access(id);
  if (!(await rateLimit(`chat:${u.id}`, 20, 60))) throw new HttpError(429, "You're sending messages too fast");
  const b = await parse(req, schema);
  const text = b.body.trim();
  if (!text && !b.image) throw new HttpError(400, "Type a message");
  await addMessage(id, u.id, text, b.image ?? null);
  const other = u.id === job.customerId ? job.driverId : job.customerId;
  if (other) await notify(other, `Message from ${u.name.split(" ")[0]}`, text || "Photo", u.id === job.customerId ? "/driver" : `/app/track/${id}`);
  return { messages: await listMessages(id), me: u.id };
});
