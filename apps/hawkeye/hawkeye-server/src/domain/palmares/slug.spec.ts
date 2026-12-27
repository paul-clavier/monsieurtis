import { describe, expect, it } from "vitest";
import { type NamedTournament, slugsOf, toSlug } from "./slug";

const tournament = (
    id: number,
    name: string,
    category: NamedTournament["category"],
    season = 2024,
): NamedTournament => ({ id, season, name, label: null, category });

describe("slugs of tournaments", () => {
    it("writes a name as an address does", () => {
        expect(toSlug({ name: "Queen's", label: null })).toBe("queens");
        expect(toSlug({ name: "'s-Hertogenbosch", label: null })).toBe(
            "s-hertogenbosch",
        );
        expect(toSlug({ name: "Båstad", label: null })).toBe("bastad");
        expect(toSlug({ name: "Adelaide", label: "2" })).toBe("adelaide-2");
    });

    it("numbers those of one name, after the tour", () => {
        const slugs = slugsOf([
            tournament(1, "Lyon", "ITF"),
            tournament(2, "Lyon", "ITF"),
            tournament(3, "Lyon", "ATP_250"),
            tournament(4, "Lyon", "ATP_250", 2023),
        ]);
        expect(Object.fromEntries(slugs)).toEqual({
            1: "lyon-2",
            2: "lyon-3",
            3: "lyon",
            4: "lyon",
        });
    });
});
