import { Entity, Mutable } from "@monsieurtis/core";
import { Tag } from "./tag.entity";

export interface IngredientFilters {
    search: string;
    name: string;
    ids: string[];
}
export interface IngredientRelations {
    tags: Tag[];
}

export interface Ingredient extends Entity, Partial<IngredientRelations> {
    name: string;
    label: string;
    /** French name; `null` falls back to `label`. */
    labelFr: string | null;
    /** Unit pre-filled when the ingredient is added to a setup. */
    defaultUnit: string | null;
}

export type IngredientCreate = Omit<
    Mutable<Ingredient>,
    keyof IngredientRelations
> & {
    tagNames: string[];
};
