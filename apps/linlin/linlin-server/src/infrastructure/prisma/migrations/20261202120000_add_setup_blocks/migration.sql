-- A setup's write-up becomes an ordered list of blocks: free text, or a
-- sub-setup shown with its ingredients and method. Existing setups get their
-- sub-setups first (by label), then their method ("Étapes") and their
-- dressing ("Dressage"), which leave the "Setup" table.

-- CreateTable
CREATE TABLE "SetupBlock" (
    "id" UUID NOT NULL,
    "setupId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT,
    "body" TEXT,
    "subSetupId" UUID,

    CONSTRAINT "SetupBlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SetupBlock_setupId_idx" ON "SetupBlock"("setupId");

-- CreateIndex
CREATE INDEX "SetupBlock_subSetupId_idx" ON "SetupBlock"("subSetupId");

-- AddForeignKey
ALTER TABLE "SetupBlock" ADD CONSTRAINT "SetupBlock_setupId_fkey" FOREIGN KEY ("setupId") REFERENCES "Setup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SetupBlock" ADD CONSTRAINT "SetupBlock_subSetupId_fkey" FOREIGN KEY ("subSetupId") REFERENCES "Setup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data: one block per sub-setup, then the method, then the dressing.
INSERT INTO "SetupBlock" ("id", "setupId", "position", "kind", "title", "body", "subSetupId")
SELECT gen_random_uuid(), block."setupId",
       row_number() OVER (PARTITION BY block."setupId" ORDER BY block.rank, block.label) - 1,
       block.kind, block.title, block.body, block."subSetupId"
FROM (
    SELECT edge."B" AS "setupId", 0 AS rank, child.label, 'setup' AS kind,
           NULL AS title, NULL AS body, edge."A" AS "subSetupId"
    FROM "_SetupSubSetups" edge
    JOIN "Setup" child ON child.id = edge."A"
  UNION ALL
    SELECT id, 1, '', 'text', 'Étapes', btrim(description), NULL
    FROM "Setup" WHERE btrim(description) <> ''
  UNION ALL
    SELECT id, 2, '', 'text', 'Dressage', btrim(dressing), NULL
    FROM "Setup" WHERE dressing IS NOT NULL AND btrim(dressing) <> ''
) AS block;

-- AlterTable
ALTER TABLE "Setup" DROP COLUMN "description",
DROP COLUMN "dressing";
