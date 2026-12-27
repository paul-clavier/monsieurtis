import type { Cell } from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";

export interface Position {
    line: number;
    column: number;
}

/** A rectangle of cells, from where it was started to where it is now. */
export interface Selection {
    from: Position;
    to: Position;
}

export const boundsOf = ({ from, to }: Selection) => ({
    top: Math.min(from.line, to.line),
    bottom: Math.max(from.line, to.line),
    left: Math.min(from.column, to.column),
    right: Math.max(from.column, to.column),
});

/** What a spreadsheet takes when it is pasted. */
export const toTabs = (cells: Cell[][]): string =>
    cells
        .map((line) =>
            line
                .map((cell) => String(cell ?? "").replace(/[\t\r\n]+/g, " "))
                .join("\t"),
        )
        .join("\n");

export interface Totals {
    count: number;
    /** Null without a number. */
    sum: number | null;
    average: number | null;
    min: number | null;
    max: number | null;
}

export function totalsOf(cells: Cell[]): Totals {
    const filled = cells.filter((cell) => cell !== null);
    const numbers = filled.filter((cell) => typeof cell === "number");
    if (numbers.length === 0) {
        const none = { sum: null, average: null, min: null, max: null };
        return { count: filled.length, ...none };
    }
    const sum = numbers.reduce((total, value) => total + value, 0);
    return {
        count: filled.length,
        sum,
        average: sum / numbers.length,
        min: numbers.reduce((a, b) => Math.min(a, b)),
        max: numbers.reduce((a, b) => Math.max(a, b)),
    };
}
