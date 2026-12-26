import type {
    MatchEnding,
    MatchSet,
} from "@monsieurtis/hawkeye-interfaces/domain/match.entity";

export interface ParsedScore {
    sets: MatchSet[];
    ending: MatchEnding;
}

const ENDINGS: [RegExp, MatchEnding][] = [
    [/w\/?o\b|walkover/i, "WALKOVER"],
    [/ret/i, "RETIRED"],
    [/def/i, "DEFAULTED"],
    [/abandoned|unfinished/i, "ABANDONED"],
];

/**
 * Reads "6-4 3-6 7-6(5) RET", from the side of who won the match.
 * A match tie-break, "[10-7]", is a set of its own.
 */
export function parseScore(score: string): ParsedScore {
    const sets: MatchSet[] = [];
    for (const token of score.split(/\s+/)) {
        const match = /^\[?(\d{1,2})-(\d{1,2})\]?(?:\((\d+)\))?$/.exec(token);
        if (!match) continue;
        sets.push({
            no: sets.length + 1,
            winnerGames: Number(match[1]),
            loserGames: Number(match[2]),
            tieBreakLoserPoints: match[3] ? Number(match[3]) : null,
        });
    }
    const ending = ENDINGS.find(([pattern]) => pattern.test(score))?.[1];
    if (ending) return { sets, ending };
    return { sets, ending: sets.length > 0 ? "COMPLETED" : "UNKNOWN" };
}
