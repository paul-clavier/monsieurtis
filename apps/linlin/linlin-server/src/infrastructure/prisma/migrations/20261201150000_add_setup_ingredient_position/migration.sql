-- Ingredient order within a setup. Existing lists keep the order they were
-- written in (physical row order is insertion order for these small tables).

-- AlterTable
ALTER TABLE "SetupIngredient" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

UPDATE "SetupIngredient" item
SET "position" = ordered.position
FROM (
    SELECT "setupId", "ingredientId",
           row_number() OVER (PARTITION BY "setupId" ORDER BY ctid) - 1 AS position
    FROM "SetupIngredient"
) AS ordered
WHERE item."setupId" = ordered."setupId"
  AND item."ingredientId" = ordered."ingredientId";
