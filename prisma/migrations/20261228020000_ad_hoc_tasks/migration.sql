-- Ad hoc tasks (docs/tervek/adhoc-feladatok.md): work not tied to a flight, in
-- tables of its own, its task type, and who may make them.

-- CreateEnum
CREATE TYPE "AdHocMoment" AS ENUM ('START', 'END');

-- CreateEnum
CREATE TYPE "AdHocEventKind" AS ENUM ('CREATED', 'CHANGED', 'DELETED', 'ASSIGNED');

-- CreateTable
CREATE TABLE "AdHocTask" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "taskTypeId" TEXT NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "travelBeforeMinutes" INTEGER NOT NULL DEFAULT 0,
    "travelAfterMinutes" INTEGER NOT NULL DEFAULT 0,
    "location" TEXT,
    "flightId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "stationId" TEXT NOT NULL DEFAULT 'station-bud',

    CONSTRAINT "AdHocTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdHocPlace" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "TaskStatus" NOT NULL DEFAULT 'PLANNED',
    "agentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdHocPlace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdHocRecord" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "moment" "AdHocMoment" NOT NULL,
    "actualTime" TIMESTAMP(3) NOT NULL,
    "recordedById" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "AdHocRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdHocRequirement" (
    "taskId" TEXT NOT NULL,
    "qualificationId" TEXT NOT NULL,

    CONSTRAINT "AdHocRequirement_pkey" PRIMARY KEY ("taskId","qualificationId")
);

-- CreateTable
CREATE TABLE "AdHocEvent" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "kind" "AdHocEventKind" NOT NULL,
    "changes" JSONB,
    "placeNumber" INTEGER,
    "fromAgentId" TEXT,
    "toAgentId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdHocEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdHocTask_start_idx" ON "AdHocTask"("start");

-- CreateIndex
CREATE INDEX "AdHocTask_flightId_idx" ON "AdHocTask"("flightId");

-- CreateIndex
CREATE INDEX "AdHocTask_stationId_idx" ON "AdHocTask"("stationId");

-- CreateIndex
CREATE INDEX "AdHocPlace_agentId_idx" ON "AdHocPlace"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "AdHocPlace_taskId_number_key" ON "AdHocPlace"("taskId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "AdHocPlace_taskId_agentId_key" ON "AdHocPlace"("taskId", "agentId");

-- CreateIndex
CREATE UNIQUE INDEX "AdHocRecord_placeId_moment_key" ON "AdHocRecord"("placeId", "moment");

-- CreateIndex
CREATE INDEX "AdHocEvent_taskId_createdAt_idx" ON "AdHocEvent"("taskId", "createdAt");

-- AddForeignKey
ALTER TABLE "AdHocTask" ADD CONSTRAINT "AdHocTask_taskTypeId_fkey" FOREIGN KEY ("taskTypeId") REFERENCES "TaskType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocTask" ADD CONSTRAINT "AdHocTask_flightId_fkey" FOREIGN KEY ("flightId") REFERENCES "Flight"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocTask" ADD CONSTRAINT "AdHocTask_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocTask" ADD CONSTRAINT "AdHocTask_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocPlace" ADD CONSTRAINT "AdHocPlace_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AdHocTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocPlace" ADD CONSTRAINT "AdHocPlace_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocRecord" ADD CONSTRAINT "AdHocRecord_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "AdHocPlace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocRecord" ADD CONSTRAINT "AdHocRecord_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocRecord" ADD CONSTRAINT "AdHocRecord_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocRequirement" ADD CONSTRAINT "AdHocRequirement_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AdHocTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocRequirement" ADD CONSTRAINT "AdHocRequirement_qualificationId_fkey" FOREIGN KEY ("qualificationId") REFERENCES "Qualification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocEvent" ADD CONSTRAINT "AdHocEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AdHocTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocEvent" ADD CONSTRAINT "AdHocEvent_fromAgentId_fkey" FOREIGN KEY ("fromAgentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocEvent" ADD CONSTRAINT "AdHocEvent_toAgentId_fkey" FOREIGN KEY ("toAgentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdHocEvent" ADD CONSTRAINT "AdHocEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The work ends after it starts, and the travel is not negative.
ALTER TABLE "AdHocTask" ADD CONSTRAINT "AdHocTask_times_check"
  CHECK ("end" > "start" AND "travelBeforeMinutes" >= 0 AND "travelAfterMinutes" >= 0);

-- The base task type of these tasks, with a fixed id (lib/data/task-types.ts).
INSERT INTO "TaskType" ("id", "name", "code", "updatedAt")
VALUES ('task-type-ad-hoc', 'AD HOC', 'ADHOC', CURRENT_TIMESTAMP);

-- By default the shift lead and the admin make them.
INSERT INTO "RolePermission" ("id", "roleId", "permission", "scope")
SELECT gen_random_uuid()::text, r."id", 'AD_HOC_MANAGE', 'ALL'::"PermissionScope"
FROM "Role" r
WHERE r."builtIn" OR r."name" = 'Műszakvezető'
ON CONFLICT ("roleId", "permission") DO NOTHING;
