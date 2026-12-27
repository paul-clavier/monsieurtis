import type {
    Cell,
    DatasetColumn,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type {
    Round,
    Surface,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { ROUNDS } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { formatDate, formatRound } from "./format";
import { SURFACE_IDS, surfaceLabel } from "./kinds";

const CATEGORIES: Record<TournamentCategory, string> = {
    GRAND_SLAM: "Grand Slam",
    MASTERS_1000: "Masters 1000",
    ATP_500: "ATP 500",
    ATP_250: "ATP 250",
    ATP_FINALS: "ATP Finals",
    NEXT_GEN_FINALS: "Next Gen Finals",
    TEAM_EVENT: "Team event",
    DAVIS_CUP: "Davis Cup",
    OLYMPICS: "Olympics",
    CHALLENGER: "Challenger",
    ITF: "ITF",
};
export const categoryLabel = (category: TournamentCategory) =>
    CATEGORIES[category];

const OTHERS: Record<string, string> = {
    R: "Right",
    L: "Left",
    A: "Both",
};

/** "UNFORCED_ERROR" → "Unforced error". */
const toWords = (value: string) =>
    value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ");

export function optionLabel(value: string): string {
    if (value in CATEGORIES) return CATEGORIES[value as TournamentCategory];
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
