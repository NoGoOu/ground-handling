/** Runs once when the server starts: what the app does on its own (lib/ops/background.ts). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { startBackgroundJobs } = await import("@/lib/ops/background");
  startBackgroundJobs();
}
