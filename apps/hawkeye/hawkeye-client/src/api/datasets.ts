import type {
    DatasetGroups,
    DatasetId,
    DatasetRows,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type {
    DatasetFilter,
    DatasetGroupsQuery,
    DatasetRowsQuery,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { get } from "./http";

const datasetQuery = <TResult>(
    id: DatasetId,
    what: "rows" | "groups" | "count",
    search: object,
) => {
    const path = `/datasets/${id}/${what}?q=${encodeURIComponent(JSON.stringify(search))}`;
    return queryOptions({
        queryKey: ["datasets", path],
        queryFn: ({ signal }) => get<TResult>(path, signal),
        staleTime: 5 * 60_000,
    });
};

export const rowsQuery = (id: DatasetId, search: DatasetRowsQuery) =>
    datasetQuery<DatasetRows>(id, "rows", search);

export const groupsQuery = (id: DatasetId, search: DatasetGroupsQuery) =>
    datasetQuery<DatasetGroups>(id, "groups", search);

export const countQuery = (id: DatasetId, filters: DatasetFilter[]) => ({
    ...datasetQuery<{ count: number }>(id, "count", { filters }),
    placeholderData: keepPreviousData,
});
