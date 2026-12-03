import { Entity, Mutable } from "@monsieurtis/core";
import { Ingredient } from "./ingredient.entity";
import {
    Setup,
    SetupIngredientWithIngredient,
    SetupTextBlock,
} from "./setup.entity";

/**
 * A cook-up: setups picked for one day of cooking ("Commis" prepares it).
 * Tambouilles are personal: only their owner sees them.
 */
export interface Tambouille extends Entity {
    /** Kratos identity ID of the author. */
    ownerId: string;
    name: string;
    /** Day of the cook-up, `YYYY-MM-DD`. */
    date: string;
}

export interface TambouilleRelations {
    /** The picked setups, in the order they were picked. */
    setups: Setup[];
}

export type TambouilleWithSetups = Tambouille & TambouilleRelations;

export interface TambouilleFilters {
    ownerId: string;
}

export type TambouilleCreate = Mutable<Tambouille> & {
    /** In display order. */
    setupIds: string[];
};

/** `undefined` keeps a field; `setupIds` replaces the whole selection. */
export type TambouilleUpdate = Partial<Omit<TambouilleCreate, "ownerId">>;

// ---- plan ------------------------------------------------------------------

export interface IngredientAmount {
    quantity: number;
    unit: string;
}

/** One line of a shopping list: an ingredient and how much of it, per unit. */
export interface TambouilleListItem {
    ingredient: Ingredient;
    /** One entry per unit that could not be converted into another. */
    amounts: IngredientAmount[];
}

/** One setup to prepare, with its ingredients scaled to `batches`. */
export interface CookingStep {
    setup: Setup;
    /** How many times the setup is needed (sub-setups shared by dishes add up). */
    batches: number;
    /** Ingredients for all batches, in the setup's order. */
    ingredients: SetupIngredientWithIngredient[];
    /** The setup's write-up, sub-setups left out (they are steps of their own). */
    textBlocks: SetupTextBlock[];
    /** Sub-setups, prepared in earlier steps. */
    subSetups: Setup[];
    /** Steps of this cook-up that use this setup. */
    usedIn: Setup[];
    /** Picked directly, not only pulled in as a sub-setup. */
    picked: boolean;
}

export interface TambouillePlan {
    /** What to buy. */
    shopping: TambouilleListItem[];
    /** Measured by the spoon or pinch (spices, salt, oil…): check you have it. */
    pantry: TambouilleListItem[];
    /** Every setup to prepare, sub-setups before the setups that use them. */
    cooking: CookingStep[];
}

export type TambouilleWithSetupsAndPlan = TambouilleWithSetups & {
    plan: TambouillePlan;
};
