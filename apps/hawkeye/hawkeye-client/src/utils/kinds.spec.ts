import { TOURNAMENT_CATEGORIES } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { describe, expect, it } from "vitest";
import { categoriesOf, partsOf, TYPE_IDS } from "./kinds";

describe("kinds of tournaments", () => {
    it("puts each category in one type", () => {
        expect(categoriesOf(TYPE_IDS).sort()).toEqual(
            [...TOURNAMENT_CATEGORIES].sort(),
        );
    });

    it("adds up the points by type or by surface", () => {
        const splits = [
            { category: "ATP_250", surface: "CLAY", points: 250 },
            { category: "GRAND_SLAM", surface: "CLAY", points: 50 },
            { category: "GRAND_SLAM", surface: "HARD", points: 100 },
        ] as const;
        const read = (by: "type" | "surface") =>
            partsOf([...splits], by).map(({ id, points }) => [id, points]);
        expect(read("type")).toEqual([
            ["slam", 150],
            ["250", 250],
        ]);
        expect(read("surface")).toEqual([
            ["CLAY", 300],
            ["HARD", 100],
        ]);
    });
});
