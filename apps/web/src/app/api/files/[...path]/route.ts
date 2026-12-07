import { readLocal } from "@fourgo/services/storage";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

/** Serves uploads stored on local disk (STORAGE_PROVIDER=local). With Vercel Blob, URLs point to Blob directly. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[...path]">) {
  const { path } = await ctx.params;
  const p = path.join("/");
  const buf = await readLocal(p);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": TYPES[p.split(".").pop() ?? ""] ?? "application/octet-stream", "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
