-- Remove the "Ingredient" tag category and every tag in it (the ingredient
-- family tags seeded by add_ingredient_catalog: vegetable, fish, spice, …).
-- Setup and ingredient links go with the tags (ON DELETE CASCADE); saved
-- views keep tag names in a plain array, so they are cleaned up first.

UPDATE "SetupView" view
SET "tagNames" = ARRAY(
    SELECT tag_name
    FROM unnest(view."tagNames") WITH ORDINALITY AS kept (tag_name, ord)
    WHERE tag_name NOT IN (
        SELECT "name" FROM "Tag" WHERE "categoryName" = 'Ingredient'
    )
    ORDER BY ord
)
WHERE view."tagNames" && ARRAY(
    SELECT "name" FROM "Tag" WHERE "categoryName" = 'Ingredient'
);

DELETE FROM "Tag" WHERE "categoryName" = 'Ingredient';

DELETE FROM "TagCategory" WHERE "name" = 'Ingredient';
