import { describe, expect, it } from "vitest";
import {
    computeRanking,
    countsFrom,
    countsUntil,
    type RankingResult,
} from "./ranking.calculator";

let nextId = 1;
const result = (values: Partial<RankingResult>): RankingResult => ({
    tournamentId: nextId++,
    name: "Lyon",
    label: null,
    surface: "CLAY",
    reached: "R16",
    category: "ATP_250",
    season: 2025,
    startsOn: "2025-05-19",
    drawSize: 32,
    isMainDraw: true,
    points: 0,
    ...values,
});

describe("computeRanking", () => {
    it("counts a week from the Monday after, for 52 weeks", () => {
        const lyon = result({});
        expect(countsFrom(lyon)).toBe("2025-05-26");
        expect(countsUntil(lyon)).toBe("2026-05-25");
    });

    it("counts a Slam after its two weeks", () => {
        const slam = result({ startsOn: "2025-08-25", drawSize: 128 });
        expect(countsFrom(slam)).toBe("2025-09-08");
    });

    it("counts mandatory events even with fewer points than others", () => {
        const others = Array.from({ length: 18 }, () => result({ points: 50 }));
        const slam = result({
            category: "GRAND_SLAM",
            name: "Roland Garros",
            points: 10,
            drawSize: 128,
        });
        const { total, results } = computeRanking(
            [...others, slam],
            "2025-12-29",
        );
        expect(total).toBe(17 * 50 + 10);
        expect(results.filter(({ isCounted }) => isCounted)).toHaveLength(18);
    });

    it("adds the Finals on top, and lets a missed event cost a place", () => {
        const others = Array.from({ length: 18 }, () => result({ points: 50 }));
        const finals = result({
            category: "ATP_FINALS",
            startsOn: "2025-11-09",
            drawSize: 8,
            points: 200,
        });
        const { total } = computeRanking([...others, finals], "2025-12-29", 2);
        expect(total).toBe(16 * 50 + 200);
    });
    it("counts a big event that ends midweek from the Monday before", () => {
        const canada = result({
            category: "MASTERS_1000",
            startsOn: "2025-07-27",
            drawSize: 96,
        });
        expect(countsFrom(canada)).toBe("2025-08-04");
        expect(countsUntil(canada)).toBe("2026-08-03");
        const cincinnati = { ...canada, startsOn: "2026-08-13" };
        expect(countsFrom(cincinnati)).toBe("2026-08-24");
    });

    it("drops the Finals when the next ones start", () => {
        const finals = result({
            category: "ATP_FINALS",
            startsOn: "2024-11-10",
            drawSize: 8,
        });
        expect(countsUntil({ ...finals, nextStartsOn: "2025-11-09" })).toBe(
            "2025-11-10",
        );
        expect(countsUntil(finals)).toBe("2025-11-17");
    });

    describe("a poor Masters 1000", () => {
        const masters = (startsOn: string) =>
            result({
                category: "MASTERS_1000",
                name: "Rome",
                startsOn,
                points: 10,
            });
        const early = Array.from({ length: 18 }, () =>
            result({ startsOn: "2025-02-03", points: 50 }),
        );
        const late = result({ startsOn: "2025-09-15", points: 100 });

        it("is replaced when a later result counts", () => {
            const all = [...early, late, masters("2025-05-07")];
            const { total } = computeRanking(all, "2025-12-29");
            expect(total).toBe(100 + 17 * 50);
        });

        it("stays when nothing better came later", () => {
            const all = [...early, late, masters("2025-10-27")];
            const { total } = computeRanking(all, "2025-12-29");
            expect(total).toBe(100 + 16 * 50 + 10);
        });
    });
});
