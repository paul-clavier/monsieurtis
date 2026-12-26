import type { Round } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { describe, expect, it } from "vitest";
import { type PlayedMatch, type PointsContext, pointsOf } from "./points.rules";

const context = (values: Partial<PointsContext>): PointsContext => ({
    category: "GRAND_SLAM",
    pointsClass: null,
    season: 2025,
    name: "US Open",
    firstRound: "R128",
    startsOn: "2025-08-25",
    ...values,
});

const wins = (...rounds: Round[]): PlayedMatch[] =>
    rounds.map((round) => ({ round, hasWon: true, opponentRank: 5 }));
const loss = (round: Round): PlayedMatch => ({
    round,
    hasWon: false,
    opponentRank: 5,
});

describe("pointsOf", () => {
    it("adds the points of qualifying", () => {
        const matches = [...wins("Q1", "Q2", "Q3", "R128"), loss("R64")];
        const run = { matches, reached: "R64" as const, entryType: "Q" };
        expect(pointsOf(context({}), run, "Q3")).toBe(80);
    });

    it("counts back from the last round of qualifying", () => {
        const lost = (round: Round) =>
            pointsOf(
                context({}),
                { matches: [loss(round)], reached: round, entryType: null },
                "Q3",
            );
        expect([lost("Q3"), lost("Q2"), lost("Q1")]).toEqual([16, 8, 0]);
    });

    it("gives first-round points to who loses after a bye", () => {
        const run = {
            matches: [loss("R16")],
            reached: "R16" as const,
            entryType: null,
        };
        const small = context({
            category: "ATP_250",
            firstRound: "R32",
            name: "Lyon",
        });
        expect(pointsOf(small, run, null)).toBe(0);
        const masters = context({
            category: "MASTERS_1000",
            firstRound: "R64",
            name: "Paris",
        });
        expect(
            pointsOf(
                masters,
                { ...run, reached: "R32", matches: [loss("R32")] },
                null,
            ),
        ).toBe(10);
    });

    it("adds up the wins of the Finals", () => {
        const finals = context({ category: "ATP_FINALS", firstRound: "RR" });
        const run = {
            matches: wins("RR", "RR", "RR", "SF", "F"),
            reached: "W" as const,
            entryType: null,
        };
        expect(pointsOf(finals, run, null)).toBe(1500);
    });

    it("says it doesn't know, rather than 0", () => {
        const run = {
            matches: wins("R32"),
            reached: "R16" as const,
            entryType: null,
        };
        const unclassed = context({
            category: "CHALLENGER",
            firstRound: "R32",
        });
        expect(pointsOf(unclassed, run, null)).toBeNull();
    });

    it("gives nothing at Wimbledon 2022", () => {
        const run = {
            matches: wins("R128", "F"),
            reached: "W" as const,
            entryType: null,
        };
        const wimbledon = context({ season: 2022, name: "Wimbledon" });
        expect(pointsOf(wimbledon, run, null)).toBe(0);
    });
});
