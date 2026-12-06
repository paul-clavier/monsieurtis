import {
    rankCandidates,
    searchWords,
} from "@/domain/ingredient/ingredient-matching";
import type { IngredientRepository } from "@/domain/ingredient/ingredient.repository";
import { INGREDIENT_REPOSITORY } from "@/domain/injection-tokens";
import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface MatchIngredientsPort {
    /** Ingredient names as a recipe writes them, e.g. "neutral oil". */
    names: string[];
    /** Candidates kept per name. */
    limit: number;
}

export interface IngredientMatch {
    name: string;
    /** The catalog ingredient with plainly the same name, if any. */
    match: Ingredient | null;
    /** Catalog ingredients that may be it, best first. */
    candidates: Ingredient[];
}

export type MatchIngredientsResult = IngredientMatch[];

/** Finds the catalog ingredients each name may be. Writes nothing. */
@Injectable()
export class MatchIngredientsUseCase implements UseCase<
    MatchIngredientsPort,
    MatchIngredientsResult
> {
    constructor(
        @Inject(INGREDIENT_REPOSITORY)
        private readonly ingredientRepository: IngredientRepository,
    ) {}

    execute({
        names,
        limit,
    }: MatchIngredientsPort): Promise<MatchIngredientsResult> {
        return Promise.all(
            names.map(async (name) => {
                const words = searchWords(name);
                const found =
                    words.length === 0
                        ? []
                        : await this.ingredientRepository.getAll({
                              filters: [
                                  { search: name },
                                  ...words.map((word) => ({ search: word })),
                              ],
                          });
                return { name, ...rankCandidates(name, found, limit) };
            }),
        );
    }
}
