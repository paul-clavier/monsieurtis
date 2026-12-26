import type {
    Round,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

/**
 * The points of the ATP ranking, by season. Copied from the "Point
 * distribution" of Wikipedia's season pages (ATP Tour, ATP Challenger Tour) and
 * of "Men's World Tennis Tour". Null is for what they don't say: points are
 * then unknown, never 0.
 */

/** For a player who loses at a round. `W` is for who wins the tournament. */
type Scale = Partial<Record<Round, number>>;

interface PointsTable {
    main: Scale;
    /** Added to what a player who came through qualifying wins. */
    qualified: number;
    /** For who loses in the last round of qualifying, then the one before… */
    qualifyingLoss: number[];
}

const scale = (...points: number[]): Scale => {
    const rounds: Round[] = ["W", "F", "SF", "QF", "R16", "R32", "R64", "R128"];
    return Object.fromEntries(
        points.map((value, i) => [rounds[i], value]),
    ) as Scale;
};

const table = (
    main: Scale,
    qualified = 0,
    ...qualifyingLoss: number[]
): PointsTable => ({ main, qualified, qualifyingLoss });

export interface PointsContext {
    category: TournamentCategory;
    pointsClass: string | null;
    season: number;
    name: string;
    /** First round of the main draw: tells the size of the draw. */
    firstRound: Round;
    startsOn: string;
}

function grandSlam({ season, name }: PointsContext): PointsTable {
    // No points at Wimbledon 2022, where Russians and Belarusians were banned.
    if (season === 2022 && name === "Wimbledon") {
        return table(scale(0, 0, 0, 0, 0, 0, 0, 0));
    }
    if (season >= 2024) {
        return table(scale(2000, 1300, 800, 400, 200, 100, 50, 10), 30, 16, 8);
    }
    if (season >= 2009) {
        return table(scale(2000, 1200, 720, 360, 180, 90, 45, 10), 25, 16, 8);
    }
    return table(scale(1000, 700, 450, 250, 150, 75, 35, 5), 15);
}

function masters({ season, firstRound }: PointsContext): PointsTable {
    const isLarge = firstRound === "R128";
    if (season >= 2024) {
        return isLarge
            ? table(scale(1000, 650, 400, 200, 100, 50, 30, 10), 20, 10)
            : table(scale(1000, 650, 400, 200, 100, 50, 10), 30, 16);
    }
    if (season >= 2009) {
        return isLarge
            ? table(scale(1000, 600, 360, 180, 90, 45, 25, 10), 16, 8)
            : table(scale(1000, 600, 360, 180, 90, 45, 10), 25, 16);
    }
    return isLarge
        ? table(scale(500, 350, 225, 125, 75, 35, 20, 5), 10)
        : table(scale(500, 350, 225, 125, 75, 35, 5), 15);
}

function atp500({ season, firstRound }: PointsContext): PointsTable {
    const isLarge = firstRound === "R64";
    if (season >= 2024) {
        return isLarge
            ? table(scale(500, 330, 200, 100, 50, 25, 0), 16, 8)
            : table(scale(500, 330, 200, 100, 50, 0), 25, 13);
    }
    return isLarge
        ? table(scale(500, 300, 180, 90, 45, 20, 0), 10, 4)
        : table(scale(500, 300, 180, 90, 45, 0), 20, 10);
}

function atp250({ season, firstRound }: PointsContext): PointsTable {
    const isLarge = firstRound === "R64";
    if (season >= 2024) {
        return isLarge
            ? table(scale(250, 165, 100, 50, 25, 13, 0), 8, 4)
            : table(scale(250, 165, 100, 50, 25, 0), 13, 7);
    }
    return isLarge
        ? table(scale(250, 150, 90, 45, 20, 10, 0), 5, 3)
        : table(scale(250, 150, 90, 45, 20, 0), 12, 6);
}

/** Until 2008, the points of a small event followed its prize money. */
const BEFORE_2009: Record<string, (isLarge: boolean) => PointsTable> = {
    "2008-300": (isLarge) =>
        table(scale(300, 210, 135, 75, 25, isLarge ? 15 : 0, 0), 10),
    "2008-250G": (isLarge) =>
        table(scale(250, 175, 110, 60, 25, isLarge ? 15 : 0, 0), 10),
    "2008-250": (isLarge) =>
        table(scale(250, 175, 110, 60, 25, isLarge ? 15 : 0, 0), 10),
    "2008-225": (isLarge) =>
        table(scale(225, 155, 100, 55, 20, isLarge ? 10 : 0, 0), 10),
    "2008-200": (isLarge) =>
        table(scale(200, 140, 90, 50, 15, isLarge ? 10 : 0, 0), 5),
    "2008-175": () => table(scale(175, 120, 75, 40, 15, 0, 0), 5),
    "2008-100": () => table(scale(100, 70, 45, 23, 10, 0), 3),
    "2008-90": () => table(scale(90, 63, 40, 21, 9, 0), 3),
    "2008-80": () => table(scale(80, 56, 36, 19, 8, 0), 3),
    "2008-70": () => table(scale(70, 49, 31, 16, 7, 0), 3),
    "2008-60": () => table(scale(60, 42, 27, 14, 6, 0), 3),
    "2008-55": () => table(scale(55, 38, 24, 13, 5, 0), 2),
};

const CHALLENGER_2024: Record<string, PointsTable> = {
    "175": table(scale(175, 90, 50, 25, 13, 0), 6, 3),
    "125": table(scale(125, 64, 35, 16, 8, 0), 5, 3),
    "100": table(scale(100, 50, 25, 14, 7, 0), 4, 2),
    "75": table(scale(75, 44, 22, 12, 6, 0), 4, 2),
    "50": table(scale(50, 25, 14, 8, 4, 0), 3, 1),
};

const CHALLENGER_2022: Record<string, PointsTable> = {
    "175": table(scale(175, 100, 60, 32, 15, 0), 6, 3),
    "125": table(scale(125, 75, 45, 25, 11, 0), 5, 2),
    "110": table(scale(110, 65, 40, 22, 10, 0), 5, 2),
    "100": table(scale(100, 60, 36, 20, 9, 0), 5, 2),
    "90": table(scale(90, 55, 33, 18, 8, 0), 5, 2),
    "80": table(scale(80, 50, 30, 16, 7, 0), 4, 2),
    "75": table(scale(75, 50, 30, 16, 7, 0), 4, 2),
    "50": table(scale(50, 30, 17, 9, 4, 0), 3, 1),
};

const CHALLENGER_2009: Record<string, Scale> = {
    "125": scale(125, 75, 45, 25, 10),
    "110": scale(110, 65, 40, 20, 9),
    "100": scale(100, 60, 35, 18, 8),
    "90": scale(90, 55, 33, 17, 8),
    "80": scale(80, 48, 29, 15, 7),
    "80H": scale(80, 48, 29, 15, 6),
    "50": scale(50, 30, 15, 7, 4),
};

function challenger(context: PointsContext): PointsTable | null {
    const { season, pointsClass, firstRound } = context;
    if (!pointsClass) return null;
    if (season >= 2024) return CHALLENGER_2024[pointsClass] ?? null;
    if (season >= 2022) return CHALLENGER_2022[pointsClass] ?? null;
    if (season < 2009) return BEFORE_2009[pointsClass]?.(false) ?? null;

    const main = CHALLENGER_2009[pointsClass];
    if (!main) return null;
    const isTopClass = !["80", "80H", "50"].includes(pointsClass);
    // 48 players and next to no qualifying, in 2019 and 2020.
    if (firstRound === "R64") {
        const secondRound = isTopClass ? 5 : season === 2019 ? 3 : 4;
        return table({ ...main, R32: secondRound, R64: 0 }, 0);
    }
    if (season === 2021) {
        const qualified = isTopClass ? 5 : pointsClass === "50" ? 2 : 4;
        return table(
            { ...main, R32: 0 },
            qualified,
            pointsClass === "50" ? 1 : 2,
        );
    }
    return table({ ...main, R32: 0 }, isTopClass ? 5 : 3);
}

function itf({ season, name, startsOn }: PointsContext): PointsTable | null {
    const prize = /^M(15|25)/.exec(name)?.[1];
    // The archive doesn't give the prize money of older events.
    if (!prize) return null;
    const isTop = prize === "25";
    const rest = { R32: 0, R64: 0 };
    if (season >= 2022) {
        return isTop
            ? table({ ...scale(25, 16, 8, 3, 1), ...rest })
            : table({ ...scale(15, 8, 4, 2, 1), ...rest });
    }
    if (startsOn >= "2019-08-05") {
        return isTop
            ? table({ ...scale(20, 12, 6, 3, 1), ...rest })
            : table({ ...scale(10, 6, 4, 2, 1), ...rest });
    }
    // The ITF had a ranking of its own in the first half of 2019.
    return isTop
        ? table({ ...scale(3, 1, 0, 0, 0), ...rest })
        : table({ ...scale(0, 0, 0, 0, 0), ...rest });
}

function olympics({ season }: PointsContext): PointsTable {
    if (season <= 2008) {
        return table({ ...scale(400, 280, 155, 100, 50, 25, 5), BR: 155 });
    }
    if (season === 2012) {
        return table({ ...scale(750, 450, 270, 135, 70, 35, 5), BR: 270 });
    }
    return table({ ...scale(0, 0, 0, 0, 0, 0, 0), BR: 0 });
}

/** The third place is worth more than the fourth. */
const BRONZE: Record<number, number> = {
    2000: 205,
    2004: 205,
    2008: 205,
    2012: 340,
};

export function pointsTableOf(context: PointsContext): PointsTable | null {
    switch (context.category) {
        case "GRAND_SLAM":
            return grandSlam(context);
        case "MASTERS_1000":
            return masters(context);
        case "ATP_500":
        case "ATP_250": {
            if (context.season < 2009) {
                const isLarge = context.firstRound === "R64";
                return (
                    BEFORE_2009[context.pointsClass ?? ""]?.(isLarge) ?? null
                );
            }
            return context.category === "ATP_500"
                ? atp500(context)
                : atp250(context);
        }
        case "CHALLENGER":
            return challenger(context);
        case "ITF":
            return itf(context);
        case "OLYMPICS":
            return olympics(context);
        // Won match by match, or not at all: see `pointsOfWins`.
        default:
            return null;
    }
}

export interface PlayedMatch {
    round: Round;
    hasWon: boolean;
    /** The opponent didn't play: worth points in a draw, not in a group. */
    opponentRank: number | null;
}

const BANDS = [10, 20, 30, 50, 100, 250];
const bandOf = (rank: number | null) => {
    const band = BANDS.findIndex((limit) => rank !== null && rank <= limit);
    return band === -1 ? BANDS.length : band;
};

/** Points of a win, by round and rank of the opponent. */
const TEAM_CUPS: Record<string, { max: number; wins: Scale[] }> = {
    "United Cup": {
        max: 500,
        wins: teamScale(
            [180, 140, 120, 90, 60, 40, 35],
            [130, 105, 90, 60, 40, 35, 25],
            [80, 65, 55, 40, 35, 25, 20],
            [55, 45, 40, 35, 25, 20, 15],
        ),
    },
    "ATP Cup 2022": {
        max: 750,
        wins: teamScale(
            [280, 220, 160, 120, 90, 60, 40],
            [200, 160, 120, 90, 60, 40, 30],
            [],
            [90, 80, 60, 45, 30, 25, 20],
        ),
    },
    "ATP Cup 2020": {
        max: 750,
        wins: teamScale(
            [250, 200, 150, 105, 75, 50, 50],
            [180, 140, 105, 75, 50, 35, 35],
            [120, 100, 75, 50, 35, 25, 25],
            [75, 65, 50, 35, 25, 20, 20],
        ),
    },
};

function teamScale(
    final: number[],
    semi: number[],
    quarter: number[],
    group: number[],
): Scale[] {
    return group.map((points, i) => ({
        F: final[i],
        SF: semi[i],
        QF: quarter[i],
        RR: points,
    }));
}

/** For the events where each win gives points. Null: unknown. */
function pointsOfWins(
    { category, season, name }: PointsContext,
    matches: PlayedMatch[],
): number | null {
    const wins = matches.filter((match) => match.hasWon);
    if (category === "NEXT_GEN_FINALS") return 0;
    if (category === "DAVIS_CUP") {
        return season >= 2009 && season <= 2015 ? null : 0;
    }
    if (category === "ATP_FINALS") {
        const points: Scale =
            season >= 2009
                ? { RR: 200, SF: 400, F: 500 }
                : { RR: 100, SF: 200, F: 250 };
        return wins.reduce((sum, win) => sum + (points[win.round] ?? 0), 0);
    }
    if (name === "Laver Cup") return 0;
    const cup =
        name === "United Cup" && season >= 2024
            ? TEAM_CUPS[name]
            : TEAM_CUPS[`${name} ${season}`];
    if (!cup) return null;
    const total = wins.reduce(
        (sum, win) =>
            sum + (cup.wins[bandOf(win.opponentRank)]?.[win.round] ?? 0),
        0,
    );
    return Math.min(total, cup.max);
}

const isQualifying = (round: Round) => /^Q[1-4]$/.test(round);

export interface PlayerRun {
    matches: PlayedMatch[];
    /** `W` for the winner, else the last round played. */
    reached: Round;
    entryType: string | null;
}

/**
 * The ranking points a player won in a tournament.
 * @param lastQualifyingRound to know how far a qualifying loss is.
 */
export function pointsOf(
    context: PointsContext,
    run: PlayerRun,
    lastQualifyingRound: Round | null,
): number | null {
    const rules = pointsTableOf(context);
    if (!rules) return pointsOfWins(context, run.matches);

    if (isQualifying(run.reached)) {
        if (!lastQualifyingRound) return null;
        const distance =
            Number(lastQualifyingRound[1]) - Number(run.reached[1]);
        return rules.qualifyingLoss[distance] ?? 0;
    }

    const inMainDraw = run.matches.filter(({ round }) => !isQualifying(round));
    const hasWonOnce = inMainDraw.some((match) => match.hasWon);
    let points = rules.main[run.reached];
    if (points === undefined) return null;
    // Out at the first match after a bye: as if the bye had been lost.
    if (!hasWonOnce && run.reached !== context.firstRound) {
        points = rules.main[context.firstRound] ?? 0;
    }
    if (run.reached === "BR" && inMainDraw.at(-1)?.hasWon) {
        points = BRONZE[context.season] ?? points;
    }
    return points + (run.entryType === "Q" ? rules.qualified : 0);
}
