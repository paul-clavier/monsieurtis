import {
    createSetup,
    deleteSetup,
    deleteSetupPhoto,
    setupKeys,
    tagKeys,
    updateSetup,
    uploadSetupPhoto,
} from "@/api/setups";
import { tambouilleKeys } from "@/api/tambouilles";
import type {
    SetupCreateDTO,
    SetupUpdateInput,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export interface CreateSetupVariables {
    setup: SetupCreateDTO;
    photos: File[];
    /** Publish private sub-setups too (after the user confirmed it). */
    publishDescendants?: boolean;
}

export interface CreateSetupResult {
    id: string;
    failedPhotos: File[];
}

export const useCreateSetup = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({
            setup,
            photos,
            publishDescendants = false,
        }: CreateSetupVariables): Promise<CreateSetupResult> => {
            const { id } = await createSetup({ ...setup, publishDescendants });
            const uploads = await Promise.allSettled(
                photos.map((photo) => uploadSetupPhoto(id, photo)),
            );
            return {
                id,
                failedPhotos: photos.filter(
                    (_, index) => uploads[index]?.status === "rejected",
                ),
            };
        },
        onSettled: () =>
            Promise.all([
                queryClient.invalidateQueries({ queryKey: setupKeys.all }),
                queryClient.invalidateQueries({ queryKey: tagKeys.all }),
            ]),
    });
};

export const useUploadSetupPhotos = (setupId: string) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (files: File[]) =>
            Promise.all(files.map((file) => uploadSetupPhoto(setupId, file))),
        onSettled: () =>
            queryClient.invalidateQueries({ queryKey: setupKeys.all }),
    });
};

export const useDeleteSetupPhoto = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (photoId: string) => deleteSetupPhoto(photoId),
        onSettled: () =>
            queryClient.invalidateQueries({ queryKey: setupKeys.all }),
    });
};

export const useUpdateSetup = (setupId: string) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: SetupUpdateInput) => updateSetup(setupId, data),
        onSettled: () =>
            Promise.all([
                queryClient.invalidateQueries({ queryKey: setupKeys.all }),
                queryClient.invalidateQueries({ queryKey: tagKeys.all }),
            ]),
    });
};

/**
 * Deleting a setup also takes it out of the setups and cook-ups that use it,
 * so those refetch too. Its own detail query is left alone: the page showing
 * it navigates away, and refetching it would only 404.
 */
export const useDeleteSetup = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => deleteSetup(id),
        onSettled: (_data, _error, id) =>
            Promise.all([
                queryClient.invalidateQueries({
                    queryKey: setupKeys.all,
                    predicate: (query) =>
                        query.queryKey.join("/") !==
                        setupKeys.detail(id).join("/"),
                }),
                queryClient.invalidateQueries({ queryKey: tagKeys.all }),
                queryClient.invalidateQueries({
                    queryKey: tambouilleKeys.all,
                }),
            ]),
    });
};
