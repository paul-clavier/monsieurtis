import { checkFilter } from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { describe, expect, it } from "vitest";
import { ExploreSearch, groupFilter, toView } from "./explore-search";

describe("toView", () => {
    it("leaves out what the dataset doesn't have", () => {
        const view = toView(
            ExploreSearch.parse({
                data: "players",
                columns: ["player", "score"],
                groups: ["country", "constructor"],
                sort: { column: "loser", isDescending: true },
                filters: [
                    { column: "titles", operator: "atLeast", value: 10 },
                    { column: "titles", operator: "contains", value: "x" },
                    { column: "score", operator: "isEmpty" },
                ],
            }),
        );
        expect(view.columns).toEqual(["player"]);
        expect(view.groups).toEqual(["country"]);
        expect(view.sort).toBeNull();
        expect(view.filters).toHaveLength(1);
    });
});

describe("groupFilter", () => {
    it("makes filters that the API takes", () => {
        const filters = [
            groupFilter("matches", "surface", "CLAY"),
            groupFilter("matches", "surface", null),
            groupFilter("matches", "winner", "Rafael Nadal"),
            groupFilter("matches", "season", 2010),
            groupFilter("matches", "startsOn", "2010-05-24"),
            groupFilter("stats", "isWinner", false),
        ];
        const ids = [
            ...Array.from({ length: 5 }, () => "matches" as const),
            "stats" as const,
        ];
        expect(filters.map((f, i) => checkFilter(ids[i]!, f))).toEqual(
            filters.map(() => null),
        );
    });
});
