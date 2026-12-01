import { Entity, Mutable } from "@monsieurtis/core";
import { Ingredient } from "./ingredient.entity";
import { SetupPhoto } from "./setup-photo.entity";
import { Tag } from "./tag.entity";

export interface Setup extends Entity {
    name: string;
    label: string;
    description: string;
    /** Hands-on duration, in minutes. */
    cookingDuration: number;
    /** Duration on the heat (oven, stove…), in minutes. */
    heatingDuration: number;
    capacity: number | null;
    dressing: string | null;
    /** Kratos identity ID of the author. */
    ownerId: string;
    /**
     * Readable by everyone, including anonymous visitors. Invariant: every
     * sub-setup (at any depth) of a public setup is public.
     */
    isPublic: boolean;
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

export interface SetupRelations {
    ingredients: SetupIngredientWithIngredient[];
    subSetups: Setup[];
    parentSetups: SetupWithPhotos[];
    tags: Tag[];
    photos: SetupPhoto[];
}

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
    root: boolean;
    visibility: SetupVisibility;
    /**
     * Access scope: public setups plus those owned by this Kratos identity
     * (`null` = anonymous, public only). Set by the server, never by clients.
     */
    visibleTo: string | null;
}

export type SetupCreate = Mutable<Setup> & {
    tagNames: string[];
    /** In display order: `position` is the index in this list. */
    ingredients: Omit<SetupIngredient, "setupId" | "position">[];
    subSetupIds: string[];
    newSubSetups: SetupCreate[];
};

/**
 * Ownership is fixed at creation. Lists (`tagNames`, `ingredients`,
 * `subSetupIds`) replace the current ones when set.
 */
export type SetupUpdate = Partial<Omit<Mutable<Setup>, "ownerId">> &
    Partial<Pick<SetupCreate, "tagNames" | "ingredients" | "subSetupIds">>;
