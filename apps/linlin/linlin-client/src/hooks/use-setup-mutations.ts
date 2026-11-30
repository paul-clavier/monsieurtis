import {
    createSetup,
    deleteSetupPhoto,
    setupKeys,
    tagKeys,
    updateSetup,
    uploadSetupPhoto,
} from "@/api/setups";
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
