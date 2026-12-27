import { markMonthlyError, runMonthly, RosterRunFailure } from "@/lib/data/roster-maker";
import { recordSimulatedTrainings } from "@/lib/data/simulated-training";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { inventedStaffAllowed } from "@/lib/ops/config";

// What the app does on its own: every few minutes it looks whether the monthly
// run of the roster maker has something to do (docs/tervek/beosztas-keszito.md,
// "A beosztás elkészítése"), and in the test modes the simulation of the
// invented staff (docs/tervek/pi-teszt.md, "2. Kitalált személyzet"). What is
// done is in the database, so a restart makes up for what was missed and does
// nothing twice. The log has counts only.

const CHECK_MS = 5 * 60_000;
const FIRST_CHECK_MS = 20_000;
const RETRY_MS = 60 * 60_000;

const t = messages.rosterMaker;
const s = messages.inventedStaff.simulation;

async function monthlyRun(now: Date): Promise<void> {
  try {
    for (const { month, step, shifts } of await runMonthly(now)) console.log(fmt(t.log[step], { month, shifts }));
  } catch (error) {
    console.error(fmt(t.log.failed, { reason: error instanceof RosterRunFailure ? t.errors[error.reason] : t.log.unknown }));
    // The database itself may be away.
    await markMonthlyError(now).catch(() => undefined);
    throw error;
  }
}

async function simulation(now: Date): Promise<void> {
  if (!inventedStaffAllowed(process.env)) return;
  try {
    const count = await recordSimulatedTrainings(now);
    if (count > 0) console.log(fmt(s.recorded, { count }));
  } catch (error) {
    console.error(s.failed);
    throw error;
  }
}

/** A job that never runs twice at once, and waits an hour after a failure. */
function repeated(job: (now: Date) => Promise<void>): () => Promise<void> {
  let running = false;
  let retryAt = 0;
  return async () => {
    const now = new Date();
    if (running || now.getTime() < retryAt) return;
    running = true;
    try {
      await job(now);
      retryAt = 0;
    } catch {
      retryAt = now.getTime() + RETRY_MS;
    } finally {
      running = false;
    }
  };
}

const started = globalThis as unknown as { backgroundJobs?: boolean };

export function startBackgroundJobs(): void {
  if (started.backgroundJobs) return;
  started.backgroundJobs = true;
  for (const job of [repeated(monthlyRun), repeated(simulation)]) {
    setTimeout(job, FIRST_CHECK_MS).unref();
    setInterval(job, CHECK_MS).unref();
  }
}
