import * as ingredient from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import * as response from "@monsieurtis/linlin-interfaces/dto/response.dto";
import * as setupPhoto from "@monsieurtis/linlin-interfaces/dto/setup-photo.dto";
import * as setup from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import * as tag from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import * as tambouille from "@monsieurtis/linlin-interfaces/dto/tambouille.dto";
import type { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import { z } from "zod";

/** Bodies, as clients send them (defaults left out are optional). */
const REQUESTS = {
    IngredientUnit: ingredient.IngredientUnit,
    IngredientCreate: ingredient.IngredientCreate,
    IngredientUpdate: ingredient.IngredientUpdate,
    IngredientMatchRequest: ingredient.IngredientMatchBody,
    SetupIngredientCreate: setup.SetupIngredientCreate,
    SetupTextBlockCreate: setup.SetupTextBlock,
    SetupRecipeBlockCreate: setup.SetupRecipeBlock,
    SetupNewRecipeBlockCreate: setup.SetupNewRecipeBlock,
    SubSetupCreate: setup.SetupCreate,
    SetupCreate: setup.SetupCreateBody,
    SetupUpdate: setup.SetupUpdate,
    SetupPhotoFromUrl: setupPhoto.SetupPhotoFromUrl,
    TagCreate: tag.TagCreate,
    TagUpdate: tag.TagUpdate,
    TagGroupUpdate: tag.TagGroupUpdate,
    CookUpCreate: tambouille.TambouilleCreate,
    CookUpUpdate: tambouille.TambouilleUpdate,
} satisfies Record<string, z.ZodType>;

/** Answers, as the server sends them. */
const RESPONSES = {
    Error: response.ErrorResponse,
    Id: response.IdResponse,
    TagName: response.NameResponse,
    Tag: response.TagResponse,
    TagGroup: response.TagGroupResponse,
    TagWithUsage: response.TagWithUsageResponse,
    TagCatalog: response.TagCatalogResponse,
    TagUsageCatalog: response.TagUsageCatalogResponse,
    Ingredient: response.IngredientResponse,
    IngredientPage: response.pageOf(response.IngredientResponse),
    IngredientMatch: response.IngredientMatchResponse,
    SetupPhoto: response.SetupPhotoResponse,
    Setup: response.SetupResponse,
    SetupIngredient: response.SetupIngredientResponse,
    SetupTextBlock: response.SetupTextBlockResponse,
    SetupRecipeBlock: response.SetupRecipeBlockResponse,
    SetupWithPhotos: response.SetupWithPhotosResponse,
    SetupDetail: response.SetupDetailResponse,
    SetupPage: response.pageOf(response.SetupDetailResponse),
    CookUp: response.TambouilleResponse,
    CookUpListItem: response.TambouilleListItemResponse,
    CookUpStep: response.CookingStepResponse,
    CookUpPlan: response.TambouillePlanResponse,
    CookUpDetail: response.TambouilleWithPlanResponse,
} satisfies Record<string, z.ZodType>;

export type RequestName = keyof typeof REQUESTS;
export type ResponseName = keyof typeof RESPONSES;

const refTo = (name: string) => `#/components/schemas/${name}`;
export const schemaRef = (name: RequestName | ResponseName) => ({
    $ref: refTo(name),
});

/** Drops what zod adds that says nothing to someone reading the API. */
const simplify = (schema: Record<string, unknown>) => {
    if (schema.maximum === Number.MAX_SAFE_INTEGER) delete schema.maximum;
    if (schema.minimum === Number.MIN_SAFE_INTEGER) delete schema.minimum;
    if (schema.format === "uuid") delete schema.pattern;
    // Fields may be added to answers later.
    if (schema.additionalProperties === false) {
        delete schema.additionalProperties;
    }
};

const convert = (
    schemas: Record<string, z.ZodType>,
    io: "input" | "output",
) => {
    const registry = z.registry<{ id: string }>();
    for (const [id, schema] of Object.entries(schemas)) {
        registry.add(schema, { id });
    }
    const converted = z.toJSONSchema(registry, {
        io,
        target: "draft-2020-12",
        uri: refTo,
        override: ({ jsonSchema }) =>
            simplify(jsonSchema as Record<string, unknown>),
    }).schemas;
    for (const schema of Object.values(converted)) {
        delete schema.$id;
        delete (schema as { id?: string }).id;
        delete schema.$schema;
    }
    return converted as Record<string, SchemaObject>;
};

export const buildSchemas = (): Record<string, SchemaObject> => ({
    ...convert(REQUESTS, "input"),
    ...convert(RESPONSES, "output"),
});
