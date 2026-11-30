import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type { IngredientCreateInput } from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import { queryOptions } from "@tanstack/react-query";
import { request, toQueryString } from "./http";

export type IngredientWithTags = Ingredient & { tags: Tag[] };

export const ingredientKeys = { all: ["ingredients"] as const };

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
