"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useSWRConfig } from "swr";
import type { LiveEvent } from "@fourgo/core/contract";

type Listener = (e: LiveEvent) => void;
type Live = { connected: boolean; subscribe: (channels: string[]) => () => void; on: (l: Listener) => () => void };

const Ctx = createContext<Live>({ connected: false, subscribe: () => () => {}, on: () => () => {} });
export const useLiveStatus = () => useContext(Ctx).connected;

/**
 * One WebSocket per tab (/api/ws, authenticated by the session cookie). Reconnects with exponential backoff
 * and re-subscribes. Any job / offer / payment event revalidates the SWR caches, so every screen refreshes
 * within ~100 ms of a change instead of waiting for the next poll. Polling stays on as a slow fallback.
 */
export function LiveProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const { mutate } = useSWRConfig();
  const [connected, setConnected] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const wanted = useRef(new Map<string, number>());
  const listeners = useRef(new Set<Listener>());
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let delay = 1000;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const revalidate = () => {
      if (pending.current) return;
      pending.current = setTimeout(() => {
        pending.current = null;
        void mutate((key) => typeof key === "string" && key.startsWith("/api/") && !key.startsWith("/api/nearby"));
      }, 120);
    };
    const connect = () => {
      const s = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ws`);
      ws.current = s;
      s.onopen = () => {
        delay = 1000;
        setConnected(true);
        if (wanted.current.size) s.send(JSON.stringify({ type: "subscribe", channels: [...wanted.current.keys()] }));
        revalidate(); // catch up on anything missed while disconnected
      };
      s.onmessage = (m) => {
        let e: LiveEvent | { type: string };
        try { e = JSON.parse(m.data); } catch { return; }
        if (["job.updated", "offer.new", "offer.revoked", "payment.updated", "notification", "job.message"].includes(e.type)) revalidate();
        for (const l of listeners.current) l(e as LiveEvent);
      };
      s.onclose = () => {
        setConnected(false);
        if (stopped) return;
        timer = setTimeout(connect, delay + Math.random() * 500);
        delay = Math.min(delay * 2, 30_000);
      };
    };
    connect();
    const ping = setInterval(() => ws.current?.readyState === WebSocket.OPEN && ws.current.send('{"type":"ping"}'), 30_000);
    return () => { stopped = true; clearTimeout(timer); clearInterval(ping); ws.current?.close(); };
  }, [enabled, mutate]);

  const value: Live = {
    connected,
    subscribe: (channels) => {
      const fresh = channels.filter((c) => !wanted.current.get(c));
      for (const c of channels) wanted.current.set(c, (wanted.current.get(c) ?? 0) + 1);
      if (fresh.length && ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify({ type: "subscribe", channels: fresh }));
      return () => {
        const gone: string[] = [];
        for (const c of channels) {
          const n = (wanted.current.get(c) ?? 1) - 1;
          if (n <= 0) { wanted.current.delete(c); gone.push(c); } else wanted.current.set(c, n);
        }
        if (gone.length && ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify({ type: "unsubscribe", channels: gone }));
      };
    },
    on: (l) => { listeners.current.add(l); return () => listeners.current.delete(l); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Subscribe to channels for the lifetime of a component, optionally reacting to each event. */
export function useLive(channels: (string | null | undefined)[], onEvent?: Listener) {
  const live = useContext(Ctx);
  const key = channels.filter(Boolean).join("|");
  const handler = useRef(onEvent);
  useEffect(() => { handler.current = onEvent; });
  useEffect(() => {
    if (!key) return;
    const unsub = live.subscribe(key.split("|"));
    const off = live.on((e) => handler.current?.(e));
    return () => { unsub(); off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, live.connected]);
  return live.connected;
}
