import { describe, expect, it } from "vitest";
import {
    type SourceMatchPoints,
    type SourcePoint,
    toMatchPoints,
} from "./point.entity";

const point = (
    setNo: number,
    sourceGameNo: number,
    isServedByFirst: boolean,
    isWonByFirst: boolean,
): SourcePoint => ({
    setNo,
    sourceGameNo,
    isServedByFirst,
    isWonByFirst,
    outcome: "UNKNOWN",
    serveNo: null,
    serveKmh: null,
    rallyLength: null,
});

const source = (points: SourcePoint[]): SourceMatchPoints => ({
    source: "MATCH_CHARTING",
    sourceId: "m",
    firstPlayer: "A",
    secondPlayer: "B",
    candidates: { kind: "date", date: "2020-01-01", round: "F" },
    points,
});

const set = (no: number, winnerGames: number, loserGames: number) => ({
    no,
    winnerGames,
    loserGames,
    tieBreakLoserPoints: null,
});

describe("toMatchPoints", () => {
    it("turns points around the winner of the match", () => {
        // The first player lost: each side is the other way around.
        const { points, games } = toMatchPoints(
            1,
            { ending: "COMPLETED", sets: [set(1, 1, 0)] },
            false,
            source([point(1, 1, true, true), point(1, 1, true, false)]),
        );
        expect(points.map((p) => [p.servedByWinner, p.wonByWinner])).toEqual([
            [false, false],
            [false, true],
        ]);
        expect(games).toEqual([
            {
                setNo: 1,
                no: 1,
                isTieBreak: false,
                servedByWinner: false,
                wonByWinner: true,
            },
        ]);
    });

    it("sees a tie-break when the serve changes within a game", () => {
        const { games } = toMatchPoints(
            1,
            { ending: "COMPLETED", sets: [set(1, 1, 0)] },
            true,
            source([point(1, 13, true, true), point(1, 13, false, true)]),
        );
        expect(games[0]!.isTieBreak).toBe(true);
    });

    it("tells whether points add up to the score", () => {
        const points = [point(1, 1, true, true), point(1, 2, false, true)];
        const check = (winner: number, loser: number) =>
            toMatchPoints(
                1,
                { ending: "COMPLETED", sets: [set(1, winner, loser)] },
                true,
                source(points),
            ).hasAllPoints;
        expect(check(2, 0)).toBe(true);
        expect(check(2, 1)).toBe(false);
    });

    it("puts back a point of an earlier set", () => {
        const { games } = toMatchPoints(
            1,
            { ending: "COMPLETED", sets: [set(1, 1, 0), set(2, 1, 0)] },
            true,
            source([
                point(1, 1, true, true),
                point(2, 1, true, true),
                point(1, 1, true, true),
            ]),
        );
        expect(games.map(({ setNo, no }) => [setNo, no])).toEqual([
            [1, 1],
            [2, 1],
        ]);
    });

    it("leaves out the game a player retired in", () => {
        const { games, points, hasAllPoints } = toMatchPoints(
            1,
            { ending: "RETIRED", sets: [set(1, 1, 0)] },
            true,
            source([point(1, 1, true, true), point(1, 2, false, true)]),
        );
        expect(games).toHaveLength(1);
        expect(points).toHaveLength(2);
        expect(hasAllPoints).toBe(true);
    });

    it("counts a match tie-break as one game", () => {
        const { hasAllPoints } = toMatchPoints(
            1,
            {
                ending: "COMPLETED",
                sets: [set(1, 1, 0), set(2, 0, 1), set(3, 10, 8)],
            },
            true,
            source([
                point(1, 1, true, true),
                point(2, 1, false, false),
                point(3, 1, true, true),
                point(3, 1, false, true),
            ]),
        );
        expect(hasAllPoints).toBe(true);
    });
});
