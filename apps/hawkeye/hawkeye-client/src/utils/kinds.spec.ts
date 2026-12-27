import { TOURNAMENT_CATEGORIES } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { describe, expect, it } from "vitest";
import type { SplitBy } from "./kinds";
import { categoriesOf, legendOf, partsOf, TYPE_IDS } from "./kinds";

describe("kinds of tournaments", () => {
    it("puts each category in one type", () => {
        expect(categoriesOf(TYPE_IDS).sort()).toEqual(
            [...TOURNAMENT_CATEGORIES].sort(),
        );
    });

    it("adds up the points by type, surface or tournament", () => {
        const splits = [
            {
                tournament: "Lyon",
                category: "ATP_250",
                surface: "CLAY",
                points: 250,
            },
            {
                tournament: "Roland Garros",
                category: "GRAND_SLAM",
                surface: "CLAY",
                points: 50,
            },
            {
                tournament: "Madrid",
                category: "CHALLENGER",
                surface: "CLAY",
                points: 5,
            },
            {
                tournament: "Australian Open",
                category: "GRAND_SLAM",
                surface: "HARD",
                points: 100,
            },
            {
                tournament: "Lyon",
                category: "ATP_250",
                surface: "CARPET",
                points: 10,
            },
        ] as const;
        const read = (by: SplitBy) =>
            partsOf([...splits], by).map(({ id, points }) => [id, points]);
        expect(read("type")).toEqual([
            ["slam", 150],
            ["250", 260],
            ["challenger", 5],
        ]);
        expect(read("surface")).toEqual([
            ["CLAY", 305],
            ["HARD", 100],
            ["OTHER", 10],
        ]);
        expect(read("tournament")).toEqual([
            ["Australian Open", 100],
            ["Roland Garros", 50],
            // A Challenger in Madrid is not the Masters 1000.
            ["Others", 265],
        ]);
        expect(
            legendOf([partsOf([...splits], "tournament")], "tournament").map(
                ({ id }) => id,
            ),
        ).toEqual(["Australian Open", "Roland Garros", "Others"]);
    });
});
