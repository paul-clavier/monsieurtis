/**
 * What the API answers, as schemas: the OpenAPI spec is made from them. The
 * types in `domain/` stay the reference, and the guards at the end of this
 * file stop compiling when the two differ.
 */
import type { AssertEquals, Page } from "@monsieurtis/core";
import { z } from "zod";
import type { Ingredient } from "../domain/ingredient.entity";
import type { SetupPhoto } from "../domain/setup-photo.entity";
import type { Setup, SetupRelations } from "../domain/setup.entity";
import type {
    Tag,
    TagCatalog,
    TagGroup,
    TagWithUsage,
} from "../domain/tag.entity";
import type {
    CookingStep,
    TambouillePlan,
    TambouilleWithSetups,
    TambouilleWithSetupsAndPlan,
} from "../domain/tambouille.entity";

export const pageOf = <T extends z.ZodType>(item: T) =>
    z.object({
        items: z.array(item),
        total: z.number().int().describe("Number of results on all pages."),
        page: z.number().int(),
        pageSize: z.number().int(),
    });

export const IdResponse = z.object({ id: z.uuid() });
export const NameResponse = z.object({ name: z.string() });

export const ErrorResponse = z.object({
    statusCode: z.number().int(),
    message: z.string(),
    code: z
        .string()
        .optional()
        .describe("What went wrong, for a program: `SetupNotFound`…"),
    error: z.string().optional().describe("Name of the HTTP status."),
    details: z.looseObject({}).optional(),
    errors: z
        .array(z.looseObject({}))
        .optional()
        .describe("What is wrong with the body, field by field."),
});

// ---- tags ------------------------------------------------------------------

export const TagResponse = z.object({
    name: z.string(),
    parentName: z
        .string()
        .nullable()
        .describe("Tag it is under, `null` at the top level."),
    groupId: z.uuid().nullable(),
});

export const TagGroupResponse = z.object({
    id: z.uuid(),
    name: z.string(),
    parentName: z
        .string()
        .nullable()
        .describe("Tag whose children it groups, `null` at the top level."),
    position: z.number().int().describe("Order among its siblings, from 0."),
});

export const TagWithUsageResponse = TagResponse.extend({
    setupCount: z
        .number()
        .int()
        .describe("Setups you can read with this tag, or one below it."),
    ingredientCount: z
        .number()
        .int()
        .describe("Ingredients with this tag, or one below it."),
});

export const TagCatalogResponse = z.object({
    tags: z.array(TagResponse),
    groups: z.array(TagGroupResponse),
});

export const TagUsageCatalogResponse = z.object({
    tags: z.array(TagWithUsageResponse),
    groups: z.array(TagGroupResponse),
});

// ---- ingredients -----------------------------------------------------------

export const IngredientResponse = z.object({
    id: z.uuid(),
    name: z.string().describe("Unique name in the catalog, as a slug."),
    label: z.string().describe("English name."),
    labelFr: z.string().nullable().describe("French name."),
    defaultUnit: z.string().nullable(),
    tags: z
        .array(TagResponse)
        .optional()
        .describe("Only when `include` has `tags`."),
    setupCount: z
        .number()
        .int()
        .optional()
        .describe("Only when `include` has `setupCount`."),
});

export const IngredientMatchResponse = z.object({
    name: z.string().describe("The name that was asked for."),
    match: IngredientResponse.nullable().describe(
        "The ingredient with the same name, if there is one.",
    ),
    candidates: z
        .array(IngredientResponse)
        .describe("Ingredients that may be it, best first."),
});

// ---- setups ----------------------------------------------------------------

export const SetupPhotoResponse = z.object({
    id: z.uuid(),
    setupId: z.uuid(),
    key: z.string(),
    contentType: z.string(),
});

export const SetupResponse = z.object({
    id: z.uuid(),
    name: z.string().describe("Unique name, as a slug."),
    label: z.string().describe("Title, as shown."),
    cookingDuration: z.number().int().describe("Hands-on time, in minutes."),
    heatingDuration: z
        .number()
        .int()
        .describe("Time on the heat (oven, stove…), in minutes."),
    restDuration: z
        .number()
        .int()
        .describe("Waiting time (resting, chilling…), in minutes."),
    capacity: z.number().int().nullable().describe("How many it serves."),
    ownerId: z.string().describe("Id of its author."),
    isPublic: z.boolean(),
    isRoot: z
        .boolean()
        .describe("A dish of its own, rather than a part of other setups."),
    sourceUrl: z.string().nullable(),
});

export const SetupIngredientResponse = z.object({
    setupId: z.uuid(),
    ingredientId: z.uuid(),
    quantity: z.number(),
    unit: z.string(),
    position: z.number().int().describe("Order in the list, from 0."),
    ingredient: IngredientResponse,
});

const blockBase = {
    id: z.uuid(),
    setupId: z.uuid(),
    position: z.number().int().describe("Order in the write-up, from 0."),
};

export const SetupTextBlockResponse = z.object({
    ...blockBase,
    kind: z.literal("text"),
    title: z.string().describe("Empty for no heading."),
    body: z.string(),
});

export const SetupRecipeBlockResponse = z.object({
    ...blockBase,
    kind: z.literal("setup"),
    subSetupId: z.uuid(),
    subSetup: SetupResponse,
});

export const SetupBlockResponse = z.discriminatedUnion("kind", [
    SetupTextBlockResponse,
    SetupRecipeBlockResponse,
]);

export const SetupWithPhotosResponse = SetupResponse.extend({
    photos: z.array(SetupPhotoResponse),
});

/** A setup, with the relations `include` asked for. */
export const SetupDetailResponse = SetupResponse.extend({
    ingredients: z.array(SetupIngredientResponse).optional(),
    blocks: z
        .array(SetupBlockResponse)
        .optional()
        .describe("The write-up, in reading order."),
    subSetups: z.array(SetupResponse).optional(),
    parentSetups: z.array(SetupWithPhotosResponse).optional(),
    tags: z.array(TagResponse).optional(),
    photos: z.array(SetupPhotoResponse).optional(),
});

// ---- cook-ups --------------------------------------------------------------

export const TambouilleResponse = z.object({
    id: z.uuid(),
    ownerId: z.string(),
    name: z.string(),
    date: z.string().describe("Day of the cook-up, `YYYY-MM-DD`."),
    setups: z.array(SetupResponse).describe("In the order they were picked."),
});

export const TambouilleListItemResponse = z.object({
    ingredient: IngredientResponse,
    amounts: z
        .array(z.object({ quantity: z.number(), unit: z.string() }))
        .describe("One per unit that can't be converted into another."),
});

export const CookingStepResponse = z.object({
    setup: SetupResponse,
    batches: z.number().describe("How many times to make it."),
    ingredients: z
        .array(SetupIngredientResponse)
        .describe("For all the batches."),
    textBlocks: z.array(SetupTextBlockResponse),
    subSetups: z
        .array(SetupResponse)
        .describe("Setups it uses, made in earlier steps."),
    usedIn: z.array(SetupResponse),
    picked: z
        .boolean()
        .describe("Picked for the cook-up, rather than needed by another."),
});

export const TambouillePlanResponse = z.object({
    shopping: z.array(TambouilleListItemResponse).describe("What to buy."),
    pantry: z
        .array(TambouilleListItemResponse)
        .describe("Spices, salt, oil…: check that you have them."),
    cooking: z
        .array(CookingStepResponse)
        .describe("What to make, in order: sub-setups come first."),
});

export const TambouilleWithPlanResponse = TambouilleResponse.extend({
    plan: TambouillePlanResponse,
});

// ---- guards ----------------------------------------------------------------

type Is<S extends z.ZodType, T> = AssertEquals<z.infer<S>, T>;
const _guards: [
    Is<typeof TagResponse, Tag>,
    Is<typeof TagGroupResponse, TagGroup>,
    Is<typeof TagCatalogResponse, TagCatalog>,
    Is<typeof TagUsageCatalogResponse, TagCatalog<TagWithUsage>>,
    Is<typeof IngredientResponse, Ingredient>,
    Is<typeof SetupPhotoResponse, SetupPhoto>,
    Is<typeof SetupResponse, Setup>,
    Is<typeof SetupDetailResponse, Setup & Partial<SetupRelations>>,
    Is<typeof TambouilleResponse, TambouilleWithSetups>,
    Is<typeof CookingStepResponse, CookingStep>,
    Is<typeof TambouillePlanResponse, TambouillePlan>,
    Is<typeof TambouilleWithPlanResponse, TambouilleWithSetupsAndPlan>,
    Is<ReturnType<typeof pageOf<typeof SetupResponse>>, Page<Setup>>,
] = [
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
];
void _guards;
