-- The segments of one flight's task, once one was set by hand, and their log
-- (docs/tervek/feladat-idovonal.md, "Szakaszok"). Nothing existing changes.

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "segments" JSONB;

-- CreateTable
CREATE TABLE "TaskTimelineChange" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "segmentName" TEXT,
    "before" JSONB,
    "after" JSONB,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskTimelineChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaskTimelineChange_taskId_idx" ON "TaskTimelineChange"("taskId");

-- AddForeignKey
ALTER TABLE "TaskTimelineChange" ADD CONSTRAINT "TaskTimelineChange_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskTimelineChange" ADD CONSTRAINT "TaskTimelineChange_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
