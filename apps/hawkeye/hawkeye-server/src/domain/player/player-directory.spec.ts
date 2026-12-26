import { describe, expect, it } from "vitest";
import { PlayerDirectory } from "./player-directory";
import type { RankedPlayer } from "./player.repository";

const player = (
    id: number,
    firstName: string,
    lastName: string,
    bornOn: string | null,
    weeksRanked = 10,
): RankedPlayer => ({
    id,
    firstName,
    lastName,
    bornOn,
    weeksRanked,
    hand: null,
    country: "CZE",
    heightCm: null,
});

const match = (id: string, name: string, country = "CZE") => ({
    winner_id: id,
    winner_name: name,
    winner_ioc: country,
    winner_hand: "R",
    winner_ht: "",
    loser_id: "X001",
    loser_name: "Some Opponent",
    loser_ioc: "FRA",
    loser_hand: "",
    loser_ht: "180",
});

const profile = (id: string, birthdate: string) => ({ id, birthdate });

describe("PlayerDirectory", () => {
    it("finds a player by name, whatever the spelling", () => {
        const directory = new PlayerDirectory(
            [
                player(1, "Christopher", "Oconnell", null),
                player(2, "Zhizhen", "Zhang", null),
                player(3, "Joel", "Schwaerzler", null),
            ],
            [],
            [
                match("O483", "Christopher O'Connell"),
                match("Z371", "Zhizhen Zhang"),
                match("S0WT", "Joel Schwärzler"),
            ],
        );
        expect(directory.byAtpId("O483")).toBe(1);
        expect(directory.byRecentName("Zhang Zhizhen")).toBe(2);
        expect(directory.byRecentName("Joel Josef Schwaerzler")).toBe(3);
        expect(directory.byRecentName("Nobody Known")).toBeNull();
    });

    it("tells namesakes apart by birth date", () => {
        const directory = new PlayerDirectory(
            [
                player(1, "Daniel", "Martin", "1999-05-09"),
                player(2, "Daniel", "Martin", "1980-01-01", 500),
            ],
            [profile("M0C2", "19990509")],
            [match("M0C2", "Daniel Martin")],
        );
        expect(directory.byAtpId("M0C2")).toBe(1);
    });

    it("prefers the ranked one of two copies", () => {
        const directory = new PlayerDirectory(
            [
                player(1, "Jakub", "Mensik", "2005-09-01", 0),
                player(2, "Jakub", "Mensik", "2005-09-01", 184),
            ],
            [profile("M0NI", "20050901")],
            [match("M0NI", "Jakub Mensik")],
        );
        expect(directory.byAtpId("M0NI")).toBe(2);
    });

    it("finds by birth date a player with another first name", () => {
        const directory = new PlayerDirectory(
            [player(1, "Gabi Adrian", "Boitan", "1999-07-11")],
            [profile("B0C0", "19990711")],
            [match("B0C0", "Adrian Boitan")],
        );
        expect(directory.byAtpId("B0C0")).toBe(1);
        expect(directory.newPlayers.map(({ lastName }) => lastName)).toEqual([
            "Opponent",
        ]);
    });

    it("adds unknown players with ids that fit and never change", () => {
        const create = () =>
            new PlayerDirectory(
                [],
                [],
                [match("800671248", "Abubakar Yusuf", "NGR")],
            );
        const [first, second] = create().newPlayers;
        expect(first).toMatchObject({ id: 810671248, lastName: "Yusuf" });
        expect(second!.id).toBeGreaterThan(10_000_000);
        expect(create().newPlayers[0]!.id).toBe(first!.id);
    });
});
