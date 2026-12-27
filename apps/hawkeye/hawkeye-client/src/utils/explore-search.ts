import type {
    Cell,
    DatasetId,
    Summary,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    columnOf,
    columnsOf,
    DATASET_IDS,
    SUMMARIES,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    checkFilter,
    DatasetFilter,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { z } from "zod";

export const MOST_GROUPS = 3;

/** What the page shows, kept in its address. */
export const ExploreSearch = z.object({
    data: z.enum(DATASET_IDS).optional().catch(undefined),
    /** Those shown, in order. Nothing: the usual ones. */
    columns: z.array(z.string()).optional().catch(undefined),
    filters: z.array(DatasetFilter).optional().catch(undefined),
    /** One inside the other. */
    groups: z.array(z.string()).max(MOST_GROUPS).optional().catch(undefined),
    sort: z
        .object({ column: z.string(), isDescending: z.boolean() })
        .optional()
        .catch(undefined),
    summaries: z
        .record(z.string(), z.enum(SUMMARIES))
        .optional()
        .catch(undefined),
});
export type ExploreSearch = z.infer<typeof ExploreSearch>;

export interface ExploreView {
    id: DatasetId;
    columns: string[];
    filters: DatasetFilter[];
    groups: string[];
    sort: NonNullable<ExploreSearch["sort"]> | null;
    summaries: Record<string, Summary>;
}

export const usualColumns = (id: DatasetId): string[] =>
    Object.entries(columnsOf(id)).flatMap(([column, { isHidden }]) =>
        isHidden ? [] : [column],
    );

/** An address may be old, or typed: what isn't in the dataset is left out. */
export function toView(search: ExploreSearch): ExploreView {
    const id = search.data ?? "matches";
    const exists = (column: string) => !!columnOf(id, column);
    const columns = (search.columns ?? []).filter(exists);
    const groups = (search.groups ?? []).filter(exists);
    const shown = columns.length > 0 ? columns : usualColumns(id);
    return {
        id,
        // The name of a group says it once for all its rows.
        columns: shown.filter((column) => !groups.includes(column)),
        filters: (search.filters ?? []).filter(
            (filter) => checkFilter(id, filter) === null,
        ),
        groups,
        sort: search.sort && exists(search.sort.column) ? search.sort : null,
        summaries: Object.fromEntries(
            Object.entries(columnsOf(id)).flatMap(([column, { summary }]) =>
                summary
                    ? [[column, search.summaries?.[column] ?? summary]]
                    : [],
            ),
        ),
    };
}

/** What the rows of a group have in common. */
export function groupFilter(
    id: DatasetId,
    column: string,
    key: Cell,
): DatasetFilter {
    if (key === null) return { column, operator: "isEmpty" };
    return columnOf(id, column)?.type === "enum"
        ? { column, operator: "anyOf", value: [String(key)] }
        : { column, operator: "is", value: key };
}
