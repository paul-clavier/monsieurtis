import { IngredientUseCases } from "@/domain/ingredient/ingredient.use-cases";
import {
    Ingredient,
    IngredientRelations,
} from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import {
    IngredientCreate,
    IngredientFilters,
    IngredientUpdate,
} from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import { CommonControllerMixin } from "@monsieurtis/nest-rest-crud";
import { REQUIRE_AUTH_KEY } from "@monsieurtis/ory-nest";
import { Controller } from "@nestjs/common";

/** Ingredients are a shared vocabulary: anyone reads, signed-in users write. */
const WRITE_ROUTES = [
    "create",
    "createMany",
    "update",
    "updateMany",
    "delete",
    "deleteMany",
] as const;

@Controller("ingredients")
export class IngredientController extends CommonControllerMixin<
    Ingredient,
    IngredientRelations,
    typeof IngredientCreate,
    typeof IngredientFilters,
    typeof IngredientUpdate
>({
    create: IngredientCreate,
    update: IngredientUpdate,
    filters: IngredientFilters,
    sortFields: ["name", "label"] as const,
    relationKeys: ["tags", "setupCount"] as const,
}) {
    constructor(public readonly useCases: IngredientUseCases) {
        super();
    }
}

// The mixin declares the routes; tag the inherited write handlers so the
// global OidcAuthGuard requires a signed-in user on them.
for (const route of WRITE_ROUTES) {
    const handler = Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(IngredientController.prototype),
        route,
    )?.value as object | undefined;
    if (!handler) throw new Error(`IngredientController: no ${route} route`);
    Reflect.defineMetadata(REQUIRE_AUTH_KEY, true, handler);
}
