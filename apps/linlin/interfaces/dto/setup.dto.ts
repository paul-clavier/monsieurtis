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
    ingredientId: z
        .uuid("Pick an ingredient")
        .describe("Id of an ingredient of the catalog."),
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

/** A section of free text. */
export interface SetupTextBlockDTO {
    kind: "text";
    /** Empty for no heading. */
    title: string;
    body: string;
}

/** A section showing an existing setup, used as a sub-setup. */
export interface SetupRecipeBlockDTO {
    kind: "setup";
    subSetupId: string;
}

/** A section showing a sub-setup created along with its parent. */
export interface SetupNewRecipeBlockDTO {
    kind: "newSetup";
    setup: SetupCreateDTO;
}

export type SetupBlockDTO =
    | SetupTextBlockDTO
    | SetupRecipeBlockDTO
    | SetupNewRecipeBlockDTO;

export type SetupBlockInput =
    | SetupTextBlockDTO
    | SetupRecipeBlockDTO
    | { kind: "newSetup"; setup: SetupCreateInput };

export interface SetupCreateDTO {
    name: string;
    label: string;
    cookingDuration: number;
    heatingDuration: number;
    /** Waiting time (resting, chilling…). Omitted: none. */
    restDuration?: number;
    capacity: number | null;
    /** Omitted on a nested new sub-setup: inherits its parent's visibility. */
    isPublic?: boolean;
    /** A dish of its own. Omitted: true for a top-level setup, false for a nested new sub-setup. */
    isRoot?: boolean;
    /** Where the recipe comes from. Omitted or `null`: nowhere. */
    sourceUrl?: string | null;
    tagNames: string[];
    ingredients: SetupIngredientDTO[];
    /**
     * The write-up, in reading order. Sub-setups are the setups its `setup`
     * and `newSetup` blocks show.
     */
    blocks: SetupBlockDTO[];
}

export interface SetupCreateInput extends Omit<
    SetupCreateDTO,
    "blocks" | "ingredients"
> {
    ingredients?: SetupIngredientDTO[];
    blocks?: SetupBlockInput[];
}

/** Where a recipe comes from: an http(s) link. */
const SourceUrl = z
    .url({
        protocol: /^https?$/,
        message: "Enter a link starting with https://",
    })
    .max(2000);

export const SetupTextBlock = z.object({
    kind: z.literal("text"),
    title: z.string().trim(),
    body: z.string().trim(),
});

export const SetupRecipeBlock = z.object({
    kind: z.literal("setup"),
    subSetupId: z.uuid("Pick a setup"),
});

export const SetupNewRecipeBlock = z.object({
    kind: z.literal("newSetup"),
    get setup(): z.ZodType<SetupCreateDTO, SetupCreateInput> {
        return SetupCreate;
    },
});

const uniqueSubSetups = (blocks: { kind: string; subSetupId?: string }[]) => {
    const ids = blocks.flatMap((block) =>
        block.kind === "setup" && block.subSetupId ? [block.subSetupId] : [],
    );
    return new Set(ids).size === ids.length;
};

const UNIQUE_SUB_SETUPS = "Each setup can only be used once";

const SetupBlocks = z
    .array(
        z.discriminatedUnion("kind", [
            SetupTextBlock,
            SetupRecipeBlock,
            SetupNewRecipeBlock,
        ]),
    )
    .refine(uniqueSubSetups, UNIQUE_SUB_SETUPS);

export const SetupCreate = z.object({
    name: z
        .string()
        .trim()
        .min(1, "A slug is required")
        .regex(
            /^[a-z0-9]+(-[a-z0-9]+)*$/,
            "Lowercase letters, digits and dashes",
        )
        .describe("Unique name of the setup, as a slug."),
    label: z
        .string()
        .trim()
        .min(1, "Give your setup a title")
        .describe("Title, as shown."),
    cookingDuration: z
        .number("Enter a duration")
        .int()
        .min(0, "A duration cannot be negative")
        .describe("Hands-on time, in minutes."),
    heatingDuration: z
        .number("Enter a duration")
        .int()
        .min(0, "A duration cannot be negative")
        .describe("Time on the heat (oven, stove…), in minutes."),
    // Optional, no default: a PATCH that leaves it out must keep it.
    restDuration: z
        .number("Enter a duration")
        .int()
        .min(0, "A duration cannot be negative")
        .optional()
        .describe("Waiting time (resting, chilling…), in minutes."),
    capacity: z
        .number()
        .int()
        .min(1, "Serves at least one")
        .nullable()
        .describe("How many people it serves, if that makes sense."),
    isPublic: z
        .boolean()
        .optional()
        .describe(
            "Readable by everyone, even signed out. Private by default. A new sub-setup takes the visibility of its parent.",
        ),
    isRoot: z
        .boolean()
        .optional()
        .describe(
            "A dish of its own, rather than a part only used in other setups. True by default, false for a new sub-setup.",
        ),
    sourceUrl: SourceUrl.nullable()
        .optional()
        .describe("Link to where the recipe comes from."),
    tagNames: z
        .array(TagName)
        .describe("Tags of the setup. A new name creates the tag."),
    ingredients: SetupIngredients.default([]),
    get blocks(): z.ZodDefault<z.ZodType<SetupBlockDTO[], SetupBlockInput[]>> {
        return SetupBlocks.default([]);
    },
});

/**
 * `publishDescendants`: when the setup is (or becomes) public and some of its
 * sub-setups (at any depth) are private, publish them too instead of failing
 * with `SetupHasPrivateDescendants`. Only works if the viewer owns them all.
 */
const PublishDescendants = z
    .boolean()
    .default(false)
    .describe(
        "When the setup is public, also publish its private sub-setups instead of failing. You must own them all.",
    );

/** Body of `POST /setups`. */
export const SetupCreateBody = SetupCreate.extend({
    publishDescendants: PublishDescendants,
});

/**
 * Body of `PATCH /setups/:id`. Every field is optional: omitted = unchanged.
 * `tagNames`, `ingredients` and `blocks` replace the whole list. New
 * sub-setups can only be created along with their parent (`POST`).
 */
export const SetupUpdate = SetupCreate.omit({
    ingredients: true,
    blocks: true,
})
    .partial()
    .extend({
        // No `.default([])` here: an omitted list must stay unchanged.
        ingredients: SetupIngredients.optional(),
        blocks: z
            .array(
                z.discriminatedUnion("kind", [
                    SetupTextBlock,
                    SetupRecipeBlock,
                ]),
            )
            .refine(uniqueSubSetups, UNIQUE_SUB_SETUPS)
            .optional(),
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
