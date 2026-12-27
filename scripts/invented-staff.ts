import "dotenv/config";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { defaultImportUser } from "@/lib/data/ikarus";
import { hasOtherStaff, loadStaff, removeStaff } from "@/lib/data/invented-staff";
import { prisma } from "@/lib/db";
import { isInside } from "@/lib/ikarus/folder";
import { inventedPeople } from "@/lib/invented-staff/generate";
import { readStaff, staffProblemText, type StaffRead } from "@/lib/invented-staff/sheets";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { inventedStaffAllowed } from "@/lib/ops/config";
import { gridsOf } from "@/lib/sheets/workbook";
import { toLocalDate } from "@/lib/time";

// The invented staff of the test (docs/tervek/pi-teszt.md, "2. Kitalált
// személyzet"):
//   npx tsx scripts/invented-staff.ts load [--file <kitöltött .xlsx a repón kívül>] [--apply] [--user <név>]
//   npx tsx scripts/invented-staff.ts remove [--apply]
// Without a file the whole staff is made up. Without --apply it is a dry run: the problems and the counts, and nothing written.

const t = messages.inventedStaff.command;
const REPOSITORY = path.resolve(import.meta.dirname, "..");

function option(name: string): string | null {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? (process.argv[at + 1] ?? null) : null;
}

function readFile(given: string): StaffRead {
  const file = path.resolve(given);
  if (!existsSync(file) || !statSync(file).isFile()) throw new Error(fmt(t.noFile, { file }));
  if (isInside(file, REPOSITORY)) throw new Error(t.insideRepo);
  const grids = gridsOf(readFileSync(file));
  if (!grids) throw new Error(messages.ruleSheets.errors.unreadable);
  return readStaff(grids);
}

async function load() {
  // "--file" without a name must not turn into a made-up staff.
  if (process.argv.includes("--file") && !option("file")) throw new Error(t.usage);
  const given = option("file");
  const read = given ? readFile(given) : inventedPeople();
  if (!given && (await hasOtherStaff(read))) throw new Error(t.otherStaff);

  const write = process.argv.includes("--apply");
  const username = option("user");
  const user = await defaultImportUser(username);
  if (!user) throw new Error(username ? fmt(messages.ikarus.noUser, { username }) : messages.ikarus.noAdmin);
  const { errors, warnings, counts } = await loadStaff(read, { userId: user.id, today: toLocalDate(new Date()), write });
  if (!counts) throw new Error([t.failed, ...errors.map((p) => `  ${staffProblemText(p)}`)].join("\n"));

  const { states } = counts;
  console.log(
    [
      write ? t.applied : t.dryRun,
      ...(warnings.length > 0 ? [t.warnings, ...warnings.map((p) => `  ${staffProblemText(p)}`)] : []),
      fmt(t.people, counts.people),
      fmt(t.paused, { count: counts.paused }),
      fmt(t.teams, counts.teams),
      fmt(t.qualifications, counts.qualifications),
      fmt(t.records, counts.records),
      fmt(t.states, { valid: states.VALID, expiring: states.EXPIRING, expired: states.EXPIRED, missing: states.MISSING }),
      fmt(t.leaves, counts.leaves),
      ...(write ? [] : [t.applyHint]),
    ].join("\n"),
  );
}

async function remove() {
  const write = process.argv.includes("--apply");
  const counts = await removeStaff(write);
  if (!counts) throw new Error(t.removeBlocked);
  if (counts.people + counts.teams + counts.qualifications + counts.resumed === 0) return console.log(t.nothing);
  console.log(
    [
      write ? t.removed : t.removeDryRun,
      fmt(t.removedPeople, {
        people: counts.people,
        teams: counts.teams,
        qualifications: counts.qualifications,
        records: counts.records,
        shifts: counts.shifts,
        leaves: counts.leaves,
      }),
      fmt(t.assignments, { count: counts.assignments }),
      fmt(t.resumed, { count: counts.resumed }),
      ...(counts.keptQualifications.length > 0 ? [fmt(t.kept, { codes: counts.keptQualifications.join(", ") })] : []),
      ...(counts.teamless.length > 0 ? [fmt(t.teamless, { names: counts.teamless.join(", ") })] : []),
      ...(write ? [] : [t.removeApplyHint]),
    ].join("\n"),
  );
}

async function main() {
  if (!inventedStaffAllowed(process.env)) throw new Error(t.refused);
  if (process.argv[2] === "load") return load();
  if (process.argv[2] === "remove") return remove();
  throw new Error(t.usage);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
