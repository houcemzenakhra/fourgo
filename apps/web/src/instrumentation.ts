/** Runs once per server instance before the first request. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { onTask, schedulerMode } = await import("@fourgo/services/scheduler");
  const { onDispatchTask, sweep } = await import("@/lib/server/engine");
  // In-process scheduler (local dev / self-hosted): run delayed dispatch checks and the 1-minute sweep here.
  if (schedulerMode() === "inline") {
    onTask(async (t) => onDispatchTask(t));
    const g = globalThis as unknown as { __fourgoSweep?: NodeJS.Timeout };
    if (!g.__fourgoSweep) {
      g.__fourgoSweep = setInterval(() => sweep().catch((e) => console.error("[sweep]", e)), 60_000);
      g.__fourgoSweep.unref?.();
    }
  }
  if (process.env.SIMULATOR === "1") {
    const { startSimulator } = await import("@/lib/server/simulator");
    startSimulator();
  }
}
