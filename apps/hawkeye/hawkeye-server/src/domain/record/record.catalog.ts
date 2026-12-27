import type {
    RecordTag,
    RecordUnit,
    TennisRecord,
} from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import type {
    Surface,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

/** The matches a record is about. Nothing: all those of the main tour. */
export interface RecordScope {
    surface?: Surface;
    category?: TournamentCategory;
}

export type StreakOf =
    | "wins"
    | "losses"
    | "sets"
    | "tie-breaks"
    /** The four below are within one match, that has its points. */
    | "games"
    | "points"
    | "service-points"
    | "aces";

export type MatchFigure =
    | "aces"
    | "double-faults"
    | "break-points-saved"
    | "minutes"
    | "games";

/** Over a career, and for who played enough matches. */
export type Rate =
    | "match-wins"
    | "deciding-set-wins"
    | "tie-break-wins"
    | "service-games-held"
    | "first-serves-in"
    | "aces-per-match";

/** How a record is worked out: see `PostgresRecordRepository`. */
export type Measure = { scope?: RecordScope } & (
    | { of: "titles" | "wins"; per: "career" | "season" | "event" }
    | { of: "finals" | "wins-over-top-10" | "sets-6-0" | "tie-breaks-won" }
    | { of: "titles-in-a-row-at-an-event" }
    | { of: "streak"; what: StreakOf }
    | { of: "match-figure"; figure: MatchFigure }
    | { of: "aces"; per: "career" | "season" }
    | { of: "rate"; rate: Rate; atLeast: number }
    | { of: "fastest-serve" | "longest-rally" }
    | { of: "champion-age"; order: "youngest" | "oldest" }
    | { of: "champion-rank" }
    | { of: "no-1-age"; order: "youngest" | "oldest" }
    | { of: "weeks-in-top"; top: number; isInARow?: boolean }
    | { of: "seasons-ended-no-1" | "ranking-points" }
);

export type RecordDefinition = TennisRecord & { measure: Measure };

const define = (
    id: string,
    title: string,
    tags: RecordTag[],
    measure: Measure,
    { unit = "count", note }: { unit?: RecordUnit; note?: string } = {},
): RecordDefinition => ({ id, title, tags, measure, unit, note: note ?? null });

const SURFACES = [
    { key: "clay", tag: "Clay", surface: "CLAY", on: "on clay" },
    { key: "grass", tag: "Grass", surface: "GRASS", on: "on grass" },
    { key: "hard", tag: "Hard", surface: "HARD", on: "on hard courts" },
] as const;

/** A record, then the same on each surface. */
const withSurfaces = (
    id: string,
    title: string,
    tags: RecordTag[],
    measure: Measure,
    options?: { unit?: RecordUnit; note?: string },
): RecordDefinition[] => [
    define(id, title, tags, measure, options),
    ...SURFACES.map(({ key, tag, surface, on }) =>
        define(
            `${id}-${key}`,
            `${title} ${on}`,
            [...tags, tag],
            { ...measure, scope: { ...measure.scope, surface } },
            options,
        ),
    ),
];

const SLAM = { category: "GRAND_SLAM" } as const;
const MASTERS = { category: "MASTERS_1000" } as const;

const WITH_POINTS =
    "Within one match, among the 11,000 or so that have their points";
const WITH_STATS = "Not all matches have statistics, above all before 2010";

export const RECORDS: RecordDefinition[] = [
    ...withSurfaces("titles", "Most titles", ["Titles"], {
        of: "titles",
        per: "career",
    }),
    define("titles-slam", "Most Grand Slam titles", ["Titles", "Grand Slam"], {
        of: "titles",
        per: "career",
        scope: SLAM,
    }),
    define(
        "titles-masters",
        "Most Masters 1000 titles",
        ["Titles", "Masters 1000"],
        { of: "titles", per: "career", scope: MASTERS },
    ),
    define("titles-season", "Most titles in a season", ["Titles", "Season"], {
        of: "titles",
        per: "season",
    }),
    define("titles-event", "Most titles at one tournament", ["Titles"], {
        of: "titles",
        per: "event",
    }),
    define(
        "titles-event-streak",
        "Most titles in a row at one tournament",
        ["Titles", "Streak"],
        { of: "titles-in-a-row-at-an-event" },
        { note: "A year when it wasn't played doesn't end the streak" },
    ),
    define("finals", "Most finals", ["Titles"], { of: "finals" }),
    define("finals-slam", "Most Grand Slam finals", ["Titles", "Grand Slam"], {
        of: "finals",
        scope: SLAM,
    }),
    define(
        "champion-youngest",
        "Youngest champion",
        ["Titles", "Age"],
        { of: "champion-age", order: "youngest" },
        { unit: "days" },
    ),
    define(
        "champion-oldest",
        "Oldest champion",
        ["Titles", "Age"],
        { of: "champion-age", order: "oldest" },
        { unit: "days" },
    ),
    define(
        "champion-youngest-slam",
        "Youngest Grand Slam champion",
        ["Titles", "Age", "Grand Slam"],
        { of: "champion-age", order: "youngest", scope: SLAM },
        { unit: "days" },
    ),
    define(
        "champion-oldest-slam",
        "Oldest Grand Slam champion",
        ["Titles", "Age", "Grand Slam"],
        { of: "champion-age", order: "oldest", scope: SLAM },
        { unit: "days" },
    ),
    define(
        "champion-rank",
        "Lowest-ranked champion",
        ["Titles", "Ranking"],
        { of: "champion-rank" },
        { note: "The rank of the week" },
    ),
    define(
        "champion-rank-slam",
        "Lowest-ranked Grand Slam champion",
        ["Titles", "Ranking", "Grand Slam"],
        { of: "champion-rank", scope: SLAM },
        { note: "The rank of the week" },
    ),

    ...withSurfaces("wins", "Most matches won", ["Matches"], {
        of: "wins",
        per: "career",
    }),
    define(
        "wins-slam",
        "Most matches won at the Grand Slams",
        ["Matches", "Grand Slam"],
        { of: "wins", per: "career", scope: SLAM },
    ),
    define(
        "wins-masters",
        "Most matches won at the Masters 1000",
        ["Matches", "Masters 1000"],
        { of: "wins", per: "career", scope: MASTERS },
    ),
    define(
        "wins-season",
        "Most matches won in a season",
        ["Matches", "Season"],
        { of: "wins", per: "season" },
    ),
    define("wins-event", "Most matches won at one tournament", ["Matches"], {
        of: "wins",
        per: "event",
    }),
    define(
        "wins-top-10",
        "Most wins over top 10 players",
        ["Matches", "Ranking"],
        { of: "wins-over-top-10" },
    ),
    ...withSurfaces(
        "win-streak",
        "Most matches won in a row",
        ["Matches", "Streak"],
        { of: "streak", what: "wins" },
    ),
    define(
        "win-streak-slam",
        "Most Grand Slam matches won in a row",
        ["Matches", "Streak", "Grand Slam"],
        { of: "streak", what: "wins", scope: SLAM },
    ),
    define("loss-streak", "Most matches lost in a row", ["Matches", "Streak"], {
        of: "streak",
        what: "losses",
    }),
    ...withSurfaces(
        "win-rate",
        "Best share of matches won",
        ["Matches"],
        { of: "rate", rate: "match-wins", atLeast: 50 },
        { unit: "percent", note: "At least 50 matches" },
    ),
    define(
        "deciding-sets",
        "Best share of deciding sets won",
        ["Matches", "Sets"],
        { of: "rate", rate: "deciding-set-wins", atLeast: 50 },
        { unit: "percent", note: "At least 50 deciding sets" },
    ),
    define(
        "longest-match",
        "Longest match",
        ["Matches", "One match"],
        { of: "match-figure", figure: "minutes" },
        { unit: "minutes" },
    ),

    ...withSurfaces(
        "set-streak",
        "Most sets won in a row",
        ["Sets", "Streak"],
        { of: "streak", what: "sets" },
    ),
    define(
        "set-streak-slam",
        "Most Grand Slam sets won in a row",
        ["Sets", "Streak", "Grand Slam"],
        { of: "streak", what: "sets", scope: SLAM },
    ),
    define("sets-6-0", "Most sets won 6-0", ["Sets", "Games"], {
        of: "sets-6-0",
    }),
    define("tie-breaks", "Most tie-breaks won", ["Sets"], {
        of: "tie-breaks-won",
    }),
    define(
        "tie-break-streak",
        "Most tie-breaks won in a row",
        ["Sets", "Streak"],
        { of: "streak", what: "tie-breaks" },
    ),
    define(
        "tie-break-rate",
        "Best share of tie-breaks won",
        ["Sets"],
        { of: "rate", rate: "tie-break-wins", atLeast: 50 },
        { unit: "percent", note: "At least 50 tie-breaks" },
    ),

    ...withSurfaces(
        "game-streak",
        "Most games won in a row",
        ["Games", "Streak", "One match"],
        { of: "streak", what: "games" },
        { note: WITH_POINTS },
    ),
    define("most-games", "Most games in a match", ["Games", "One match"], {
        of: "match-figure",
        figure: "games",
    }),
    define(
        "hold-rate",
        "Best share of service games held",
        ["Games", "Serve"],
        { of: "rate", rate: "service-games-held", atLeast: 100 },
        { unit: "percent", note: "At least 100 matches with statistics" },
    ),

    define(
        "point-streak",
        "Most points won in a row",
        ["Points", "Streak", "One match"],
        { of: "streak", what: "points" },
        { note: WITH_POINTS },
    ),
    define(
        "service-point-streak",
        "Most service points won in a row",
        ["Points", "Serve", "Streak", "One match"],
        { of: "streak", what: "service-points" },
        { note: WITH_POINTS },
    ),
    define(
        "longest-rally",
        "Longest rally won",
        ["Points", "One match"],
        { of: "longest-rally" },
        { note: `Shots, the serve included. ${WITH_POINTS}` },
    ),
    define(
        "break-points-saved",
        "Most break points saved in a match",
        ["Points", "Serve", "One match"],
        { of: "match-figure", figure: "break-points-saved" },
        { note: WITH_STATS },
    ),

    ...withSurfaces(
        "ace-streak",
        "Most aces in a row",
        ["Aces", "Serve", "Streak", "One match"],
        { of: "streak", what: "aces" },
        { note: `On the player's own service points. ${WITH_POINTS}` },
    ),
    ...withSurfaces(
        "aces-match",
        "Most aces in a match",
        ["Aces", "Serve", "One match"],
        { of: "match-figure", figure: "aces" },
        { note: WITH_STATS },
    ),
    define(
        "aces",
        "Most aces",
        ["Aces", "Serve"],
        { of: "aces", per: "career" },
        { note: WITH_STATS },
    ),
    define(
        "aces-season",
        "Most aces in a season",
        ["Aces", "Serve", "Season"],
        { of: "aces", per: "season" },
        { note: WITH_STATS },
    ),
    define(
        "aces-average",
        "Most aces per match",
        ["Aces", "Serve"],
        { of: "rate", rate: "aces-per-match", atLeast: 100 },
        { note: "At least 100 matches with statistics" },
    ),
    define(
        "double-faults",
        "Most double faults in a match",
        ["Serve", "One match"],
        { of: "match-figure", figure: "double-faults" },
        { note: WITH_STATS },
    ),
    define(
        "first-serves",
        "Best share of first serves in",
        ["Serve"],
        { of: "rate", rate: "first-serves-in", atLeast: 100 },
        { unit: "percent", note: "At least 100 matches with statistics" },
    ),
    define(
        "fastest-serve",
        "Fastest serve",
        ["Serve", "Points", "One match"],
        { of: "fastest-serve" },
        {
            unit: "km/h",
            note: "At the Grand Slams, where the speed is known. A speed far from the player's others that day is left out",
        },
    ),

    define("weeks-no-1", "Most weeks at No. 1", ["Ranking"], {
        of: "weeks-in-top",
        top: 1,
    }),
    define(
        "weeks-no-1-streak",
        "Most weeks in a row at No. 1",
        ["Ranking", "Streak"],
        { of: "weeks-in-top", top: 1, isInARow: true },
    ),
    define("weeks-top-10", "Most weeks in the top 10", ["Ranking"], {
        of: "weeks-in-top",
        top: 10,
    }),
    define(
        "weeks-top-10-streak",
        "Most weeks in a row in the top 10",
        ["Ranking", "Streak"],
        { of: "weeks-in-top", top: 10, isInARow: true },
    ),
    define(
        "seasons-no-1",
        "Most seasons ended at No. 1",
        ["Ranking", "Season"],
        { of: "seasons-ended-no-1" },
    ),
    define(
        "no-1-youngest",
        "Youngest No. 1",
        ["Ranking", "Age"],
        { of: "no-1-age", order: "youngest" },
        { unit: "days" },
    ),
    define(
        "no-1-oldest",
        "Oldest No. 1",
        ["Ranking", "Age"],
        { of: "no-1-age", order: "oldest" },
        { unit: "days" },
    ),
    define(
        "ranking-points",
        "Most ranking points",
        ["Ranking"],
        { of: "ranking-points" },
        { note: "Since 2009, when the ATP doubled its points" },
    ),
];
