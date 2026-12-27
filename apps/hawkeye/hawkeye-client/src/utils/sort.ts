export type SortValue = string | number | null;
export type Direction = "asc" | "desc";

/** A copy in order. Unknown values are last, whatever the direction. */
export function sortedBy<TRow>(
    rows: TRow[],
    valueOf: (row: TRow) => SortValue,
    direction: Direction,
): TRow[] {
    const sign = direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
        const [x, y] = [valueOf(a), valueOf(b)];
        if (x === y) return 0;
        if (x === null) return 1;
        if (y === null) return -1;
        return typeof x === "string" && typeof y === "string"
            ? sign * x.localeCompare(y)
            : sign * (x < y ? -1 : 1);
    });
}
