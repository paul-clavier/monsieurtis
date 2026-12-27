import { nextMonday } from "@/utils/date";
import {
    computeRanking,
    countMissed,
    countsFrom,
    type CountedResult,
} from "./ranking.calculator";
import type { PlayerResults } from "./ranking.repository";

export interface LivePlayer extends Pick<
    PlayerResults,
    "player" | "officialRank" | "officialPoints"
> {
    points: number;
    results: CountedResult[];
}

export interface LiveRanking {
    officialDate: string;
    /** The Monday when what is being played counts. */
    date: string;
    /** Best first. */
    players: LivePlayer[];
}

/**
 * The official ranking, plus what each player won and lost since. Only the
 * difference is ours: a result our rules count otherwise doesn't matter.
 */
export function toLiveRanking(
    officialDate: string,
    today: string,
    players: PlayerResults[],
): LiveRanking {
    let date = nextMonday(today);
    if (date < officialDate) date = officialDate;
    for (const { results } of players) {
        for (const result of results) {
            const from = countsFrom(result);
            if (from > date) date = from;
        }
    }
    const live = players.map((entry): LivePlayer => {
        const { player, officialRank, officialPoints } = entry;
        const { results, mandatoryEvents, career } = entry;
        const at = (day: string) =>
            computeRanking(
                results,
                day,
                countMissed(results, mandatoryEvents, career, day),
            );
        const next = at(date);
        const points = officialPoints + next.total - at(officialDate).total;
        return {
            player,
            officialRank,
            officialPoints,
            points,
            results: next.results,
        };
    });
    live.sort((a, b) => b.points - a.points || a.officialRank - b.officialRank);
    return { officialDate, date, players: live };
}
