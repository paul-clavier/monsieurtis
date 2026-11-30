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
