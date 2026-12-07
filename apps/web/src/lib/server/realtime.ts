import type { WebSocket } from "ws";
import { clientFrame } from "@fourgo/core/contract";
import { bus, rateLimit } from "@fourgo/services/redis";
import { getJob, getUser } from "./repo";
import { recordGps } from "./engine";
import type { User } from "@fourgo/core/types";

/**
 * One WebSocket per open app. Protocol (JSON frames):
 *   client → { type: "subscribe", channels: ["job:j_123", "user:u_1"] }
 *   client → { type: "gps", lat, lng, heading }      (drivers, ≤ 1/s)
 *   client → { type: "ping" }
 *   server → { type: "ready", userId } | { type: "subscribed", channels } | { type: "error", message } | LiveEvent
 * Every instance subscribes to Redis for the channels its sockets want, so an event published by any
 * function instance reaches every socket. The socket is closed at the function's max duration; clients reconnect.
 */
async function allowed(user: User, channel: string) {
  if (channel === `user:${user.id}`) return true;
  if (channel === "ops") return user.role === "admin";
  if (channel === `driver:${user.id}`) return user.role === "driver";
  if (channel.startsWith("driver:")) return user.role === "admin";
  if (channel.startsWith("job:")) {
    if (user.role === "admin") return true;
    const job = await getJob(channel.slice(4));
    return !!job && (job.customerId === user.id || job.driverId === user.id);
  }
  return false;
}

export async function handleSocket(ws: WebSocket, userId: string) {
  const user = await getUser(userId);
  if (!user) { ws.close(4401, "unauthorized"); return; }
  const subs = new Map<string, () => Promise<void>>();
  const send = (m: unknown) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };

  const subscribe = async (channel: string) => {
    if (subs.has(channel) || subs.size >= 20) return;
    if (!(await allowed(user, channel))) { send({ type: "error", message: `not allowed: ${channel}` }); return; }
    subs.set(channel, await bus.subscribe(channel, (event) => send(event)));
  };

  ws.on("message", async (raw) => {
    let frame;
    try {
      const parsed = clientFrame.safeParse(JSON.parse(String(raw)));
      if (!parsed.success) return send({ type: "error", message: "bad frame" });
      frame = parsed.data;
    } catch { return send({ type: "error", message: "bad json" }); }
    try {
      switch (frame.type) {
        case "subscribe":
          for (const c of frame.channels) await subscribe(c);
          send({ type: "subscribed", channels: [...subs.keys()] });
          break;
        case "unsubscribe":
          for (const c of frame.channels) { await subs.get(c)?.(); subs.delete(c); }
          break;
        case "gps":
          if (user.role !== "driver") return;
          if (!(await rateLimit(`gps:${user.id}`, 2, 1))) return;
          await recordGps(user.id, frame);
          break;
        case "ping":
          send({ type: "pong", at: Date.now() });
      }
    } catch (e) {
      console.error("[ws]", (e as Error).message);
    }
  });

  let alive = true;
  ws.on("pong", () => { alive = true; });
  const beat = setInterval(() => {
    if (!alive) { ws.terminate(); return; }
    alive = false;
    ws.ping();
  }, 25_000);

  ws.on("close", async () => {
    clearInterval(beat);
    await Promise.all([...subs.values()].map((u) => u().catch(() => {})));
    subs.clear();
  });

  // Everyone gets their own notification channel; drivers also get offers.
  await subscribe(`user:${user.id}`);
  if (user.role === "driver") await subscribe(`driver:${user.id}`);
  send({ type: "ready", userId: user.id, role: user.role });
}
