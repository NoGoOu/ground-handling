-- The four window values and the segments of a task
-- (docs/tervek/feladat-idovonal.md, "Foglaltsági ablak: három eset", "Szakaszok").

-- CreateEnum
CREATE TYPE "SegmentCase" AS ENUM ('TURNAROUND', 'ARRIVAL_ONLY', 'DEPARTURE_ONLY');

-- AlterTable
ALTER TABLE "TurnaroundTemplate"
ADD COLUMN     "beforeArrivalMinutes" INTEGER,
ADD COLUMN     "afterArrivalMinutes" INTEGER,
ADD COLUMN     "beforeDepartureMinutes" INTEGER,
ADD COLUMN     "afterDepartureMinutes" INTEGER;

-- The existing templates keep their windows ("Átállás"); windowParams in
-- lib/snapshot.ts does the same to the snapshots of completed tasks. No
-- milestone is planned earlier than the one before it (time rule 3), so the
-- last arrival milestone is at the greatest offset.
UPDATE "TurnaroundTemplate" t SET
  "beforeArrivalMinutes" = t."travelMinutes",
  "afterArrivalMinutes" = t."travelMinutes" + GREATEST(0, (
    SELECT MAX(m."offsetMinutes") FROM "MilestoneDefinition" m
    WHERE m."templateId" = t."id" AND m."part" = 'ARRIVAL_PART' AND m."anchor" = 'ARRIVAL'
  )),
  "beforeDepartureMinutes" = t."departureReportMinutes" + t."travelMinutes",
  "afterDepartureMinutes" = t."postDepartureMinutes";

-- AlterTable
ALTER TABLE "TurnaroundTemplate"
ALTER COLUMN "beforeArrivalMinutes" SET NOT NULL,
ALTER COLUMN "afterArrivalMinutes" SET NOT NULL,
ALTER COLUMN "beforeDepartureMinutes" SET NOT NULL,
ALTER COLUMN "afterDepartureMinutes" SET NOT NULL,
DROP COLUMN "travelMinutes",
DROP COLUMN "postDepartureMinutes",
DROP COLUMN "departureReportMinutes";

-- CreateTable
CREATE TABLE "TemplateSegment" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "case" "SegmentCase" NOT NULL,
    "parentId" TEXT,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "startAnchor" "MilestoneAnchor" NOT NULL,
    "startOffsetMinutes" INTEGER NOT NULL,
    "endAnchor" "MilestoneAnchor" NOT NULL,
    "endOffsetMinutes" INTEGER NOT NULL,
    "startMilestoneId" TEXT,
    "endMilestoneId" TEXT,

    CONSTRAINT "TemplateSegment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TemplateSegment_templateId_idx" ON "TemplateSegment"("templateId");

-- CreateIndex
CREATE INDEX "TemplateSegment_parentId_idx" ON "TemplateSegment"("parentId");

-- AddForeignKey
ALTER TABLE "TemplateSegment" ADD CONSTRAINT "TemplateSegment_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "TurnaroundTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateSegment" ADD CONSTRAINT "TemplateSegment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "TemplateSegment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateSegment" ADD CONSTRAINT "TemplateSegment_startMilestoneId_fkey" FOREIGN KEY ("startMilestoneId") REFERENCES "MilestoneDefinition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateSegment" ADD CONSTRAINT "TemplateSegment_endMilestoneId_fkey" FOREIGN KEY ("endMilestoneId") REFERENCES "MilestoneDefinition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

