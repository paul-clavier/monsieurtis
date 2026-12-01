import { INGREDIENT_REPOSITORY } from "@/domain/injection-tokens";
import { CommonUseCases } from "@monsieurtis/core";
import {
    Ingredient,
    IngredientCreate,
    IngredientFilters,
    IngredientRelations,
} from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import { Inject, Injectable } from "@nestjs/common";
import { IngredientAlreadyExistsError } from "./ingredient.error";
import type { IngredientRepository } from "./ingredient.repository";

@Injectable()
export class IngredientUseCases extends CommonUseCases<
    Ingredient,
    IngredientFilters,
    IngredientRelations,
    IngredientCreate
> {
    constructor(
        @Inject(INGREDIENT_REPOSITORY)
        repository: IngredientRepository,
    ) {
        super(repository);
    }

    /** Slugs are unique: a duplicate is a 409, not a database error. */
    override async create(data: IngredientCreate): Promise<string> {
        const existing = await this.repository.getAll({
            filters: [{ name: data.name }],
        });
        if (existing.length > 0) {
            throw new IngredientAlreadyExistsError(data.name);
        }
        return super.create(data);
    }
}
