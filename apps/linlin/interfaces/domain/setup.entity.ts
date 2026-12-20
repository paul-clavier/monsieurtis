import { Entity, Mutable } from "@monsieurtis/core";
import { Ingredient } from "./ingredient.entity";
import { SetupPhoto } from "./setup-photo.entity";
import { Tag } from "./tag.entity";

export interface Setup extends Entity {
    name: string;
    label: string;
    /** Hands-on duration, in minutes. */
    cookingDuration: number;
    /** Duration on the heat (oven, stove…), in minutes. */
    heatingDuration: number;
    /** Waiting time (resting, chilling, rising…), in minutes. 0 for none. */
    restDuration: number;
    capacity: number | null;
    /** Kratos identity ID of the author. */
    ownerId: string;
    /**
     * Readable by everyone, including anonymous visitors. Invariant: every
     * sub-setup (at any depth) of a public setup is public.
     */
    isPublic: boolean;
    /**
     * A dish of its own ("Plat"), as opposed to a component only meant to go
     * into other setups. Set by the author, independent of sub-setup links.
     */
    isRoot: boolean;
    /** Where the recipe comes from (an http(s) URL), if anywhere. */
    sourceUrl: string | null;
}

/** `public`: setups anyone can read. `private`: the viewer's own private setups. */
export type SetupVisibility = "public" | "private";

export interface SetupIngredient {
    setupId: string;
    ingredientId: string;
    quantity: number;
    unit: string;
    /** Order in the setup's ingredient list, from 0. */
    position: number;
}

export type SetupIngredientWithIngredient = SetupIngredient & {
    ingredient: Ingredient;
};

export type SetupWithPhotos = Setup & { photos: SetupPhoto[] };

/**
 * A section of a setup's write-up, in reading order: free text ("Method",
 * "Dressing"…) or a sub-setup, shown with its own ingredients and method.
 */
interface SetupBlockBase extends Entity {
    setupId: string;
    /** Order in the setup's write-up, from 0. */
    position: number;
}

export interface SetupTextBlock extends SetupBlockBase {
    kind: "text";
    /** Heading of the section; empty for none. */
    title: string;
    body: string;
}

/** Invariant: `subSetupId` is one of the setup's sub-setups. */
export interface SetupRecipeBlock extends SetupBlockBase {
    kind: "setup";
    subSetupId: string;
}

export type SetupBlock = SetupTextBlock | SetupRecipeBlock;
export type SetupBlockKind = SetupBlock["kind"];

export type SetupBlockWithSubSetup =
    | SetupTextBlock
    | (SetupRecipeBlock & { subSetup: Setup });

export interface SetupRelations {
    ingredients: SetupIngredientWithIngredient[];
    blocks: SetupBlockWithSubSetup[];
    subSetups: Setup[];
    parentSetups: SetupWithPhotos[];
    tags: Tag[];
    photos: SetupPhoto[];
}

/** A setup with what it takes to write it out: a sub-recipe of a page. */
export type SetupWithIngredientsAndBlocks = Setup &
    Pick<SetupRelations, "ingredients" | "blocks">;

export interface SetupFilters {
    ids: string[];
    name: string;
    search: string;
    /** Has each of these tags, or a tag below it. */
    tagsAll: string[];
    /** Has one of these tags, or a tag below one of them. */
    tagsAny: string[];
    /**
     * Has, for each list, at least one of its tags. What `tagsAll` and
     * `tagsAny` become once expanded to the tags below. Set by the server.
     */
    tagsEach: string[][];
    /** `isRoot` equals this. */
    root: boolean;
    visibility: SetupVisibility;
    /**
     * Access scope: public setups plus those owned by this Kratos identity
     * (`null` = anonymous, public only). Set by the server, never by clients.
     */
    visibleTo: string | null;
}

/**
 * A block to write, in display order (`position` is the index in the list).
 * `newSetup` points at `newSubSetups[newSubSetupIndex]` of the same setup,
 * whose id is only known once it is created.
 */
export type SetupBlockCreate =
    | Pick<SetupTextBlock, "kind" | "title" | "body">
    | Pick<SetupRecipeBlock, "kind" | "subSetupId">
    | { kind: "newSetup"; newSubSetupIndex: number };

export type SetupCreate = Mutable<Setup> & {
    tagNames: string[];
    /** In display order: `position` is the index in this list. */
    ingredients: Omit<SetupIngredient, "setupId" | "position">[];
    blocks: SetupBlockCreate[];
    /** Every existing sub-setup the blocks point at. */
    subSetupIds: string[];
    newSubSetups: SetupCreate[];
};

/**
 * Ownership is fixed at creation. Lists (`tagNames`, `ingredients`,
 * `blocks`, `subSetupIds`) replace the current ones when set; `blocks` and
 * `subSetupIds` are set together.
 */
export type SetupUpdate = Partial<Omit<Mutable<Setup>, "ownerId">> &
    Partial<Pick<SetupCreate, "tagNames" | "ingredients" | "subSetupIds">> & {
        blocks?: Exclude<SetupBlockCreate, { kind: "newSetup" }>[];
    };
