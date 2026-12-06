import type { IngredientRepository } from "@/domain/ingredient/ingredient.repository";
import {
    INGREDIENT_REPOSITORY,
    RECIPE_SOURCE_CLIENT,
} from "@/domain/injection-tokens";
import {
    rankCandidates,
    searchWords,
    toLinlinUnit,
} from "@/domain/recipe-import/ingredient-matching";
import type { RecipeWithIngredientMatches } from "@/domain/recipe-import/recipe-import.entity";
import type { RecipeSourceClient } from "@/domain/recipe-import/recipe-source.client";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface ImportRecipePort {
    url: string;
}
export type ImportRecipeResult = RecipeWithIngredientMatches;

const CANDIDATES_PER_LINE = 5;

/**
 * Reads a recipe page and matches each ingredient line to the catalog.
 * Writes nothing: the result is a draft for the user to review.
 */
@Injectable()
export class ImportRecipeUseCase implements UseCase<
    ImportRecipePort,
    ImportRecipeResult
> {
    constructor(
        @Inject(RECIPE_SOURCE_CLIENT)
        private readonly recipeSource: RecipeSourceClient,
        @Inject(INGREDIENT_REPOSITORY)
        private readonly ingredientRepository: IngredientRepository,
    ) {}

    async execute({ url }: ImportRecipePort): Promise<ImportRecipeResult> {
        const recipe = await this.recipeSource.fetchRecipe(url);
        const ingredients = await Promise.all(
            recipe.ingredients.map(async (line) => {
                const words = searchWords(line.name);
                const found =
                    words.length === 0
                        ? []
                        : await this.ingredientRepository.getAll({
                              filters: [
                                  { search: line.name },
                                  ...words.map((word) => ({ search: word })),
                              ],
                          });
                return {
                    ...line,
                    linlinUnit: toLinlinUnit(line.unit, line.quantity),
                    ...rankCandidates(line.name, found, CANDIDATES_PER_LINE),
                };
            }),
        );
        return { ...recipe, ingredients };
    }
}
