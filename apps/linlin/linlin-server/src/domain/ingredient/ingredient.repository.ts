import type { CommonRepository } from "@monsieurtis/core";
import {
    Ingredient,
    IngredientCreate,
    IngredientFilters,
    IngredientRelations,
} from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";

export type IngredientRepository = CommonRepository<
    Ingredient,
    IngredientFilters,
    IngredientRelations,
    IngredientCreate
>;
