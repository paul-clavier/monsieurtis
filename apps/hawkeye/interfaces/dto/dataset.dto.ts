import { z } from "zod";
import type { ColumnType, DatasetId } from "../domain/dataset.entity";
import { columnOf, SUMMARIES } from "../domain/dataset.entity";

/** What a filter compares with, by type of column. */
export const OPERATORS = {
    text: ["contains", "is", "isNot", "isEmpty", "isNotEmpty"],
    number: ["is", "atLeast", "atMost", "isEmpty", "isNotEmpty"],
    date: ["is", "atLeast", "atMost", "isEmpty", "isNotEmpty"],
    enum: ["anyOf", "isEmpty", "isNotEmpty"],
    boolean: ["is", "isEmpty", "isNotEmpty"],
} as const satisfies Record<ColumnType, readonly string[]>;
export type Operator = (typeof OPERATORS)[ColumnType][number];

export const PAGE_SIZE = 100;
/** Deeper, the database reads all that comes before for nothing. */
export const MOST_PAGES = 50;

const Column = z.string().max(40);

export const DatasetFilter = z.object({
    column: Column,
    operator: z.enum([
        "contains",
        "is",
        "isNot",
        "atLeast",
        "atMost",
        "anyOf",
        "isEmpty",
        "isNotEmpty",
    ]),
    value: z
        .union([
            z.string().max(100),
            z.number(),
            z.boolean(),
            z.array(z.string().max(40)).max(30),
        ])
        .optional(),
});
export type DatasetFilter = z.infer<typeof DatasetFilter>;

const Sort = z.object({ column: Column, isDescending: z.boolean() });

const Search = z.object({
    filters: z.array(DatasetFilter).max(20).default([]),
    page: z.number().int().min(0).max(MOST_PAGES).default(0),
});

/** `?q=` of `GET /datasets/:id/rows`, in JSON. */
export const DatasetRowsQuery = Search.extend({
    columns: z.array(Column).min(1).max(30),
    sort: Sort.nullable().default(null),
});
export type DatasetRowsQuery = z.infer<typeof DatasetRowsQuery>;

/** `count`: how many rows a group has. */
export const COUNT = "count";

/** `?q=` of `GET /datasets/:id/groups`. Sorted by its key, `count` or a summary. */
export const DatasetGroupsQuery = Search.extend({
    groupBy: Column,
    summaries: z.record(Column, z.enum(SUMMARIES)).default({}),
    sort: Sort.default({ column: COUNT, isDescending: true }),
});
export type DatasetGroupsQuery = z.infer<typeof DatasetGroupsQuery>;

/** Null when a filter makes sense, or what is wrong with it. */
export function checkFilter(
    dataset: DatasetId,
    { column: id, operator, value }: DatasetFilter,
): string | null {
    const column = columnOf(dataset, id);
    if (!column) return `There is no column ${id}`;
    const operators: readonly string[] = OPERATORS[column.type];
    if (!operators.includes(operator)) {
        return `${column.label} can't be compared this way`;
    }
    if (operator === "isEmpty" || operator === "isNotEmpty") return null;
    const isRight = {
        text: typeof value === "string" && value !== "",
        number: typeof value === "number",
        date: z.iso.date().safeParse(value).success,
        boolean: typeof value === "boolean",
        enum:
            Array.isArray(value) &&
            value.length > 0 &&
            value.every((one) => column.options?.includes(one)),
    }[column.type];
    return isRight ? null : `${column.label} has a wrong value`;
}
