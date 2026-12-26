import { IngredientUseCases } from "@/domain/ingredient/ingredient.use-cases";
import { MatchIngredientsUseCase } from "@/domain/use-cases/query/match-ingredients.use-case";
import { Permission } from "@/presentation/auth/permission.decorator";
import {
    includeParam,
    listParams,
    Operation,
} from "@/presentation/openapi/operation.decorator";
import {
    Ingredient,
    IngredientRelations,
} from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import {
    IngredientCreate,
    IngredientFilters,
    IngredientMatchBody,
    IngredientUpdate,
    type IngredientMatchBodyDTO,
} from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import { CommonControllerMixin } from "@monsieurtis/nest-rest-crud";
import { RequireAuth } from "@monsieurtis/ory-nest";
import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";

const SORT_FIELDS = ["name", "label"] as const;
const RELATION_KEYS = ["tags", "setupCount"] as const;
const INGREDIENT_ID = { id: { description: "Id of the ingredient." } };

/**
 * Ingredients are a shared vocabulary: anyone reads, signed-in
 * users add, admins edit and delete.
 * The bulk routes are left out of the OpenAPI spec.
 */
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
    sortFields: SORT_FIELDS,
    relationKeys: RELATION_KEYS,
}) {
    constructor(
        public readonly useCases: IngredientUseCases,
        private readonly matchIngredientsUseCase: MatchIngredientsUseCase,
    ) {
        super();
    }

    /** A read: `POST` because the list of names is long. */
    @Post("/match")
    @HttpCode(HttpStatus.OK)
    @RequireAuth()
    @Permission("linlin:read")
    @Operation({
        group: "ingredients",
        name: "match",
        summary: "Find ingredients by the names a recipe gives them",
        description:
            "For each name, the ingredient with the same name if there is one, and the closest ones. Changes nothing.",
        body: "IngredientMatchRequest",
        response: { list: "IngredientMatch" },
    })
    match(
        @Body(new ZodValidationPipe(IngredientMatchBody))
        body: IngredientMatchBodyDTO,
    ) {
        return this.matchIngredientsUseCase.execute(body);
    }
}

// The mixin declares these routes: decorate the inherited handlers, so the
// global OidcAuthGuard and the OpenAPI spec know about them.
const INHERITED_ROUTES: Record<string, MethodDecorator[]> = {
    list: [
        Permission("linlin:read"),
        Operation({
            group: "ingredients",
            name: "list",
            summary: "List ingredients",
            query: [
                {
                    name: "filters[search]",
                    alias: "search",
                    description: "Part of a name, in English or French.",
                    schema: { type: "string", minLength: 1 },
                },
                includeParam(RELATION_KEYS),
                ...listParams(SORT_FIELDS),
            ],
            response: { listOrPage: "Ingredient", page: "IngredientPage" },
        }),
    ],
    getOne: [
        Permission("linlin:read"),
        Operation({
            group: "ingredients",
            name: "get",
            summary: "Get an ingredient",
            params: INGREDIENT_ID,
            query: [includeParam(RELATION_KEYS)],
            response: { schema: "Ingredient" },
            errors: [404],
        }),
    ],
    create: [
        Permission("linlin:write"),
        Operation({
            group: "ingredients",
            name: "create",
            summary: "Add an ingredient to the catalog",
            description:
                "Everyone sees it. Look for it with `match` first, to avoid duplicates.",
            body: "IngredientCreate",
            response: { schema: "Id", status: 201 },
            errors: [409],
        }),
    ],
    update: [
        Permission("linlin:catalog"),
        Operation({
            group: "ingredients",
            name: "update",
            summary: "Update an ingredient",
            description:
                "For everyone, in every setup that uses it. What you leave out doesn't change.",
            params: INGREDIENT_ID,
            body: "IngredientUpdate",
            response: { schema: "Id" },
            errors: [404, 409],
        }),
    ],
    delete: [
        Permission("linlin:catalog"),
        Operation({
            group: "ingredients",
            name: "delete",
            summary: "Delete an ingredient",
            description: "Only when no setup uses it.",
            params: INGREDIENT_ID,
            response: { schema: "Id" },
            errors: [404, 409],
        }),
    ],
    createMany: [Permission("linlin:write")],
    updateMany: [Permission("linlin:catalog")],
    deleteMany: [Permission("linlin:catalog")],
};

const inherited = Object.getPrototypeOf(
    IngredientController.prototype,
) as object;
for (const [route, decorators] of Object.entries(INHERITED_ROUTES)) {
    const handler = Object.getOwnPropertyDescriptor(inherited, route);
    if (!handler) throw new Error(`IngredientController: no ${route} route`);
    for (const decorate of decorators) decorate(inherited, route, handler);
}
