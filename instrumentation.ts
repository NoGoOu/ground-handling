/** Runs once when the server starts: the monthly run of the roster maker (docs/tervek/beosztas-keszito.md, "A beosztás elkészítése"). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { startMonthlyRun } = await import("@/lib/ops/monthly-run");
  startMonthlyRun();
}
