import { uploadRequest } from "@fourgo/core/contract";
import { objectPath, sniff, store } from "@fourgo/services/storage";
import { rateLimit } from "@fourgo/services/redis";
import { api, HttpError, requireUser } from "@/lib/server/http";

/**
 * Upload one photo or document (multipart field "file", plus "kind"). Returns its URL to use in later calls.
 * Files are checked by their first bytes, not just the declared type. Max 8 MB; apps compress photos first.
 */
export const POST = api(async (req) => {
  const u = await requireUser();
  if (!(await rateLimit(`upload:${u.id}`, 60, 3600))) throw new HttpError(429, "Too many uploads. Try again later.");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a file");
  const meta = uploadRequest.safeParse({ kind: form!.get("kind") ?? "proof", contentType: file.type, size: file.size });
  if (!meta.success) throw new HttpError(400, file.size > 8 * 1024 * 1024 ? "The file is larger than 8 MB" : "Upload a JPEG, PNG, WebP or PDF");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!sniff(bytes, meta.data.contentType)) throw new HttpError(400, "This file doesn't look like the image it claims to be");
  const stored = await store(objectPath(meta.data.kind, u.id, meta.data.contentType), bytes, meta.data.contentType);
  return { url: stored.url, size: stored.size };
});
