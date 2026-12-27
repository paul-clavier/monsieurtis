import type { DrawMatch } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { Round } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { describe, expect, it } from "vitest";
import type { BracketRound } from "./bracket";
import { toBracket, toGroups } from "./bracket";

const match = (
    round: Round,
    no: number,
    winnerId: number,
    loserId: number,
): DrawMatch => ({
    id: ROUND_IDS[round]! + no,
    round,
    no,
    winnerId,
    loserId,
    score: null,
    ending: "COMPLETED",
    minutes: null,
    sets: [],
});
const ROUND_IDS: Partial<Record<Round, number>> = {
    RR: 0,
    QF: 100,
    SF: 200,
    F: 300,
};
/** Players are their own seeds. */
const players = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    seed: i + 1,
}));
const linesOf = ({ slots }: BracketRound) =>
    slots.map((slot) => slot && [slot.top, slot.bottom]);

const QUARTERS = [
    match("QF", 1, 1, 8),
    match("QF", 2, 5, 4),
    match("QF", 3, 3, 6),
    match("QF", 4, 7, 2),
];
const FINAL = [match("SF", 1, 5, 1), match("SF", 2, 3, 7), match("F", 1, 3, 5)];

describe("toBracket", () => {
    it("puts each match before the one it leads to", () => {
        const { rounds, others } = toBracket([...FINAL, ...QUARTERS], players);
        expect(rounds.map(({ round }) => round)).toEqual(["QF", "SF", "F"]);
        expect(rounds.map(linesOf)).toEqual([
            [
                [1, 8],
                [4, 5],
                [3, 6],
                [2, 7],
            ],
            [
                [1, 5],
                [3, 7],
            ],
            [[5, 3]],
        ]);
        expect(others).toEqual([]);
    });

    it("turns a draw that is numbered from its bottom", () => {
        const { rounds } = toBracket(
            [
                ...FINAL.slice(2),
                match("SF", 2, 5, 1),
                match("SF", 1, 3, 7),
                ...QUARTERS.map((quarter) => ({
                    ...quarter,
                    no: 5 - quarter.no!,
                })),
            ],
            players,
        );
        expect(linesOf(rounds[1]!)).toEqual([
            [1, 5],
            [3, 7],
        ]);
        expect(linesOf(rounds[0]!)[0]).toContain(1);
    });

    it("leaves the place of a bye empty, at the ends of the draw", () => {
        const { rounds } = toBracket(
            [...FINAL, ...QUARTERS.slice(1, 3)],
            players,
        );
        expect(linesOf(rounds[0]!)).toEqual([null, [4, 5], [3, 6], null]);
    });

    it("keeps apart a match that leads nowhere", () => {
        const { others } = toBracket(
            [...FINAL, ...QUARTERS.slice(1), match("QF", 1, 8, 9)],
            players,
        );
        expect(others.map(({ winnerId }) => winnerId)).toEqual([8]);
    });

    it("has nothing to draw without a match", () => {
        expect(toBracket([], players)).toEqual({ rounds: [], others: [] });
    });
});

describe("toGroups", () => {
    it("puts together those who met", () => {
        const groups = toGroups([
            match("RR", 1, 1, 2),
            match("RR", 2, 5, 6),
            match("RR", 3, 3, 4),
            match("RR", 4, 2, 3),
            match("RR", 5, 6, 7),
        ]);
        expect(
            groups.map((group) => group.map(({ no }) => no).toSorted()),
        ).toEqual([
            [1, 3, 4],
            [2, 5],
        ]);
    });
});
