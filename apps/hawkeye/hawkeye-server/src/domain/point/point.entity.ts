import type { ParsedScore } from "@/domain/match/score.parser";
import type {
    Game,
    MatchSet,
    Point,
    PointSource,
} from "@monsieurtis/hawkeye-interfaces/domain/match.entity";

/** A point as a source gives it, before its match is known. */
export interface SourcePoint extends Omit<
    Point,
    "servedByWinner" | "wonByWinner" | "gameNo" | "no"
> {
    /** Number of the game within its set, or within the match. */
    sourceGameNo: number;
    isServedByFirst: boolean;
    isWonByFirst: boolean;
}

/** The points of a match, with its players as the source names them. */
export interface SourceMatchPoints {
    source: PointSource;
    sourceId: string;
    firstPlayer: string;
    secondPlayer: string;
    /** Which matches it may be. */
    candidates:
        | { kind: "tournament"; season: number; name: string }
        | { kind: "date"; date: string; round: string };
    points: SourcePoint[];
}

export interface MatchPoints {
    matchId: number;
    source: PointSource;
    hasAllPoints: boolean;
    games: Game[];
    points: Point[];
}

/** Turns a source's points around the winner of the match, and rebuilds games. */
export function toMatchPoints(
    matchId: number,
    { sets, ending }: ParsedScore,
    isFirstTheWinner: boolean,
    { source, points: sourcePoints }: SourceMatchPoints,
): MatchPoints {
    const games: Game[] = [];
    const points: Point[] = [];
    let previousGame: number | null = null;
    // Some files go back to an earlier set for a few points.
    const inOrder = sourcePoints.toSorted((a, b) => a.setNo - b.setNo);
    for (const sourcePoint of inOrder) {
        const { sourceGameNo, isServedByFirst, isWonByFirst, ...rest } =
            sourcePoint;
        const servedByWinner = isServedByFirst === isFirstTheWinner;
        const wonByWinner = isWonByFirst === isFirstTheWinner;
        let game = games.at(-1);
        if (
            !game ||
            game.setNo !== rest.setNo ||
            previousGame !== sourceGameNo
        ) {
            const no = game?.setNo === rest.setNo ? game.no + 1 : 1;
            game = {
                setNo: rest.setNo,
                no,
                isTieBreak: false,
                servedByWinner,
                wonByWinner,
            };
            games.push(game);
            previousGame = sourceGameNo;
        }
        // Who wins the last point of a game wins the game.
        game.wonByWinner = wonByWinner;
        // Serve changes hands within a game: a tie-break.
        if (servedByWinner !== game.servedByWinner) game.isTieBreak = true;
        points.push({
            ...rest,
            no: points.length + 1,
            gameNo: game.no,
            servedByWinner,
            wonByWinner,
        });
    }
    // The game a player gave up in has points, but nobody won it.
    if (ending !== "COMPLETED" && addsUp(sets, games.slice(0, -1))) games.pop();
    return {
        matchId,
        source,
        hasAllPoints: addsUp(sets, games),
        games,
        points,
    };
}

/** Whether the games found in the points are those of the score. */
function addsUp(sets: MatchSet[], games: Game[]): boolean {
    const lastSet = games.at(-1)?.setNo ?? 0;
    if (sets.length === 0 || lastSet !== sets.length) return false;
    return sets.every((set) => {
        const played = games.filter((game) => game.setNo === set.no);
        const won = played.filter((game) => game.wonByWinner).length;
        // A match tie-break: its score is in points.
        if (Math.max(set.winnerGames, set.loserGames) >= 10) {
            if (played.length === 1) return true;
        }
        return (
            won === set.winnerGames && played.length - won === set.loserGames
        );
    });
}
