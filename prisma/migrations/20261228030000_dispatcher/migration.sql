-- The automatic dispatcher (docs/tervek/pi-teszt.md, "3. Automatikus kiosztó"),
-- off until switched on. What is assigned so far was assigned by hand, so it is
-- locked: the dispatcher leaves it alone.

-- CreateEnum
CREATE TYPE "DispatchReason" AS ENUM ('DAILY', 'OPEN', 'CONFLICT', 'SURPLUS', 'BALANCE', 'PAIRING');

-- AlterTable
ALTER TABLE "AdHocEvent" ALTER COLUMN "createdById" DROP NOT NULL;

-- AlterTable
ALTER TABLE "AdHocPlace" ADD COLUMN     "locked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "arrivalLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "departureLocked" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "DispatchSetting" (
    "stationId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "runningSince" TIMESTAMP(3),
    "lastRunAt" TIMESTAMP(3),
    "lastDay" DATE,
    "lastChanges" INTEGER NOT NULL DEFAULT 0,
    "lastOpen" JSONB,
    "lastErrorAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DispatchSetting_pkey" PRIMARY KEY ("stationId")
);

-- CreateTable
CREATE TABLE "DispatchLog" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "taskId" TEXT,
    "placeId" TEXT,
    "part" "WindowPart" NOT NULL,
    "label" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3),
    "fromAgentId" TEXT,
    "toAgentId" TEXT,
    "reason" "DispatchReason" NOT NULL,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DispatchLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DispatchLog_stationId_day_createdAt_idx" ON "DispatchLog"("stationId", "day", "createdAt");

-- CreateIndex
CREATE INDEX "DispatchLog_taskId_idx" ON "DispatchLog"("taskId");

-- CreateIndex
CREATE INDEX "DispatchLog_placeId_idx" ON "DispatchLog"("placeId");

-- AddForeignKey
ALTER TABLE "DispatchSetting" ADD CONSTRAINT "DispatchSetting_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchLog" ADD CONSTRAINT "DispatchLog_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchLog" ADD CONSTRAINT "DispatchLog_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchLog" ADD CONSTRAINT "DispatchLog_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "AdHocPlace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchLog" ADD CONSTRAINT "DispatchLog_fromAgentId_fkey" FOREIGN KEY ("fromAgentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchLog" ADD CONSTRAINT "DispatchLog_toAgentId_fkey" FOREIGN KEY ("toAgentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- The assignments so far
UPDATE "Task" SET "arrivalLocked" = "arrivalAgentId" IS NOT NULL, "departureLocked" = "departureAgentId" IS NOT NULL
WHERE "arrivalAgentId" IS NOT NULL OR "departureAgentId" IS NOT NULL;
UPDATE "AdHocPlace" SET "locked" = true WHERE "agentId" IS NOT NULL;
