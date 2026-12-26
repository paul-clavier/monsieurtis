import { describe, expect, it } from "vitest";
import { parseScore } from "./score.parser";

describe("parseScore", () => {
    it("reads sets and tie-breaks from the winner's side", () => {
        expect(parseScore("6-4 3-6 7-6(5)")).toEqual({
            ending: "COMPLETED",
            sets: [
                {
                    no: 1,
                    winnerGames: 6,
                    loserGames: 4,
                    tieBreakLoserPoints: null,
                },
                {
                    no: 2,
                    winnerGames: 3,
                    loserGames: 6,
                    tieBreakLoserPoints: null,
                },
                {
                    no: 3,
                    winnerGames: 7,
                    loserGames: 6,
                    tieBreakLoserPoints: 5,
                },
            ],
        });
    });

    it.each([
        ["6-2 3-1 RET", "RETIRED", 2],
        ["W/O", "WALKOVER", 0],
        ["Walkover", "WALKOVER", 0],
        ["6-4 4-2 Def.", "DEFAULTED", 2],
        ["6-4 1-1 Played and abandoned", "ABANDONED", 2],
        ["6-4 3-6 [10-8]", "COMPLETED", 3],
        ["May-00", "UNKNOWN", 0],
        ["", "UNKNOWN", 0],
    ])("reads %j as %s", (score, ending, sets) => {
        const parsed = parseScore(score);
        expect(parsed.ending).toBe(ending);
        expect(parsed.sets).toHaveLength(sets);
    });
});
