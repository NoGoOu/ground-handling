-- CreateEnum
CREATE TYPE "RosterSlotKind" AS ENUM ('FIXED', 'MINIMUM', 'FLIGHTS');

-- AlterTable
ALTER TABLE "Publication" ALTER COLUMN "publishedById" DROP NOT NULL;

-- AlterTable
ALTER TABLE "RosterSetting" ADD COLUMN     "enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "enabledAt" TIMESTAMP(3),
ADD COLUMN     "lastErrorAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Shift" ADD COLUMN     "rosterDayId" TEXT;

-- CreateTable
CREATE TABLE "RosterMonth" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "madeAt" TIMESTAMP(3),
    "madeById" TEXT,
    "draftedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "notes" JSONB,

    CONSTRAINT "RosterMonth_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RosterDay" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "handPlanned" BOOLEAN NOT NULL DEFAULT false,
    "sourceDate" DATE,
    "calculatedAt" TIMESTAMP(3),

    CONSTRAINT "RosterDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RosterSlot" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "kind" "RosterSlotKind" NOT NULL,
    "daypart" "ShiftPreference" NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "busyMinutes" INTEGER NOT NULL,
    "requires" TEXT[],
    "userId" TEXT,
    "reasons" JSONB,

    CONSTRAINT "RosterSlot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RosterMonth_stationId_month_key" ON "RosterMonth"("stationId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "RosterDay_stationId_date_key" ON "RosterDay"("stationId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "RosterSlot_dayId_number_key" ON "RosterSlot"("dayId", "number");

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_rosterDayId_fkey" FOREIGN KEY ("rosterDayId") REFERENCES "RosterDay"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterMonth" ADD CONSTRAINT "RosterMonth_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterMonth" ADD CONSTRAINT "RosterMonth_madeById_fkey" FOREIGN KEY ("madeById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterDay" ADD CONSTRAINT "RosterDay_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterSlot" ADD CONSTRAINT "RosterSlot_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "RosterDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterSlot" ADD CONSTRAINT "RosterSlot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

