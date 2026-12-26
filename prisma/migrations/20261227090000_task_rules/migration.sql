-- Task rules: which flight needs which tasks
-- (docs/tervek/feladat-szabalyok.md, "Adatok"). Nothing is removed.

-- CreateEnum
CREATE TYPE "AirlineHandling" AS ENUM ('YES', 'NO', 'PAX_ONLY', 'CARGO_ONLY');

-- CreateEnum
CREATE TYPE "AirlineCharacter" AS ENUM ('PAX', 'CARGO', 'MIXED');

-- CreateEnum
CREATE TYPE "HandledParts" AS ENUM ('BOTH', 'ARRIVAL', 'DEPARTURE');

-- CreateEnum
CREATE TYPE "FlightCharacter" AS ENUM ('ANY', 'PAX', 'CARGO');

-- CreateEnum
CREATE TYPE "StandCondition" AS ENUM ('ANY', 'BRIDGE', 'NO_BRIDGE');

-- CreateEnum
CREATE TYPE "TaskNeed" AS ENUM ('NEEDED', 'SURPLUS', 'NOT_NEEDED');

-- DropIndex
DROP INDEX "Task_flightId_taskTypeId_key";

-- AlterTable
ALTER TABLE "Airline" ADD COLUMN     "character" "AirlineCharacter" NOT NULL DEFAULT 'PAX',
ADD COLUMN     "handledParts" "HandledParts" NOT NULL DEFAULT 'BOTH',
ADD COLUMN     "handling" "AirlineHandling" NOT NULL DEFAULT 'NO';

-- AlterTable
ALTER TABLE "Flight" ADD COLUMN     "handledParts" "HandledParts",
ADD COLUMN     "primaryFallback" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "need" "TaskNeed" NOT NULL DEFAULT 'NEEDED',
ADD COLUMN     "number" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "ruleId" TEXT;

-- CreateTable
CREATE TABLE "Stand" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "bridge" BOOLEAN,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "stationId" TEXT NOT NULL DEFAULT 'station-bud',

    CONSTRAINT "Stand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AircraftType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "cargo" BOOLEAN,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AircraftType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MilestoneSet" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MilestoneSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MilestoneSetItem" (
    "id" TEXT NOT NULL,
    "setId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "anchor" "MilestoneAnchor" NOT NULL,
    "offsetMinutes" INTEGER NOT NULL,
    "required" BOOLEAN NOT NULL,
    "part" "MilestonePart" NOT NULL,

    CONSTRAINT "MilestoneSetItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskRule" (
    "id" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "allAirlines" BOOLEAN NOT NULL DEFAULT false,
    "character" "FlightCharacter" NOT NULL DEFAULT 'ANY',
    "stand" "StandCondition" NOT NULL DEFAULT 'ANY',
    "missingQualificationId" TEXT,
    "taskTypeId" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "arrivalPart" BOOLEAN NOT NULL DEFAULT true,
    "departurePart" BOOLEAN NOT NULL DEFAULT true,
    "milestoneSetId" TEXT NOT NULL,
    "minTurnaroundMinutes" INTEGER NOT NULL,
    "beforeArrivalMinutes" INTEGER NOT NULL,
    "afterArrivalMinutes" INTEGER NOT NULL,
    "beforeDepartureMinutes" INTEGER NOT NULL,
    "afterDepartureMinutes" INTEGER NOT NULL,
    "minBreakMinutes" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "stationId" TEXT NOT NULL DEFAULT 'station-bud',

    CONSTRAINT "TaskRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskRuleAirline" (
    "ruleId" TEXT NOT NULL,
    "airlineId" TEXT NOT NULL,
    "excluded" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TaskRuleAirline_pkey" PRIMARY KEY ("ruleId","airlineId")
);

-- CreateTable
CREATE TABLE "RuleRequirement" (
    "ruleId" TEXT NOT NULL,
    "part" "MilestonePart" NOT NULL,
    "qualificationId" TEXT NOT NULL,

    CONSTRAINT "RuleRequirement_pkey" PRIMARY KEY ("ruleId","part","qualificationId")
);

-- CreateTable
CREATE TABLE "AirlineTime" (
    "id" TEXT NOT NULL,
    "airlineId" TEXT NOT NULL,
    "character" "FlightCharacter" NOT NULL DEFAULT 'ANY',
    "taskTypeId" TEXT NOT NULL,
    "milestoneSetId" TEXT,
    "minTurnaroundMinutes" INTEGER,
    "beforeArrivalMinutes" INTEGER,
    "afterArrivalMinutes" INTEGER,
    "beforeDepartureMinutes" INTEGER,
    "afterDepartureMinutes" INTEGER,
    "minBreakMinutes" INTEGER,
    "segments" JSONB,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "stationId" TEXT NOT NULL DEFAULT 'station-bud',

    CONSTRAINT "AirlineTime_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeRequirement" (
    "timeId" TEXT NOT NULL,
    "part" "MilestonePart" NOT NULL,
    "qualificationId" TEXT NOT NULL,

    CONSTRAINT "TimeRequirement_pkey" PRIMARY KEY ("timeId","part","qualificationId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Stand_stationId_code_key" ON "Stand"("stationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "AircraftType_code_key" ON "AircraftType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "MilestoneSet_name_key" ON "MilestoneSet"("name");

-- CreateIndex
CREATE UNIQUE INDEX "MilestoneSetItem_setId_code_key" ON "MilestoneSetItem"("setId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "TaskRule_name_key" ON "TaskRule"("name");

-- CreateIndex
CREATE INDEX "TaskRule_stationId_idx" ON "TaskRule"("stationId");

-- CreateIndex
CREATE INDEX "AirlineTime_stationId_idx" ON "AirlineTime"("stationId");

-- CreateIndex
CREATE UNIQUE INDEX "AirlineTime_airlineId_character_taskTypeId_key" ON "AirlineTime"("airlineId", "character", "taskTypeId");

-- CreateIndex
CREATE INDEX "Task_ruleId_idx" ON "Task"("ruleId");

-- CreateIndex
CREATE UNIQUE INDEX "Task_flightId_taskTypeId_number_key" ON "Task"("flightId", "taskTypeId", "number");

-- AddForeignKey
ALTER TABLE "Stand" ADD CONSTRAINT "Stand_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MilestoneSetItem" ADD CONSTRAINT "MilestoneSetItem_setId_fkey" FOREIGN KEY ("setId") REFERENCES "MilestoneSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRule" ADD CONSTRAINT "TaskRule_missingQualificationId_fkey" FOREIGN KEY ("missingQualificationId") REFERENCES "Qualification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRule" ADD CONSTRAINT "TaskRule_taskTypeId_fkey" FOREIGN KEY ("taskTypeId") REFERENCES "TaskType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRule" ADD CONSTRAINT "TaskRule_milestoneSetId_fkey" FOREIGN KEY ("milestoneSetId") REFERENCES "MilestoneSet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRule" ADD CONSTRAINT "TaskRule_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRuleAirline" ADD CONSTRAINT "TaskRuleAirline_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "TaskRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRuleAirline" ADD CONSTRAINT "TaskRuleAirline_airlineId_fkey" FOREIGN KEY ("airlineId") REFERENCES "Airline"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RuleRequirement" ADD CONSTRAINT "RuleRequirement_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "TaskRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RuleRequirement" ADD CONSTRAINT "RuleRequirement_qualificationId_fkey" FOREIGN KEY ("qualificationId") REFERENCES "Qualification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AirlineTime" ADD CONSTRAINT "AirlineTime_airlineId_fkey" FOREIGN KEY ("airlineId") REFERENCES "Airline"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AirlineTime" ADD CONSTRAINT "AirlineTime_taskTypeId_fkey" FOREIGN KEY ("taskTypeId") REFERENCES "TaskType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AirlineTime" ADD CONSTRAINT "AirlineTime_milestoneSetId_fkey" FOREIGN KEY ("milestoneSetId") REFERENCES "MilestoneSet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AirlineTime" ADD CONSTRAINT "AirlineTime_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeRequirement" ADD CONSTRAINT "TimeRequirement_timeId_fkey" FOREIGN KEY ("timeId") REFERENCES "AirlineTime"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeRequirement" ADD CONSTRAINT "TimeRequirement_qualificationId_fkey" FOREIGN KEY ("qualificationId") REFERENCES "Qualification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "TaskRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- The settings the airlines have now, as rules and times, so that their flights
-- get the same tasks as before ("Lépésterv" 1). lib/data/task-rules.ts does the
-- same to the airlines of the demo data.

-- For now only Ryanair is handled, and the made-up airline of the demo data.
UPDATE "Airline" SET "handling" = 'YES' WHERE "iataCode" = 'FR' OR ("iataCode" = 'ZZ' AND "name" = 'Demo Fapados');

INSERT INTO "MilestoneSet" ("id", "name", "updatedAt")
SELECT t."id", a."iataCode" || ' ' || t."name", CURRENT_TIMESTAMP
FROM "TurnaroundTemplate" t JOIN "Airline" a ON a."id" = t."airlineId";

INSERT INTO "MilestoneSetItem" ("id", "setId", "order", "code", "name", "anchor", "offsetMinutes", "required", "part")
SELECT gen_random_uuid()::text, m."templateId", m."order", m."code", m."name", m."anchor", m."offsetMinutes", m."required", m."part"
FROM "MilestoneDefinition" m;

-- One rule for each task type of an airline, the primary one first.
INSERT INTO "TaskRule" ("id", "order", "name", "active", "taskTypeId", "isPrimary", "arrivalPart", "departurePart", "milestoneSetId",
  "minTurnaroundMinutes", "beforeArrivalMinutes", "afterArrivalMinutes", "beforeDepartureMinutes", "afterDepartureMinutes", "minBreakMinutes",
  "updatedAt", "stationId")
SELECT x."id", 10 * row_number() OVER (ORDER BY a."iataCode", x."isPrimary" DESC, k."code"), a."iataCode" || ' – ' || k."name", x."active",
  x."taskTypeId", x."isPrimary", t."arrivalPart", t."departurePart", t."id",
  t."minTurnaroundMinutes", t."beforeArrivalMinutes", t."afterArrivalMinutes", t."beforeDepartureMinutes", t."afterDepartureMinutes", t."minBreakMinutes",
  CURRENT_TIMESTAMP, x."stationId"
FROM "AirlineTaskType" x
JOIN "Airline" a ON a."id" = x."airlineId"
JOIN "TaskType" k ON k."id" = x."taskTypeId"
JOIN "TurnaroundTemplate" t ON t."id" = x."templateId";

INSERT INTO "TaskRuleAirline" ("ruleId", "airlineId") SELECT x."id", x."airlineId" FROM "AirlineTaskType" x;

INSERT INTO "RuleRequirement" ("ruleId", "part", "qualificationId")
SELECT r."airlineTaskTypeId", r."part", r."qualificationId" FROM "TaskRequirement" r;

-- The same values as the airline's own times: these are the ones it edits.
INSERT INTO "AirlineTime" ("id", "airlineId", "taskTypeId", "milestoneSetId",
  "minTurnaroundMinutes", "beforeArrivalMinutes", "afterArrivalMinutes", "beforeDepartureMinutes", "afterDepartureMinutes", "minBreakMinutes",
  "segments", "updatedAt", "stationId")
SELECT x."id", x."airlineId", x."taskTypeId", t."id",
  t."minTurnaroundMinutes", t."beforeArrivalMinutes", t."afterArrivalMinutes", t."beforeDepartureMinutes", t."afterDepartureMinutes", t."minBreakMinutes",
  (
    SELECT jsonb_agg(jsonb_build_object(
      'id', s."id", 'case', s."case", 'parentId', s."parentId", 'order', s."order", 'name', s."name", 'color', s."color",
      'start', jsonb_build_object('anchor', s."startAnchor", 'offsetMinutes', s."startOffsetMinutes", 'milestoneCode', ms."code"),
      'end', jsonb_build_object('anchor', s."endAnchor", 'offsetMinutes', s."endOffsetMinutes", 'milestoneCode', me."code")
    ) ORDER BY s."case", s."order")
    FROM "TemplateSegment" s
    LEFT JOIN "MilestoneDefinition" ms ON ms."id" = s."startMilestoneId"
    LEFT JOIN "MilestoneDefinition" me ON me."id" = s."endMilestoneId"
    WHERE s."templateId" = t."id"
  ),
  CURRENT_TIMESTAMP, x."stationId"
FROM "AirlineTaskType" x JOIN "TurnaroundTemplate" t ON t."id" = x."templateId";

INSERT INTO "TimeRequirement" ("timeId", "part", "qualificationId")
SELECT r."airlineTaskTypeId", r."part", r."qualificationId" FROM "TaskRequirement" r;

-- The rule of the tasks there are.
UPDATE "Task" k SET "ruleId" = x."id"
FROM "Flight" f, "AirlineTaskType" x
WHERE f."id" = k."flightId" AND x."airlineId" = f."airlineId" AND x."taskTypeId" = k."taskTypeId";
