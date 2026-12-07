/**
 * Delayed work, e.g. "re-check this job offer in 20 seconds".
 *
 * SCHEDULER=queue   Vercel Queues: send('dispatch', payload, { delaySeconds }) — durable, at-least-once,
 *                   consumed by app/api/queues/dispatch (registered in vercel.ts). Production default on Vercel.
 * SCHEDULER=inline  setTimeout in the current process. For local dev and tests only: a restart loses timers,
 *                   which the once-a-minute sweep (/api/cron/sweep) then repairs.
 * Handlers must be idempotent: a message can arrive twice, or after the job already moved on.
 */
export type Task = { topic: "dispatch"; jobId: string; seq: number };
type Handler = (t: Task) => Promise<void>;

declare global {
  var __fourgoTaskHandler: Handler | undefined;
}

export function onTask(handler: Handler) {
  globalThis.__fourgoTaskHandler = handler;
}

export function schedulerMode() {
  return process.env.SCHEDULER ?? (process.env.VERCEL ? "queue" : "inline");
}

export async function schedule(task: Task, delaySeconds: number) {
  if (schedulerMode() === "queue") {
    const { send } = await import("@vercel/queue");
    await send(task.topic, task, { delaySeconds: Math.max(0, Math.round(delaySeconds)), idempotencyKey: `${task.topic}:${task.jobId}:${task.seq}` });
    return;
  }
  const t = setTimeout(() => {
    const h = globalThis.__fourgoTaskHandler;
    if (h) h(task).catch((e) => console.error("[scheduler]", e));
  }, delaySeconds * 1000);
  t.unref?.();
}
