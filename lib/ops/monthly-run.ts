import { markMonthlyError, runMonthly, RosterRunFailure } from "@/lib/data/roster-maker";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";

// Looks every few minutes whether the monthly run of the roster maker has
// something to do (docs/tervek/beosztas-keszito.md, "A beosztás elkészítése").
// What is done is in the database, so a restart makes up for what was missed
// and does nothing twice. The log has counts only.

const CHECK_MS = 5 * 60_000;
const FIRST_CHECK_MS = 20_000;
const RETRY_MS = 60 * 60_000;

const t = messages.rosterMaker;
const started = globalThis as unknown as { monthlyRun?: boolean };

let running = false;
let retryAt = 0;

async function check(): Promise<void> {
  const now = new Date();
  if (running || now.getTime() < retryAt) return;
  running = true;
  try {
    for (const { month, step, shifts } of await runMonthly(now)) console.log(fmt(t.log[step], { month, shifts }));
    retryAt = 0;
  } catch (error) {
    retryAt = now.getTime() + RETRY_MS;
    console.error(fmt(t.log.failed, { reason: error instanceof RosterRunFailure ? t.errors[error.reason] : t.log.unknown }));
    // The database itself may be away.
    await markMonthlyError(now).catch(() => undefined);
  } finally {
    running = false;
  }
}

export function startMonthlyRun(): void {
  if (started.monthlyRun) return;
  started.monthlyRun = true;
  setTimeout(check, FIRST_CHECK_MS).unref();
  setInterval(check, CHECK_MS).unref();
}
