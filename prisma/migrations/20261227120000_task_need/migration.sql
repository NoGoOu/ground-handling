-- The tasks follow the rules (docs/tervek/feladat-szabalyok.md, "Kiértékelés").
-- A template is now a version put together from the rules, so its name may repeat.

-- AlterEnum
ALTER TYPE "FlightEventKind" ADD VALUE 'HANDLED_PARTS';

-- DropIndex
DROP INDEX "TurnaroundTemplate_airlineId_name_key";

-- AlterTable
ALTER TABLE "FlightEvent" ADD COLUMN     "handledParts" "HandledParts";

-- CreateIndex
CREATE INDEX "TurnaroundTemplate_airlineId_taskTypeId_idx" ON "TurnaroundTemplate"("airlineId", "taskTypeId");


-- The rule of the tasks made since the rules came.
UPDATE "Task" k SET "ruleId" = r."id"
FROM "Flight" f, "TaskRule" r, "TaskRuleAirline" ra
WHERE k."ruleId" IS NULL AND f."id" = k."flightId" AND r."taskTypeId" = k."taskTypeId"
  AND ra."ruleId" = r."id" AND ra."airlineId" = f."airlineId" AND NOT ra."excluded";
