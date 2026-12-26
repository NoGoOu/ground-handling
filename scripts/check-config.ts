import { messages } from "@/lib/messages";
import { configProblems } from "@/lib/ops/config";

// Run before the migrations when the app starts (docs/spec/uzemeltetes.md,
// "Telepítés"): it stops the start while a setting of the mode is missing or
// wrong, and names the settings, never their values.

const problems = configProblems(process.env);
if (problems.length > 0) {
  console.error(messages.ops.config.failed);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(messages.ops.config.ok);
