import {
    createTambouille,
    deleteTambouille,
    tambouilleKeys,
    updateTambouille,
} from "@/api/tambouilles";
import type { TambouilleUpdateDTO } from "@monsieurtis/linlin-interfaces/dto/tambouille.dto";
import { useMutation, useQueryClient } from "@tanstack/react-query";

const useInvalidateTambouilles = () => {
    const queryClient = useQueryClient();
    return () =>
        queryClient.invalidateQueries({ queryKey: tambouilleKeys.all });
};

export const useCreateTambouille = () => {
    const invalidate = useInvalidateTambouilles();
    return useMutation({ mutationFn: createTambouille, onSettled: invalidate });
};

export const useUpdateTambouille = (id: string) => {
    const invalidate = useInvalidateTambouilles();
    return useMutation({
        mutationFn: (data: TambouilleUpdateDTO) => updateTambouille(id, data),
        onSettled: invalidate,
    });
};

export const useDeleteTambouille = () => {
    const invalidate = useInvalidateTambouilles();
    return useMutation({ mutationFn: deleteTambouille, onSettled: invalidate });
};
