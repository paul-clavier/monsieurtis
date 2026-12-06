-- A setup is a dish of its own ("root") by its author's choice, no longer
-- because nothing uses it. Existing setups that no other setup uses start
-- as roots, so the "Roots" filter keeps showing what it showed before.

-- AlterTable
ALTER TABLE "Setup" ADD COLUMN "isRoot" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Setup_isRoot_idx" ON "Setup"("isRoot");

-- Backfill: "_SetupSubSetups"."A" is the sub-setup (child).
UPDATE "Setup" SET "isRoot" = true
WHERE NOT EXISTS (
    SELECT 1 FROM "_SetupSubSetups" edge WHERE edge."A" = "Setup"."id"
);
