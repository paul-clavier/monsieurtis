import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import type { IngredientUnitDTO } from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";

/** An ingredient line as a recipe page lists it. */
export interface RecipeIngredientLine {
    /** The line as written, e.g. "300 g neutral oil (I use sunflower oil)". */
    raw: string;
    /** Heading of the group the line is under, if the page groups them. */
    group: string | null;
    quantity: number | null;
    /** Unit as written on the page ("g", "tablespoons"…). */
    unit: string | null;
    name: string;
    notes: string | null;
    /** When the notes link to another recipe (e.g. a spice mix). */
    linkedUrl: string | null;
}

/** A section of a recipe's method. */
export interface RecipeStepSection {
    /** Empty when the page does not name it. */
    title: string;
    steps: string[];
}

/** A recipe read from a web page. */
export interface Recipe {
    url: string;
    title: string;
    description: string | null;
    servings: number | null;
    /** Hands-on time, in minutes. */
    prepMinutes: number | null;
    /** Time on the heat, in minutes. */
    cookMinutes: number | null;
    keywords: string[];
    /** The page's photos of the dish (https), the largest first. */
    imageUrls: string[];
    ingredients: RecipeIngredientLine[];
    method: RecipeStepSection[];
}

/** An ingredient line with what it maps to in Linlin. */
export type RecipeIngredientLineWithMatch = RecipeIngredientLine & {
    /** The line's unit in Linlin's units, `null` when it has none. */
    linlinUnit: IngredientUnitDTO | null;
    /** The catalog ingredient that is plainly the same, if any. */
    match: Ingredient | null;
    /** Catalog ingredients that may be it, best first. */
    candidates: Ingredient[];
};

export type RecipeWithIngredientMatches = Omit<Recipe, "ingredients"> & {
    ingredients: RecipeIngredientLineWithMatch[];
};
