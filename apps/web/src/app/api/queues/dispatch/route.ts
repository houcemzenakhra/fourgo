import { handleCallback } from "@vercel/queue";
import { onDispatchTask } from "@/lib/server/engine";

/**
 * Vercel Queues consumer for delayed dispatch checks (topic "dispatch", registered in vercel.ts).
 * Idempotent: a check for a job that moved on is a no-op. Poison messages are dropped after 5 tries.
 */
export const POST = handleCallback(async (message: { jobId: string; seq: number }) => {
  await onDispatchTask(message);
}, {
  retry: (_err, meta) => (meta.deliveryCount > 5 ? { acknowledge: true } : { afterSeconds: Math.min(60, 2 ** meta.deliveryCount) }),
});
