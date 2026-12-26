import { describe, expect, it } from "vitest";
import { rankPlayers } from "../use-cases/query/fetch-ranking.use-case";
import { toLiveRanking } from "./live-ranking";
import type { RankingResult } from "./ranking.calculator";
import type { PlayerResults } from "./ranking.repository";

const result = (given: Partial<RankingResult>): RankingResult => ({
    tournamentId: 1,
    name: "Lyon",
    label: null,
    category: "ATP_250",
    surface: "CLAY",
    season: 2026,
    startsOn: "2026-05-18",
    drawSize: 28,
    isMainDraw: true,
    reached: "W",
    points: 250,
    ...given,
});

const player = (
    id: number,
    officialPoints: number,
    results: RankingResult[],
): PlayerResults => ({
    player: { id, firstName: "P", lastName: String(id), country: null },
    officialRank: id,
    officialPoints,
    career: { age: 25, years: 5, matches: 200 },
    results,
    mandatoryEvents: [],
});

describe("toLiveRanking", () => {
    // Official on Monday 8 June. Halle is being played on the 17th.
    const lyon = result({});
    const halle = result({
        tournamentId: 2,
        category: "ATP_500",
        surface: "GRASS",
        startsOn: "2026-06-15",
        points: 500,
    });
    const lastYear = result({
        tournamentId: 3,
        season: 2025,
        startsOn: "2025-06-16",
        points: 100,
    });
    const ranking = toLiveRanking("2026-06-15", "2026-06-17", [
        // The official total isn't ours: only the difference moves it.
        player(1, 1000, [lyon, lastYear]),
        player(2, 990, [lyon, halle]),
    ]);

    it("adds what is being played, and takes off what expires", () => {
        expect(ranking.date).toBe("2026-06-22");
        expect(ranking.players.map((p) => [p.player.id, p.points])).toEqual([
            [2, 1490],
            [1, 900],
        ]);
    });

    it("ranks by the points that a filter lets through", () => {
        const filter = { categories: [], surfaces: ["CLAY" as const] };
        expect(rankPlayers(ranking.players, filter)).toMatchObject([
            { rank: 1, points: 250, tournaments: 1 },
            { rank: 1, points: 250, tournaments: 1 },
        ]);
        const grass = { categories: [], surfaces: ["GRASS" as const] };
        expect(rankPlayers(ranking.players, grass)).toMatchObject([
            { points: 500, player: { id: 2 }, officialRank: 2 },
        ]);
    });
});
