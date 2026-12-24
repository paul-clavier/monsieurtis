import { ConflictError, ObjectNotFoundError } from "@/utils/errors";
import { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";

export class IngredientNotFoundError extends ObjectNotFoundError<
    Pick<Ingredient, "id" | "name">
> {
    constructor(identifiers: Partial<Pick<Ingredient, "id" | "name">>) {
        super("Ingredient", identifiers);
    }
}

export class IngredientAlreadyExistsError extends ConflictError {
    constructor(name: string) {
        super(
            "IngredientAlreadyExists",
            `An ingredient named "${name}" already exists`,
        );
    }
}

/** Setups list the ingredient: deleting it would break them. */
export class IngredientInUseError extends ConflictError {
    constructor(name: string, setupCount: number) {
        super(
            "IngredientInUse",
            `"${name}" is used by ${setupCount} setup(s)`,
            { setupCount },
        );
    }
}
