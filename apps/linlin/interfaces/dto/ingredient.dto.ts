import { z } from "zod";
import { TagName } from "./tag.dto";

/** Units a setup ingredient can be measured in. */
export const INGREDIENT_UNITS = [
    "g",
    "kg",
    "ml",
    "cl",
    "l",
    "tsp",
    "tbsp",
    "cup",
    "pinch",
    "piece",
    "clove",
    "slice",
    "bunch",
    "sprig",
    "can",
] as const;

export const IngredientUnit = z.enum(INGREDIENT_UNITS);
export type IngredientUnitDTO = z.infer<typeof IngredientUnit>;

const IngredientSlug = z
    .string()
    .trim()
    .min(1, "A slug is required")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lowercase letters, digits and dashes");
const IngredientLabel = z.string().trim().min(1, "Name the ingredient");
const IngredientLabelFr = z
    .string()
    .trim()
    .transform((value) => value || null)
    .nullable();

export const IngredientCreate = z.object({
    name: IngredientSlug.describe("Unique name in the catalog, as a slug."),
    label: IngredientLabel.describe("English name, as shown."),
    labelFr: IngredientLabelFr.default(null).describe(
        "French name. Without one, the English name is shown.",
    ),
    defaultUnit: IngredientUnit.nullable()
        .default(null)
        .describe("Unit suggested when the ingredient is added to a setup."),
    tagNames: z.array(TagName).default([]),
});

/** Every field optional and without defaults: absent = unchanged. */
export const IngredientUpdate = z.object({
    name: IngredientSlug.optional(),
    label: IngredientLabel.optional(),
    labelFr: IngredientLabelFr.optional(),
    defaultUnit: IngredientUnit.nullable().optional(),
    tagNames: z.array(TagName).optional(),
});

export const IngredientFilters = z.object({
    search: z.string().min(1),
});

/** Body of `POST /ingredients/match`. */
export const IngredientMatchBody = z.object({
    names: z
        .array(z.string().trim().min(1).max(200))
        .min(1)
        .max(100)
        .describe(
            "Ingredient names as a recipe writes them, in English or French.",
        ),
    limit: z
        .number()
        .int()
        .min(1)
        .max(10)
        .default(5)
        .describe("How many candidates to return for each name."),
});

export type IngredientMatchBodyDTO = z.infer<typeof IngredientMatchBody>;
export type IngredientCreateDTO = z.infer<typeof IngredientCreate>;
export type IngredientCreateInput = z.input<typeof IngredientCreate>;
export type IngredientUpdateDTO = z.infer<typeof IngredientUpdate>;
export type IngredientUpdateInput = z.input<typeof IngredientUpdate>;
export type IngredientFiltersParams = z.infer<typeof IngredientFilters>;
