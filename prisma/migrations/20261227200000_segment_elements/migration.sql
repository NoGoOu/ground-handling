-- CreateTable
CREATE TABLE "SegmentElement" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SegmentElement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SegmentElement_name_key" ON "SegmentElement"("name");

-- The list the editor starts with (docs/tervek/feladat-idovonal.md, "Szerkesztő"); the colours are placeholders.
INSERT INTO "SegmentElement" ("id", "name", "color", "order", "updatedAt") VALUES
    ('element-1', 'Előkészület', '#bae6fd', 10, CURRENT_TIMESTAMP),
    ('element-2', 'Kiutazás', '#c7d2fe', 20, CURRENT_TIMESTAMP),
    ('element-3', 'Kiszállítás', '#bbf7d0', 30, CURRENT_TIMESTAMP),
    ('element-4', 'Tankolás', '#fed7aa', 40, CURRENT_TIMESTAMP),
    ('element-5', 'Takarítás', '#99f6e4', 50, CURRENT_TIMESTAMP),
    ('element-6', 'Catering', '#fbcfe8', 60, CURRENT_TIMESTAMP),
    ('element-7', 'Rakodás', '#fde68a', 70, CURRENT_TIMESTAMP),
    ('element-8', 'Beszállítás', '#86efac', 80, CURRENT_TIMESTAMP),
    ('element-9', 'Pushback', '#fca5a5', 90, CURRENT_TIMESTAMP),
    ('element-10', 'Visszaút', '#a5b4fc', 100, CURRENT_TIMESTAMP),
    ('element-11', 'Papírmunka', '#ddd6fe', 110, CURRENT_TIMESTAMP),
    ('element-12', 'Tartalék', '#e5e5e5', 120, CURRENT_TIMESTAMP);
