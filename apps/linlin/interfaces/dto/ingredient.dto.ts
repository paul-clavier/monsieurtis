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

export const IngredientCreate = z.object({
    name: z
        .string()
        .trim()
        .min(1, "A slug is required")
        .regex(
            /^[a-z0-9]+(-[a-z0-9]+)*$/,
            "Lowercase letters, digits and dashes",
        ),
    label: z.string().trim().min(1, "Name the ingredient"),
    labelFr: z
        .string()
        .trim()
        .transform((value) => value || null)
        .nullable()
        .default(null),
    defaultUnit: IngredientUnit.nullable().default(null),
    tagNames: z.array(TagName).default([]),
});

export const IngredientFilters = z.object({
    search: z.string().min(1),
});

export type IngredientCreateDTO = z.infer<typeof IngredientCreate>;
export type IngredientCreateInput = z.input<typeof IngredientCreate>;
export type IngredientFiltersParams = z.infer<typeof IngredientFilters>;
