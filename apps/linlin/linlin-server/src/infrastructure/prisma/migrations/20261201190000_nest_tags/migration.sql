-- Nested tags: a tag gets a parent tag (no depth limit), and categories
-- become groups that lay out the children of a parent (`parentName` null =
-- top-level groups, i.e. the former categories).

-- CreateTable
CREATE TABLE "TagGroup" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "parentName" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TagGroup_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Tag" ADD COLUMN "groupId" UUID,
ADD COLUMN "parentName" TEXT;

-- Every category becomes a top-level group holding the same tags.
INSERT INTO "TagGroup" ("id", "name", "parentName", "position")
SELECT gen_random_uuid(), "name", NULL, (row_number() OVER (ORDER BY "name"))::INTEGER - 1
FROM "TagCategory";

UPDATE "Tag" tag
SET "groupId" = tag_group."id"
FROM "TagGroup" tag_group
WHERE tag_group."parentName" IS NULL AND tag_group."name" = tag."categoryName";

-- The "Log Pose" category was a parent tag in disguise: "logpose" becomes
-- the parent of the other tags of the category, laid out in two groups.
-- Only runs where that data exists (production).
DO $$
DECLARE
    service_id UUID := gen_random_uuid();
    season_id UUID := gen_random_uuid();
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "Tag" WHERE "name" = 'logpose' AND "categoryName" = 'Log Pose'
    ) THEN
        RETURN;
    END IF;

    INSERT INTO "TagGroup" ("id", "name", "parentName", "position")
    VALUES (service_id, 'Service', 'logpose', 0), (season_id, 'Saison', 'logpose', 1);

    UPDATE "Tag" SET "groupId" = NULL WHERE "name" = 'logpose';

    UPDATE "Tag"
    SET "parentName" = 'logpose',
        "groupId" = CASE
            WHEN "name" IN ('entree', 'plat', 'dessert') THEN service_id
            WHEN "name" IN ('printemps', 'ete', 'automne', 'hiver') THEN season_id
            ELSE NULL
        END
    WHERE "categoryName" = 'Log Pose' AND "name" <> 'logpose';

    DELETE FROM "TagGroup" WHERE "parentName" IS NULL AND "name" = 'Log Pose';
END $$;

-- DropForeignKey
ALTER TABLE "Tag" DROP CONSTRAINT "Tag_categoryName_fkey";

-- DropIndex
DROP INDEX "Tag_categoryName_idx";

-- AlterTable
ALTER TABLE "Tag" DROP COLUMN "categoryName";

-- DropTable
DROP TABLE "TagCategory";

-- CreateIndex
CREATE UNIQUE INDEX "TagGroup_parentName_name_key" ON "TagGroup"("parentName", "name");

-- CreateIndex
CREATE INDEX "Tag_parentName_idx" ON "Tag"("parentName");

-- CreateIndex
CREATE INDEX "Tag_groupId_idx" ON "Tag"("groupId");

-- AddForeignKey
ALTER TABLE "TagGroup" ADD CONSTRAINT "TagGroup_parentName_fkey" FOREIGN KEY ("parentName") REFERENCES "Tag"("name") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tag" ADD CONSTRAINT "Tag_parentName_fkey" FOREIGN KEY ("parentName") REFERENCES "Tag"("name") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tag" ADD CONSTRAINT "Tag_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TagGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Tree invariants, backstopping the checks of the tag use cases:
--   * a tag is never its own ancestor;
--   * a tag's group lays out the children of the tag's parent.
-- Deferred: a rename cascades through several rows before the check.
CREATE FUNCTION "linlin_check_tag_tree"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    current_tag RECORD;
    group_parent TEXT;
BEGIN
    SELECT "name", "parentName", "groupId" INTO current_tag
    FROM "Tag" WHERE "name" = NEW."name";
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    IF current_tag."groupId" IS NOT NULL THEN
        SELECT "parentName" INTO group_parent
        FROM "TagGroup" WHERE "id" = current_tag."groupId";
        IF group_parent IS DISTINCT FROM current_tag."parentName" THEN
            RAISE EXCEPTION 'Tag "%" is in a group of another parent', current_tag."name"
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    IF EXISTS (
        WITH RECURSIVE ancestor("name") AS (
            SELECT current_tag."parentName"
          UNION
            SELECT tag."parentName" FROM "Tag" tag
            JOIN ancestor ON tag."name" = ancestor."name"
            WHERE tag."parentName" IS NOT NULL
        )
        SELECT 1 FROM ancestor WHERE "name" = current_tag."name"
    ) THEN
        RAISE EXCEPTION 'Tag "%" would be its own ancestor', current_tag."name"
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "tag_tree_consistency"
    AFTER INSERT OR UPDATE OF "parentName", "groupId" ON "Tag"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "linlin_check_tag_tree"();
