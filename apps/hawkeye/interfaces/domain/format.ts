import type { RankedPlayer } from "./ranking.entity";
import type { RecordHolder, RecordUnit } from "./record.entity";
import type { Round, Surface, TournamentCategory } from "./tournament.entity";

// How the pages write things, and the HTML that search engines read.

const numbers = new Intl.NumberFormat("en");
export const formatPoints = (points: number) => numbers.format(points);

const dates = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
});
export const formatDate = (date: string) => dates.format(new Date(date));

const ROUNDS: Record<Round, string> = {
    Q1: "Qualifying 1",
    Q2: "Qualifying 2",
    Q3: "Qualifying 3",
    Q4: "Qualifying 4",
    R128: "Round of 128",
    R64: "Round of 64",
    R32: "Round of 32",
    RR: "Group stage",
    R16: "Round of 16",
    QF: "Quarter-final",
    SF: "Semi-final",
    BR: "Bronze match",
    F: "Final",
    W: "Winner",
};
export const formatRound = (round: Round) => ROUNDS[round];

export const CATEGORY_LABELS: Record<TournamentCategory, string> = {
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

/** Carpet, that nobody plays on any more, and the unknown ones are "Other". */
export const surfaceLabel = (surface: Surface | null): string =>
    surface === "CLAY"
        ? "Clay"
        : surface === "HARD"
          ? "Hard"
          : surface === "GRASS"
            ? "Grass"
            : "Other";

const DAYS_A_YEAR = 365.25;
const shortNumbers = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

export function formatRecord(value: number, unit: RecordUnit): string {
    switch (unit) {
        case "count":
            return shortNumbers.format(value);
        case "percent":
            return `${value.toFixed(1)}%`;
        case "km/h":
            return `${value} km/h`;
        case "minutes":
            return `${Math.floor(value / 60)} h ${String(value % 60).padStart(2, "0")}`;
        case "days": {
            const years = Math.floor(value / DAYS_A_YEAR);
            const days = Math.floor(value - years * DAYS_A_YEAR);
            return `${years} y ${days} d`;
        }
    }
}

export const nameOf = ({
    firstName,
    lastName,
}: Pick<RankedPlayer, "firstName" | "lastName">) => `${firstName} ${lastName}`;

/** Where and when it was done. */
export function describeHolder(holder: RecordHolder): string {
    const { tournament, detail, from, to } = holder;
    if (tournament) return `${tournament.name} ${tournament.season}`;
    // A season says when by itself.
    if (detail && /^\d{4}$/.test(detail)) return detail;
    const years = [from?.slice(0, 4), to?.slice(0, 4)];
    const when =
        from === to && from
            ? formatDate(from)
            : years[0] === years[1]
              ? (years[0] ?? "")
              : years.join("–");
    return detail ? `${detail}, ${when}` : when;
}
