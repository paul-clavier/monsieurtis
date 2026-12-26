import type { PlayerDirectory } from "@/domain/player/player-directory";
import { describe, expect, it } from "vitest";
import {
    mergeTournaments,
    toArchiveId,
    toArchiveRows,
} from "./recent-matches.adapter";
import { type ScoreboardMatch, toQualifyingRows } from "./scoreboard.adapter";

const directory = {
    byAtpId: (id: string) => Number(id.slice(1)),
    byRecentName: (name: string) => Number(name.slice(1)) || null,
} as unknown as PlayerDirectory;

const row = (round: string, winner: number, loser: number, date: string) => ({
    tourney_id: "2026-339",
    tourney_name: "Brisbane",
    tourney_level: "250",
    tourney_date: date,
    draw_size: "32",
    surface: "Hard",
    round,
    winner_id: `P${winner}`,
    loser_id: `P${loser}`,
});

describe("toArchiveRows", () => {
    it("gives a tournament the id, level and start of the archive", () => {
        const rows = toArchiveRows(
            [row("F", 1, 2, "20260111"), row("SF", 1, 3, "20260104")],
            2026,
            directory,
        );
        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({
            tourney_id: "2026-0339",
            tourney_level: "A",
            category: "ATP_250",
            tourney_date: "20260104",
            winner_id: "1",
        });
    });

    it("leaves out other seasons and matches given twice", () => {
        const twice = row("F", 1, 2, "20260111");
        const other = { ...twice, tourney_id: "2025-339" };
        expect(
            toArchiveRows([twice, twice, other], 2026, directory),
        ).toHaveLength(1);
    });

    it("keeps the short ids of the Slams", () => {
        expect(toArchiveId("2026-540", "G")).toBe("2026-540");
        expect(toArchiveId("2026-M-DC-01", "D")).toBe("2026-M-DC-01");
    });
});

describe("mergeTournaments", () => {
    const recent = toArchiveRows(
        [row("F", 1, 2, "20260111"), row("SF", 1, 3, "20260110")],
        2026,
        directory,
    );

    it("adds only what the archive lacks", () => {
        expect(mergeTournaments([], recent)).toHaveLength(2);
        expect(mergeTournaments([recent[1]!], recent)).toHaveLength(2);
        expect(mergeTournaments(recent, recent)).toHaveLength(2);
    });

    it("doesn't take the qualifying of the archive for a main draw", () => {
        const qualifying = { ...recent[0]!, round: "Q1" };
        expect(mergeTournaments([qualifying], recent)).toHaveLength(3);
    });
});

describe("toQualifyingRows", () => {
    const match = (
        round: string,
        winner: number,
        loser: number,
        status = "STATUS_FINAL",
    ): ScoreboardMatch => ({
        id: `${winner}-${loser}`,
        round: { displayName: round },
        status: { type: { name: status } },
        competitors: [
            {
                id: "1",
                winner: false,
                athlete: { displayName: `P${loser}` },
                linescores: [{ value: 4 }, { value: 6, tiebreak: 5 }],
            },
            {
                id: "2",
                winner: true,
                athlete: { displayName: `P${winner}` },
                linescores: [{ value: 6 }, { value: 7, tiebreak: 7 }],
            },
        ],
    });
    const mainDraw = [
        match("Round 1", 1, 2),
        match("Round 1", 3, 4),
        match("Final", 1, 3),
    ];
    const rows = toArchiveRows(
        [
            row("R32", 1, 2, "20260104"),
            row("R32", 3, 4, "20260104"),
            row("F", 1, 3, "20260111"),
        ],
        2026,
        directory,
    );
    const read = (competitions: ScoreboardMatch[], known = rows) =>
        toQualifyingRows(
            [
                {
                    events: [
                        {
                            id: "188-2026",
                            name: "Sponsor Open",
                            groupings: [
                                {
                                    grouping: { slug: "mens-singles" },
                                    competitions,
                                },
                            ],
                        },
                    ],
                },
            ],
            known,
            directory,
        );

    it("finds the tournament by the matches of its main draw", () => {
        const found = read([
            ...mainDraw,
            match("Qualifying 1st Round", 5, 6),
            match("Qualifying Final", 5, 7, "STATUS_RETIRED"),
        ]);
        expect(found.rows).toMatchObject([
            { tourney_id: "2026-0339", round: "Q1", score: "6-4 7-6(5)" },
            { round: "Q2", winner_id: "5", score: "6-4 7-6(5) RET" },
        ]);
    });

    it("leaves out an event it can't recognise", () => {
        expect(read([match("Qualifying Final", 5, 6)]).rows).toEqual([]);
    });

    it("keeps the qualifying of the archive", () => {
        const known = [...rows, { ...rows[0]!, round: "Q1" }];
        const all = [...mainDraw, match("Qualifying Final", 5, 6)];
        expect(read(all, known).rows).toEqual([]);
    });

    it("reports players it doesn't know", () => {
        const found = read([...mainDraw, match("Qualifying Final", 5, 0)]);
        expect(found).toEqual({ rows: [], unknownPlayers: ["P0"] });
    });
});
