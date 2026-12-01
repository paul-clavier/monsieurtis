import type {
    TambouilleWithSetups,
    TambouilleWithSetupsAndPlan,
} from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import type {
    TambouilleCreateDTO,
    TambouilleUpdateDTO,
} from "@monsieurtis/linlin-interfaces/dto/tambouille.dto";
import { queryOptions } from "@tanstack/react-query";
import { request } from "./http";

export const tambouilleKeys = {
    all: ["tambouilles"] as const,
    list: () => [...tambouilleKeys.all, "list"] as const,
    detail: (id: string) => [...tambouilleKeys.all, "detail", id] as const,
};

/** The viewer's cook-ups, latest date first. */
export const tambouillesQueryOptions = () =>
    queryOptions({
        queryKey: tambouilleKeys.list(),
        queryFn: () => request<TambouilleWithSetups[]>("/tambouilles"),
    });

/** One cook-up with its shopping, pantry and cooking lists. */
export const tambouilleQueryOptions = (id: string) =>
    queryOptions({
        queryKey: tambouilleKeys.detail(id),
        queryFn: () =>
            request<TambouilleWithSetupsAndPlan>(`/tambouilles/${id}`),
    });

export const createTambouille = (data: TambouilleCreateDTO) =>
    request<{ id: string }>("/tambouilles", { method: "POST", json: data });

export const updateTambouille = (id: string, data: TambouilleUpdateDTO) =>
    request<{ id: string }>(`/tambouilles/${id}`, {
        method: "PATCH",
        json: data,
    });

export const deleteTambouille = (id: string) =>
    request<{ id: string }>(`/tambouilles/${id}`, { method: "DELETE" });
