import { markMonthlyError, runMonthly, RosterRunFailure } from "@/lib/data/roster-maker";
import { recordSimulatedTrainings } from "@/lib/data/simulated-training";
import { runDueDispatch } from "@/lib/data/dispatch";
import { DISPATCH } from "@/lib/dispatch/limits";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { inventedStaffAllowed } from "@/lib/ops/config";

// What the app does on its own: every few minutes it looks whether the monthly
// run of the roster maker has something to do (docs/tervek/beosztas-keszito.md,
// "A beosztás elkészítése"), and in the test modes the simulation of the
// invented staff (docs/tervek/pi-teszt.md, "2. Kitalált személyzet"); the
// automatic dispatcher (docs/tervek/pi-teszt.md, "Mikor fut"). What is
// done is in the database, so a restart makes up for what was missed and does
// nothing twice. The log has counts only.

const CHECK_MS = 5 * 60_000;
const FIRST_CHECK_MS = 20_000;
const RETRY_MS = 60 * 60_000;
// The dispatcher looks more often, to follow the Ikarus refresh; when it runs is
// decided by lib/dispatch/due.ts.
const DISPATCH_CHECK_MS = 15_000;
const DISPATCH_RETRY_MS = DISPATCH.roundMinutes * 60_000;

const t = messages.rosterMaker;
const s = messages.inventedStaff.simulation;
const d = messages.dispatch.log;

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

async function dispatching(now: Date): Promise<void> {
  try {
    const done = await runDueDispatch(now);
    if (done && done.changes > 0) console.log(fmt(d.done, done));
  } catch (error) {
    console.error(d.failed);
    throw error;
  }
}

/** A job that never runs twice at once, and waits after a failure. */
function repeated(job: (now: Date) => Promise<void>, retryMs = RETRY_MS): () => Promise<void> {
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
      retryAt = now.getTime() + retryMs;
    } finally {
      running = false;
    }
  };
}

const started = globalThis as unknown as { backgroundJobs?: boolean };

export function startBackgroundJobs(): void {
  if (started.backgroundJobs) return;
  started.backgroundJobs = true;
  for (const [job, every] of [
    [repeated(monthlyRun), CHECK_MS],
    [repeated(simulation), CHECK_MS],
    [repeated(dispatching, DISPATCH_RETRY_MS), DISPATCH_CHECK_MS],
  ] as const) {
    setTimeout(job, FIRST_CHECK_MS).unref();
    setInterval(job, every).unref();
  }
}
