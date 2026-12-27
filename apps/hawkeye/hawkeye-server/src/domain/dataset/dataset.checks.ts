import {
    columnOf,
    type DatasetId,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    checkFilter,
    COUNT,
    type DatasetFilter,
    type DatasetGroupsQuery,
    type DatasetRowsQuery,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { DatasetQueryError } from "./dataset.error";

export function checkFilters(id: DatasetId, filters: DatasetFilter[]): void {
    for (const filter of filters) {
        const problem = checkFilter(id, filter);
        if (problem) throw new DatasetQueryError(problem);
    }
}

function checkColumns(id: DatasetId, columns: string[]): void {
    for (const column of columns) {
        if (!columnOf(id, column)) {
            throw new DatasetQueryError(`There is no column ${column}`);
        }
    }
}

export function checkRowsQuery(id: DatasetId, query: DatasetRowsQuery): void {
    const { filters, columns, sort } = query;
    checkFilters(id, filters);
    checkColumns(id, sort ? [...columns, sort.column] : columns);
}

export function checkGroupsQuery(
    id: DatasetId,
    { filters, groupBy, summaries, sort }: DatasetGroupsQuery,
): void {
    checkFilters(id, filters);
    checkColumns(id, [groupBy, ...Object.keys(summaries)]);
    if (
        Object.keys(summaries).some((c) => columnOf(id, c)!.type !== "number")
    ) {
        throw new DatasetQueryError("Only numbers have a summary");
    }
    if (![COUNT, groupBy, ...Object.keys(summaries)].includes(sort.column)) {
        throw new DatasetQueryError(`Groups can't be sorted by ${sort.column}`);
    }
}
