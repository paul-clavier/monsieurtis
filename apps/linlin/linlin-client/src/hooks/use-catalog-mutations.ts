import { createIngredient, ingredientKeys } from "@/api/ingredients";
import { createTag, tagKeys } from "@/api/setups";
import type { IngredientCreateInput } from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import type { TagCreateInput } from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export const useCreateTag = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: TagCreateInput) => createTag(data),
        onSuccess: () =>
            queryClient.invalidateQueries({ queryKey: tagKeys.all }),
    });
};

export const useCreateIngredient = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: IngredientCreateInput) => createIngredient(data),
        onSuccess: () =>
            Promise.all([
                queryClient.invalidateQueries({ queryKey: ingredientKeys.all }),
                queryClient.invalidateQueries({ queryKey: tagKeys.all }),
            ]),
    });
};
