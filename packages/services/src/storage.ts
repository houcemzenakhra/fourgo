/**
 * Photo and document storage.
 *
 * STORAGE_PROVIDER=blob   Vercel Blob (BLOB_READ_WRITE_TOKEN is added when you connect a Blob store).
 * STORAGE_PROVIDER=local  Development: files go to apps/web/.uploads and are served by /api/files/….
 *
 * Every object gets a random, unguessable path under <kind>/<owner>/. Images are capped at 8 MB;
 * the apps compress photos to ~1600 px JPEG before upload, so a proof photo is usually 200–400 KB.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export type Stored = { url: string; pathname: string; size: number; contentType: string };

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export function objectPath(kind: string, owner: string, contentType: string) {
  return `${kind}/${owner}/${Date.now().toString(36)}-${crypto.randomBytes(12).toString("base64url")}.${EXT[contentType] ?? "bin"}`;
}

/** Check the first bytes match the declared type, so a script can't be uploaded as "image/png". */
export function sniff(buf: Uint8Array, contentType: string) {
  const b = buf;
  const is = (...sig: number[]) => sig.every((v, i) => b[i] === v);
  switch (contentType) {
    case "image/jpeg": return is(0xff, 0xd8, 0xff);
    case "image/png": return is(0x89, 0x50, 0x4e, 0x47);
    case "image/webp": return is(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45;
    case "application/pdf": return is(0x25, 0x50, 0x44, 0x46);
    default: return false;
  }
}

export async function store(pathname: string, body: Uint8Array, contentType: string): Promise<Stored> {
  const provider = process.env.STORAGE_PROVIDER ?? (process.env.BLOB_READ_WRITE_TOKEN ? "blob" : "local");
  if (provider === "blob") {
    const { put } = await import("@vercel/blob");
    const r = await put(pathname, Buffer.from(body), { access: "public", contentType, addRandomSuffix: false, cacheControlMaxAge: 31536000 });
    return { url: r.url, pathname, size: body.byteLength, contentType };
  }
  const root = process.env.LOCAL_UPLOAD_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads");
  const file = path.join(/*turbopackIgnore: true*/ root, pathname);
  if (!file.startsWith(root)) throw new Error("bad path");
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, body);
  return { url: `/api/files/${pathname}`, pathname, size: body.byteLength, contentType };
}

export async function readLocal(pathname: string) {
  const root = process.env.LOCAL_UPLOAD_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads");
  const file = path.normalize(path.join(/*turbopackIgnore: true*/ root, pathname));
  if (!file.startsWith(root + path.sep)) return null;
  try { return await fs.readFile(file); } catch { return null; }
}
