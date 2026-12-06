import {
    createIngredient,
    deleteIngredient,
    ingredientKeys,
    updateIngredient,
} from "@/api/ingredients";
import {
    createTag,
    deleteTag,
    setupKeys,
    tagKeys,
    updateTag,
    updateTagGroup,
    viewKeys,
} from "@/api/setups";
import type {
    IngredientCreateInput,
    IngredientUpdateInput,
} from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import type {
    TagCreateInput,
    TagGroupUpdateInput,
    TagUpdateInput,
} from "@monsieurtis/linlin-interfaces/dto/tag.dto";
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

/** Setups show ingredient names and tags: refresh them along. */
const useInvalidateIngredientUsers = () => {
    const queryClient = useQueryClient();
    return () =>
        Promise.all(
            [ingredientKeys.all, tagKeys.all, setupKeys.all].map((queryKey) =>
                queryClient.invalidateQueries({ queryKey }),
            ),
        );
};

export const useUpdateIngredient = () => {
    const invalidate = useInvalidateIngredientUsers();
    return useMutation({
        mutationFn: ({
            id,
            data,
        }: {
            id: string;
            data: IngredientUpdateInput;
        }) => updateIngredient(id, data),
        onSuccess: invalidate,
    });
};

export const useDeleteIngredient = () => {
    const invalidate = useInvalidateIngredientUsers();
    return useMutation({
        mutationFn: (id: string) => deleteIngredient(id),
        onSuccess: invalidate,
    });
};

/** A renamed or deleted tag shows up in setups, ingredients and saved views. */
const useInvalidateTagUsers = () => {
    const queryClient = useQueryClient();
    return () =>
        Promise.all(
            [tagKeys.all, setupKeys.all, viewKeys.all, ingredientKeys.all].map(
                (queryKey) => queryClient.invalidateQueries({ queryKey }),
            ),
        );
};

export const useUpdateTag = () => {
    const invalidate = useInvalidateTagUsers();
    return useMutation({
        mutationFn: ({ name, data }: { name: string; data: TagUpdateInput }) =>
            updateTag(name, data),
        onSuccess: invalidate,
    });
};

export const useDeleteTag = () => {
    const invalidate = useInvalidateTagUsers();
    return useMutation({
        mutationFn: (name: string) => deleteTag(name),
        onSuccess: invalidate,
    });
};

export const useUpdateTagGroup = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }: { id: string; data: TagGroupUpdateInput }) =>
            updateTagGroup(id, data),
        onSuccess: () =>
            queryClient.invalidateQueries({ queryKey: tagKeys.all }),
    });
};
