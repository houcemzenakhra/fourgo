import { AsyncLocalStorage } from "node:async_hooks";
import { bus } from "@fourgo/services/redis";
import { db, type Tx } from "@fourgo/db";
import type { Channel, LiveEvent } from "@fourgo/core/contract";

/**
 * Events published inside a transaction are held in an outbox and sent only after COMMIT,
 * so a client that refetches on "job.updated" never reads the pre-commit state.
 */
const outbox = new AsyncLocalStorage<{ channel: string; event: LiveEvent }[]>();

export async function publish(channel: Channel, event: LiveEvent) {
  const box = outbox.getStore();
  if (box) { box.push({ channel, event }); return; }
  try {
    await bus.publish(channel, event);
  } catch (e) {
    console.error("[live] publish failed", channel, (e as Error).message);
  }
}

export async function transaction<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  const parent = outbox.getStore();
  if (parent) return db().transaction(fn); // nested: the outer transaction flushes
  const box: { channel: string; event: LiveEvent }[] = [];
  const result = await outbox.run(box, () => db().transaction(fn));
  await Promise.all(box.map((m) => bus.publish(m.channel, m.event).catch((e) => console.error("[live]", e))));
  return result;
}
