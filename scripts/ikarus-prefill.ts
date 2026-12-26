import "dotenv/config";
import { existsSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadSetup } from "@/lib/data/rule-setup";
import { prisma } from "@/lib/db";
import { isInside } from "@/lib/ikarus/folder";
import { foldSnapshot, legsOf, type LegState } from "@/lib/ikarus/merge";
import { prefill } from "@/lib/ikarus/prefill";
import { eachSnapshot } from "@/lib/ikarus/read";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { ikarusAllowed } from "@/lib/ops/config";
import { writeWorkbook } from "@/lib/rule-sheets/workbook";

// The airline workbook filled in from the AODB backup
// (docs/tervek/feladat-szabalyok.md, "Beolvasás Excelből"):
//   npx tsx scripts/ikarus-prefill.ts --dir <a mentés mappája> --out <új .xlsx fájl a repón kívül>
// The file is written outside the repository only; nothing is printed but counts.

const t = messages.ikarus;
const REPOSITORY = path.resolve(import.meta.dirname, "..");

function option(name: string): string | null {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? (process.argv[at + 1] ?? null) : null;
}

async function main() {
  if (!ikarusAllowed(process.env)) throw new Error(t.refused);
  const [dir, out] = [option("dir"), option("out")];
  if (!dir || !out || !out.toLowerCase().endsWith(".xlsx")) throw new Error(t.prefillUsage);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(fmt(t.noDir, { dir }));
  const file = path.resolve(out);
  if (isInside(file, REPOSITORY)) throw new Error(t.prefillInsideRepo);
  if (existsSync(file)) throw new Error(fmt(t.prefillExists, { file }));

  const state: LegState = new Map();
  for (const { parsed } of eachSnapshot(dir)) if (parsed.ok) foldSnapshot(state, parsed.snapshot);
  if (state.size === 0) throw new Error(t.noSnapshots);
  const { setup: current } = await loadSetup();
  const { setup, info } = prefill(current, legsOf(state));
  writeFileSync(file, writeWorkbook(setup, info), { flag: "wx" });
  console.log(
    fmt(t.prefillDone, {
      file,
      airlines: setup.airlines.length,
      newAirlines: setup.airlines.length - current.airlines.length,
      stands: setup.stands.length,
      types: setup.aircraftTypes.length,
      flights: state.size,
    }),
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
