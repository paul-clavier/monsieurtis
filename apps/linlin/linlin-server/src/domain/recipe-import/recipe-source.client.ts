import type { Recipe } from "./recipe-import.entity";

/** Reads a recipe from a web page. */
export interface RecipeSourceClient {
    /** Throws `RecipeImportError` when the page cannot be read as a recipe. */
    fetchRecipe: (url: string) => Promise<Recipe>;
}
