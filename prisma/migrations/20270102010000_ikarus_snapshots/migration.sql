-- The snapshots kept by the continuous Ikarus refresh, for the admin page
-- (docs/spec/jaratrend-import.md, "Folyamatos frissítés"): how many, since when,
-- how big, and the disk they are on.
ALTER TABLE "IkarusRefresh" ADD COLUMN     "diskFreeBytes" BIGINT,
ADD COLUMN     "diskTotalBytes" BIGINT,
ADD COLUMN     "firstSnapshotAt" TIMESTAMP(3),
ADD COLUMN     "snapshotBytes" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "snapshotCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "snapshotMissed" BOOLEAN NOT NULL DEFAULT false;
