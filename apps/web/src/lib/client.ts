"use client";
import useSWR from "swr";
import type { Driver, User } from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function call<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "content-type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? "Something went wrong");
  return data as T;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const fetcher = (url: string) => call<any>(url);

export function useMe() {
  const { data, mutate, isLoading } = useSWR<{ user: User | null; driver: Driver | null }>("/api/me", fetcher);
  return { user: data?.user ?? null, driver: data?.driver ?? null, loading: isLoading, mutate };
}

/** Resize a photo in the browser (JPEG, long side ≤ max px) before it leaves the phone. */
async function compressToBlob(file: File, max: number, quality: number): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    let q = quality;
    let blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", q));
    while (blob.size > 450_000 && q > 0.35) {
      q -= 0.1;
      blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", q));
    }
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Compress a photo and upload it to Fourgo storage (Vercel Blob in production). Returns the file's URL,
 * which is what job, chat and document APIs store — never the image bytes themselves.
 */
export async function compressImage(file: File, max = 1600, quality = 0.75, kind: "proof" | "item" | "doc" | "chat" | "dispute" = "proof"): Promise<string> {
  const blob = file.type === "application/pdf" ? file : await compressToBlob(file, max, quality);
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", blob, file.type === "application/pdf" ? file.name : "photo.jpg");
  const res = await fetch("/api/uploads", { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new ApiError(res.status, data.error ?? "Upload failed. Try again.");
  return data.url;
}

export function relTime(ts: number, lang = "en") {
  const diff = ts - Date.now();
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 60000) return rtf.format(Math.round(diff / 1000), "second");
  if (abs < 3600000) return rtf.format(Math.round(diff / 60000), "minute");
  if (abs < 86400000) return rtf.format(Math.round(diff / 3600000), "hour");
  return rtf.format(Math.round(diff / 86400000), "day");
}

export function fmtDate(ts: number, lang = "en", opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : lang === "fr" ? "fr-DZ" : "en-GB", opts).format(ts);
}
export function fmtTime(ts: number, lang = "en") {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : lang === "fr" ? "fr-DZ" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(ts);
}
