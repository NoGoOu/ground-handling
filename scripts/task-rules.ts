import "dotenv/config";
import { reevaluateFrom } from "@/lib/data/task-rules";
import { prisma } from "@/lib/db";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { pastReevaluationAllowed } from "@/lib/ops/config";
import { parseLocalDate } from "@/lib/time";

// The task rules on the flights that are gone (docs/tervek/szerver.md, "A mintanap"):
//   npx tsx scripts/task-rules.ts reevaluate --from ÉÉÉÉ-HH-NN [--apply]
// Without --apply it is a dry run. It prints counts only.

const t = messages.taskRulesCommand;

async function main() {
  if (!pastReevaluationAllowed(process.env)) throw new Error(t.refused);
  const [command, ...args] = process.argv.slice(2);
  const at = args.indexOf("--from");
  const known = args.every((arg, i) => arg === "--apply" || arg === "--from" || (at >= 0 && i === at + 1));
  if (command !== "reevaluate" || at < 0 || !known) throw new Error(t.usage);
  const from = args[at + 1] ?? "";
  if (!parseLocalDate(from)) throw new Error(t.badDate);

  const write = args.includes("--apply");
  const { flights, started, empty, tasks } = await reevaluateFrom(from, { write });
  console.log(
    [
      write ? t.applied : t.dryRun,
      fmt(t.flights, { flights, started }),
      fmt(t.tasks, { ...tasks }),
      ...(empty > 0 ? [fmt(t.empty, { count: empty })] : []),
      ...(write ? [] : [t.applyHint]),
    ].join("\n"),
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
