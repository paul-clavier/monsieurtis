import { ROUNDS, SURFACES, TOURNAMENT_CATEGORIES } from "./tournament.entity";

export type ColumnType = "text" | "number" | "date" | "boolean" | "enum";

/** What a column of a group of rows says. */
export const SUMMARIES = ["avg", "sum", "min", "max"] as const;
export type Summary = (typeof SUMMARIES)[number];

export interface DatasetColumn {
    label: string;
    type: ColumnType;
    /** The values of an `enum`, in their order. */
    options?: readonly string[];
    /** Of numbers, for a group. */
    summary?: Summary;
    /** Not shown at first. */
    isHidden?: boolean;
}

export interface Dataset {
    label: string;
    /** What a row is. */
    description: string;
    columns: Record<string, DatasetColumn>;
}

const text = (label: string, rest: Partial<DatasetColumn> = {}) =>
    ({ label, type: "text", ...rest }) as const;
const number = (
    label: string,
    summary: Summary = "avg",
    rest: Partial<DatasetColumn> = {},
) => ({ label, type: "number", summary, ...rest }) as const;
const date = (label: string, rest: Partial<DatasetColumn> = {}) =>
    ({ label, type: "date", ...rest }) as const;
const boolean = (label: string, rest: Partial<DatasetColumn> = {}) =>
    ({ label, type: "boolean", ...rest }) as const;
const options = (
    label: string,
    values: readonly string[],
    rest: Partial<DatasetColumn> = {},
) => ({ label, type: "enum", options: values, ...rest }) as const;

const HIDDEN = { isHidden: true };

/** Of the tournament, in every dataset that has one. */
const EVENT = {
    tournament: text("Tournament"),
    season: number("Season", "max"),
    category: options("Type", TOURNAMENT_CATEGORIES),
    surface: options("Surface", SURFACES),
    startsOn: date("Started"),
};

export const DATASETS = {
    matches: {
        label: "Matches",
        description: "a match",
        columns: {
            startsOn: EVENT.startsOn,
            tournament: EVENT.tournament,
            season: EVENT.season,
            category: EVENT.category,
            surface: EVENT.surface,
            round: options("Round", ROUNDS),
            winner: text("Winner"),
            loser: text("Loser"),
            score: text("Score"),
            winnerRank: number("Winner's rank"),
            loserRank: number("Loser's rank"),
            minutes: number("Minutes"),
            sets: number("Sets"),
            winnerAces: number("Winner's aces", "avg", HIDDEN),
            loserAces: number("Loser's aces", "avg", HIDDEN),
            ending: options(
                "Ending",
                [
                    "COMPLETED",
                    "RETIRED",
                    "WALKOVER",
                    "DEFAULTED",
                    "ABANDONED",
                    "UNKNOWN",
                ],
                HIDDEN,
            ),
            winnerCountry: text("Winner's country", HIDDEN),
            loserCountry: text("Loser's country", HIDDEN),
        },
    },
    stats: {
        label: "Match statistics",
        description: "a player in a match that has statistics",
        columns: {
            player: text("Player"),
            opponent: text("Opponent"),
            isWinner: boolean("Won"),
            startsOn: EVENT.startsOn,
            tournament: EVENT.tournament,
            season: EVENT.season,
            category: EVENT.category,
            surface: EVENT.surface,
            round: options("Round", ROUNDS, HIDDEN),
            aces: number("Aces"),
            doubleFaults: number("Double faults"),
            firstServesIn: number("1st serves in %"),
            firstServesWon: number("1st serves won %"),
            secondServesWon: number("2nd serves won %"),
            serviceGames: number("Service games", "avg", HIDDEN),
            breakPointsSaved: number("Break points saved"),
            breakPointsFaced: number("Break points faced"),
            minutes: number("Minutes", "avg", HIDDEN),
        },
    },
    results: {
        label: "Results",
        description: "a player in a tournament",
        columns: {
            player: text("Player"),
            country: text("Country", HIDDEN),
            tournament: EVENT.tournament,
            season: EVENT.season,
            category: EVENT.category,
            surface: EVENT.surface,
            startsOn: EVENT.startsOn,
            reached: options("Reached", ROUNDS),
            points: number("Ranking points", "sum"),
            seed: number("Seed", "min"),
            entryType: text("Entry", HIDDEN),
        },
    },
    players: {
        label: "Players",
        description: "a player who was ranked, or played on the main tour",
        columns: {
            player: text("Player"),
            country: text("Country"),
            bornOn: date("Born"),
            hand: options("Hand", ["R", "L", "A"]),
            heightCm: number("Height (cm)"),
            bestRank: number("Best rank", "min"),
            weeksAtNo1: number("Weeks at No. 1", "sum"),
            titles: number("Titles", "sum"),
            slamTitles: number("Grand Slams", "sum"),
            wins: number("Wins", "sum"),
            losses: number("Losses", "sum"),
            winRate: number("Won %"),
            firstSeason: number("First season", "min"),
            lastSeason: number("Last season", "max"),
        },
    },
    tournaments: {
        label: "Tournaments",
        description: "a tournament in a season",
        columns: {
            tournament: EVENT.tournament,
            season: EVENT.season,
            category: EVENT.category,
            surface: EVENT.surface,
            startsOn: EVENT.startsOn,
            city: text("City"),
            sponsor: text("Sponsor's name", HIDDEN),
            drawSize: number("Draw"),
            champion: text("Champion"),
            finalist: text("Finalist"),
            score: text("Final"),
        },
    },
    rankings: {
        label: "Weekly rankings",
        description: "a player in the official ranking of a week",
        columns: {
            date: date("Week"),
            rank: number("Rank", "min"),
            player: text("Player"),
            country: text("Country"),
            points: number("Points", "max"),
        },
    },
    points: {
        label: "Points",
        description: "a point, in the 11,000 or so matches that have them",
        columns: {
            tournament: EVENT.tournament,
            season: EVENT.season,
            category: EVENT.category,
            surface: EVENT.surface,
            round: options("Round", ROUNDS, HIDDEN),
            server: text("Server"),
            receiver: text("Receiver"),
            setNo: number("Set", "max"),
            gameNo: number("Game", "max"),
            no: number("Point", "max"),
            isWonByServer: boolean("Server won"),
            outcome: options("Ended with", [
                "ACE",
                "UNRETURNED_SERVE",
                "DOUBLE_FAULT",
                "WINNER",
                "FORCED_ERROR",
                "UNFORCED_ERROR",
                "UNKNOWN",
            ]),
            serveNo: number("Serve"),
            serveKmh: number("Serve (km/h)"),
            rallyLength: number("Shots"),
        },
    },
} as const satisfies Record<string, Dataset>;

export type DatasetId = keyof typeof DATASETS;
export const DATASET_IDS = Object.keys(DATASETS) as DatasetId[];
export type ColumnId<TId extends DatasetId = DatasetId> = TId extends DatasetId
    ? keyof (typeof DATASETS)[TId]["columns"] & string
    : never;

/** The same, for a dataset only known at run time. */
export const columnsOf = (id: DatasetId): Record<string, DatasetColumn> =>
    DATASETS[id].columns;
/** Undefined for a name that isn't one of its columns, whoever sent it. */
export const columnOf = (
    id: DatasetId,
    column: string,
): DatasetColumn | undefined => {
    const columns = columnsOf(id);
    return Object.hasOwn(columns, column) ? columns[column] : undefined;
};

export type Cell = string | number | boolean | null;

export interface DatasetRows {
    /** In the order of the columns asked for. */
    rows: Cell[][];
    /** Whether there are more after these. */
    hasMore: boolean;
}

export interface DatasetGroup {
    key: Cell;
    count: number;
    /** By column: its summary. */
    summaries: Record<string, number | null>;
}

export interface DatasetGroups {
    groups: DatasetGroup[];
    hasMore: boolean;
}
