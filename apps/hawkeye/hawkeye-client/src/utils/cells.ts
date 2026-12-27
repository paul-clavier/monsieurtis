import type {
    Cell,
    DatasetColumn,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    CATEGORY_LABELS,
    formatDate,
    formatRound,
    surfaceLabel,
} from "@monsieurtis/hawkeye-interfaces/domain/format";
import type {
    Round,
    Surface,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { ROUNDS } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { SURFACE_IDS } from "./kinds";

const OTHERS: Record<string, string> = {
    R: "Right",
    L: "Left",
    A: "Both",
};

/** "UNFORCED_ERROR" → "Unforced error". */
const toWords = (value: string) =>
    value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ");

export function optionLabel(value: string): string {
    if (value in CATEGORY_LABELS)
        return CATEGORY_LABELS[value as TournamentCategory];
    if (ROUNDS.includes(value as Round)) return formatRound(value as Round);
    if ([...SURFACE_IDS, "CARPET"].includes(value)) {
        return surfaceLabel(value as Surface);
    }
    return OTHERS[value] ?? toWords(value);
}

/** What a filter offers: nobody looks for carpet. */
export const optionsOf = ({ options = [] }: DatasetColumn) =>
    options.filter((option) => option !== "CARPET");

const numbers = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
/** A year isn't "2,026". */
const isYear = (label: string) => /season/i.test(label);

export function formatCell(value: Cell, column: DatasetColumn): string {
    if (value === null) return "";
    switch (column.type) {
        case "number":
            return isYear(column.label)
                ? String(value)
                : numbers.format(Number(value));
        case "date":
            return formatDate(String(value));
        case "boolean":
            return value ? "Yes" : "No";
        case "enum":
            return optionLabel(String(value));
        case "text":
            return String(value);
    }
}
