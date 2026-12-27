-- How a person works, leave requests, and the mark of the invented staff of the
-- test (docs/tervek/beosztas-keszito.md, "A dolgozó beállításai", "Szabadság";
-- docs/tervek/pi-teszt.md, "2. Kitalált személyzet"). No existing value changes;
-- a user may be without a password from now on, who cannot sign in.

-- CreateEnum
CREATE TYPE "Employment" AS ENUM ('FULL_TIME', 'PART_TIME');

-- CreateEnum
CREATE TYPE "WorkRhythm" AS ENUM ('THREE_TWO', 'FIXED');

-- CreateEnum
CREATE TYPE "ShiftPreference" AS ENUM ('MORNING', 'DAYTIME', 'AFTERNOON', 'NIGHT');

-- CreateEnum
CREATE TYPE "LeaveStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Qualification" ADD COLUMN     "invented" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "invented" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Training" ADD COLUMN     "invented" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "invented" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pausedByInvented" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "passwordHash" DROP NOT NULL;

-- CreateTable
CREATE TABLE "WorkSettings" (
    "userId" TEXT NOT NULL,
    "employment" "Employment" NOT NULL,
    "weeklyHours" INTEGER NOT NULL,
    "rhythm" "WorkRhythm" NOT NULL,
    "cycleStart" DATE,
    "preference" "ShiftPreference",
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkSettings_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "FixedWorkDay" (
    "userId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMinutes" INTEGER NOT NULL,
    "endMinutes" INTEGER NOT NULL,

    CONSTRAINT "FixedWorkDay_pkey" PRIMARY KEY ("userId","weekday")
);

-- CreateTable
CREATE TABLE "LeaveRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "firstDay" DATE NOT NULL,
    "lastDay" DATE NOT NULL,
    "note" TEXT,
    "status" "LeaveStatus" NOT NULL DEFAULT 'REQUESTED',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeaveRequest_userId_firstDay_idx" ON "LeaveRequest"("userId", "firstDay");

-- AddForeignKey
ALTER TABLE "WorkSettings" ADD CONSTRAINT "WorkSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FixedWorkDay" ADD CONSTRAINT "FixedWorkDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "WorkSettings"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

