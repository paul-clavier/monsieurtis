import { INGREDIENT_REPOSITORY } from "@/domain/injection-tokens";
import { DomainError } from "@/utils/errors";
import { CommonUseCases } from "@monsieurtis/core";
import {
    Ingredient,
    IngredientCreate,
    IngredientFilters,
    IngredientRelations,
    IngredientUpdate,
} from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import { Inject, Injectable } from "@nestjs/common";
import {
    IngredientAlreadyExistsError,
    IngredientInUseError,
    IngredientNotFoundError,
} from "./ingredient.error";
import type { IngredientRepository } from "./ingredient.repository";

@Injectable()
export class IngredientUseCases extends CommonUseCases<
    Ingredient,
    IngredientFilters,
    IngredientRelations,
    IngredientCreate,
    IngredientUpdate
> {
    constructor(
        @Inject(INGREDIENT_REPOSITORY)
        repository: IngredientRepository,
    ) {
        super(repository);
    }

    /** Slugs are unique: a duplicate is a 409, not a database error. */
    override async create(data: IngredientCreate): Promise<string> {
        await this.assertSlugFree(data.name);
        return super.create(data);
    }

    override async update(id: string, data: IngredientUpdate): Promise<string> {
        await this.getOrThrow(id);
        if (data.name !== undefined) await this.assertSlugFree(data.name, id);
        return super.update(id, data);
    }

    /** Bulk edits would give every ingredient the same slug: not offered. */
    override updateMany(): Promise<string[]> {
        return Promise.reject(
            new DomainError(
                "IngredientBulkUpdate",
                "Ingredients are updated one at a time",
            ),
        );
    }

    /** An ingredient listed in a setup stays: the setup would lose a line. */
    override async delete(id: string): Promise<string> {
        const ingredient = await this.getOrThrow(id);
        if (ingredient.setupCount > 0) {
            throw new IngredientInUseError(
                ingredient.label,
                ingredient.setupCount,
            );
        }
        return super.delete(id);
    }

    override async deleteMany(ids: string[]): Promise<string[]> {
        for (const id of ids) await this.delete(id);
        return ids;
    }

    private async getOrThrow(id: string) {
        const ingredient = await this.repository.getOne(id, {
            include: ["setupCount"],
        });
        if (!ingredient) throw new IngredientNotFoundError({ id });
        return ingredient;
    }

    private async assertSlugFree(name: string, exceptId?: string) {
        const existing = await this.repository.getAll({
            filters: [{ name }],
        });
        if (existing.some((ingredient) => ingredient.id !== exceptId)) {
            throw new IngredientAlreadyExistsError(name);
        }
    }
}
