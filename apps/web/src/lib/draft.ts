"use client";
import { useCallback, useSyncExternalStore } from "react";
import type { ItemLine, Mode, Payment, Stop, VanSize } from "./types";

export type Draft = {
  pickup: Stop | null;
  dropoff: Stop | null;
  stops: Stop[];
  category: string | null;
  items: ItemLine[];
  photos: string[];
  vanSize: VanSize | null;
  helpers: number;
  mode: Mode;
  scheduledAt: number | null;
  windowDays: number;
  windowStart: number | null;
  payment: Payment;
  promo: string | null;
  shared: boolean;
  routeId: string | null;
};

export const EMPTY_DRAFT: Draft = {
  pickup: null, dropoff: null, stops: [], category: null, items: [], photos: [], vanSize: null, helpers: 1, mode: "now",
  scheduledAt: null, windowDays: 2, windowStart: null, payment: "cash", promo: null, shared: false, routeId: null,
};

const KEY = "fg_draft";
let state: Draft = EMPTY_DRAFT;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) state = { ...EMPTY_DRAFT, ...JSON.parse(raw) };
  } catch {}
}

export function setDraft(patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) {
  load();
  const p = typeof patch === "function" ? patch(state) : patch;
  state = { ...state, ...p };
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...state, photos: state.photos.slice(0, 3) }));
  } catch {}
  subs.forEach((f) => f());
}

export function resetDraft() {
  state = EMPTY_DRAFT;
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
  subs.forEach((f) => f());
}

export function useDraft(): [Draft, typeof setDraft] {
  const d = useSyncExternalStore(
    useCallback((cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    }, []),
    () => {
      load();
      return state;
    },
    () => EMPTY_DRAFT,
  );
  return [d, setDraft];
}

export function draftVolume(d: Pick<Draft, "items" | "category">, quick: { id: string; m3: number }[]) {
  const items = d.items.reduce((a, i) => a + i.qty * i.m3, 0);
  const cat = quick.find((q) => q.id === d.category)?.m3 ?? 0;
  return Math.round(Math.max(items, cat) * 10) / 10;
}
