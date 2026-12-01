import { z } from "zod";
import { IngredientUnit, type IngredientUnitDTO } from "./ingredient.dto";
import { TagName } from "./tag.dto";

export { TagName };

const csvToArray = (value: unknown): unknown =>
    typeof value === "string"
        ? value.split(",").filter((part) => part.length > 0)
        : value;

/** An ingredient of a setup, with how much of it goes in. */
export interface SetupIngredientDTO {
    ingredientId: string;
    quantity: number;
    unit: IngredientUnitDTO;
}

export const SetupIngredientCreate = z.object({
    ingredientId: z.uuid("Pick an ingredient"),
    quantity: z.number("Enter a quantity").positive("Must be more than zero"),
    unit: IngredientUnit,
});

const SetupIngredients = z
    .array(SetupIngredientCreate)
    .refine(
        (items) =>
            new Set(items.map((item) => item.ingredientId)).size ===
            items.length,
        "Each ingredient can only be listed once",
    );

export interface SetupCreateDTO {
    name: string;
    label: string;
    description: string;
    cookingDuration: number;
    heatingDuration: number;
    capacity: number | null;
    dressing: string | null;
    /** Omitted on a nested new sub-setup: inherits its parent's visibility. */
    isPublic?: boolean;
    tagNames: string[];
    ingredients: SetupIngredientDTO[];
    subSetupIds: string[];
    newSubSetups: SetupCreateDTO[];
}

export interface SetupCreateInput extends Omit<
    SetupCreateDTO,
    "newSubSetups" | "ingredients"
> {
    ingredients?: SetupIngredientDTO[];
    newSubSetups?: SetupCreateInput[];
}

export const SetupCreate = z.object({
    name: z
        .string()
        .trim()
        .min(1, "A slug is required")
        .regex(
            /^[a-z0-9]+(-[a-z0-9]+)*$/,
            "Lowercase letters, digits and dashes",
        ),
    label: z.string().trim().min(1, "Give your setup a title"),
    description: z.string().trim(),
    cookingDuration: z
        .number("Enter a duration")
        .int()
        .min(0, "A duration cannot be negative"),
    heatingDuration: z
        .number("Enter a duration")
        .int()
        .min(0, "A duration cannot be negative"),
    capacity: z.number().int().min(1, "Serves at least one").nullable(),
    dressing: z.string().trim().nullable(),
    isPublic: z.boolean().optional(),
    tagNames: z.array(TagName),
    ingredients: SetupIngredients.default([]),
    subSetupIds: z.array(z.uuid()),
    get newSubSetups(): z.ZodDefault<
        z.ZodArray<z.ZodType<SetupCreateDTO, SetupCreateInput>>
    > {
        return z.array(SetupCreate).default([]);
    },
});

/**
 * `publishDescendants`: when the setup is (or becomes) public and some of its
 * sub-setups (at any depth) are private, publish them too instead of failing
 * with `SetupHasPrivateDescendants`. Only works if the viewer owns them all.
 */
const PublishDescendants = z.boolean().default(false);

/** Body of `POST /setups`. */
export const SetupCreateBody = SetupCreate.extend({
    publishDescendants: PublishDescendants,
});

/**
 * Body of `PATCH /setups/:id`. Every field is optional: omitted = unchanged.
 * `tagNames`, `ingredients` and `subSetupIds` replace the whole list. New
 * sub-setups can only be created along with their parent (`POST`).
 */
export const SetupUpdate = SetupCreate.omit({
    ingredients: true,
    newSubSetups: true,
})
    .partial()
    .extend({
        // No `.default([])` here: an omitted list must stay unchanged.
        ingredients: SetupIngredients.optional(),
        publishDescendants: PublishDescendants,
    });

export const SetupFilters = z.object({
    search: z.string().trim().min(1).optional(),
    tagsAll: z.preprocess(csvToArray, z.array(TagName).min(1)).optional(),
    tagsAny: z.preprocess(csvToArray, z.array(TagName).min(1)).optional(),
    root: z
        .enum(["true", "false"])
        .transform((value) => value === "true")
        .optional(),
    visibility: z.enum(["public", "private"]).optional(),
});

export type SetupCreateBodyDTO = z.infer<typeof SetupCreateBody>;
export type SetupCreateBodyInput = z.input<typeof SetupCreateBody>;
export type SetupUpdateDTO = z.infer<typeof SetupUpdate>;
export type SetupUpdateInput = z.input<typeof SetupUpdate>;

/** A setup named in a visibility error. */
export interface SetupRefDTO {
    id: string;
    label: string;
}

/** `details` of a 422 `SetupHasPrivateDescendants` error. */
export interface SetupHasPrivateDescendantsDetails {
    /** Private sub-setups (any depth) owned by the viewer. */
    ownPrivateDescendants: SetupRefDTO[];
    /**
     * Private sub-setups owned by someone else (only possible when they made
     * theirs private after it was linked). Not named: the viewer can't see them.
     */
    foreignPrivateCount: number;
    /** True when the viewer owns them all: retry with `publishDescendants`. */
    canPublishAll: boolean;
}

/** `details` of a 422 `SetupUsedByPublicSetups` error. */
export interface SetupUsedByPublicSetupsDetails {
    publicParents: SetupRefDTO[];
}
export type SetupFiltersParams = z.input<typeof SetupFilters>;
