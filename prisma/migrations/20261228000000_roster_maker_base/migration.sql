-- CreateEnum
CREATE TYPE "CalendarDayKind" AS ENUM ('HOLIDAY', 'REST_DAY', 'WORKDAY');

-- AlterTable
ALTER TABLE "PlanningSetting" ADD COLUMN     "breakEarliestMinutes" INTEGER NOT NULL DEFAULT 180,
ADD COLUMN     "breakLatestMinutes" INTEGER NOT NULL DEFAULT 360,
ADD COLUMN     "extraBreakAfterMinutes" INTEGER NOT NULL DEFAULT 540,
ADD COLUMN     "extraBreakMinutes" INTEGER NOT NULL DEFAULT 25;

-- CreateTable
CREATE TABLE "ShiftSegmentTraining" (
    "segmentId" TEXT NOT NULL,
    "trainingId" TEXT NOT NULL,

    CONSTRAINT "ShiftSegmentTraining_pkey" PRIMARY KEY ("segmentId","trainingId")
);

-- CreateTable
CREATE TABLE "RosterSetting" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "dailyRestMinutes" INTEGER NOT NULL DEFAULT 660,
    "frameMonths" INTEGER NOT NULL DEFAULT 1,
    "breakIsWork" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DaypartMinimum" (
    "stationId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "daypart" "ShiftPreference" NOT NULL,
    "people" INTEGER NOT NULL,

    CONSTRAINT "DaypartMinimum_pkey" PRIMARY KEY ("stationId","weekday","daypart")
);

-- CreateTable
CREATE TABLE "CalendarDay" (
    "date" DATE NOT NULL,
    "kind" "CalendarDayKind" NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarDay_pkey" PRIMARY KEY ("date")
);

-- CreateIndex
CREATE INDEX "ShiftSegmentTraining_trainingId_idx" ON "ShiftSegmentTraining"("trainingId");

-- CreateIndex
CREATE UNIQUE INDEX "RosterSetting_stationId_key" ON "RosterSetting"("stationId");

-- AddForeignKey
ALTER TABLE "ShiftSegmentTraining" ADD CONSTRAINT "ShiftSegmentTraining_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "ShiftSegment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftSegmentTraining" ADD CONSTRAINT "ShiftSegmentTraining_trainingId_fkey" FOREIGN KEY ("trainingId") REFERENCES "Training"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterSetting" ADD CONSTRAINT "RosterSetting_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DaypartMinimum" ADD CONSTRAINT "DaypartMinimum_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- The plan days already calculated keep the break rule they were made with
-- (docs/spec/tervezo.md, "Tervezési beállítások").
UPDATE "PlanDay"
SET "settings" = "settings" || '{"extraBreakMinutes": 0, "extraBreakAfterMinutes": 1440, "breakEarliestMinutes": 0, "breakLatestMinutes": 1440}'::jsonb
WHERE jsonb_typeof("settings") = 'object' AND NOT "settings" ? 'extraBreakMinutes';
