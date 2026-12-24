import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type {
    IngredientCreateInput,
    IngredientUpdateInput,
} from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import { queryOptions } from "@tanstack/react-query";
import { request, toQueryString } from "./http";

export type IngredientWithTags = Ingredient & { tags: Tag[] };

export type IngredientWithTagsAndUsage = IngredientWithTags & {
    setupCount: number;
};

export const ingredientKeys = {
    all: ["ingredients"] as const,
    usage: () => [...ingredientKeys.all, "usage"] as const,
};

/** The whole catalog (a few hundred rows): picked from client-side. */
export const ingredientsQueryOptions = () =>
    queryOptions({
        queryKey: ingredientKeys.all,
        queryFn: () =>
            request<IngredientWithTags[]>(
                `/ingredients${toQueryString({
                    include: "tags",
                    sort: "label:ASC",
                })}`,
            ),
        staleTime: 5 * 60_000,
    });

export const createIngredient = (data: IngredientCreateInput) =>
    request<{ id: string }>("/ingredients", { method: "POST", json: data });

/** The catalog with how many setups use each ingredient, for its page. */
export const ingredientUsageQueryOptions = () =>
    queryOptions({
        queryKey: ingredientKeys.usage(),
        queryFn: () =>
            request<IngredientWithTagsAndUsage[]>(
                `/ingredients${toQueryString({
                    include: "tags,setupCount",
                    sort: "label:ASC",
                })}`,
            ),
    });

export const updateIngredient = (id: string, data: IngredientUpdateInput) =>
    request<{ id: string }>(`/ingredients/${id}`, {
        method: "PATCH",
        json: data,
    });

export const deleteIngredient = (id: string) =>
    request<{ id: string }>(`/ingredients/${id}`, { method: "DELETE" });
