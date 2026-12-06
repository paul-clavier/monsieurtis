import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import { describe, expect, it } from "vitest";
import { rankCandidates, slugify, toLinlinUnit } from "./ingredient-matching";

const ingredient = (
    name: string,
    label: string,
    labelFr?: string,
): Ingredient => ({
    id: name,
    name,
    label,
    labelFr: labelFr ?? null,
    defaultUnit: null,
});

describe("toLinlinUnit", () => {
    it.each([
        ["g", 300, "g"],
        ["tablespoons", 2, "tbsp"],
        ["Tbsp.", 2, "tbsp"],
        [null, 3, "piece"],
        [null, null, null],
        ["handful", 1, null],
    ] as const)("%s (%s) → %s", (unit, quantity, expected) => {
        expect(toLinlinUnit(unit, quantity)).toBe(expected);
    });
});

describe("rankCandidates", () => {
    const catalog = [
        ingredient("sunflower-oil", "Sunflower oil", "Huile de tournesol"),
        ingredient("oil", "Oil", "Huile"),
        ingredient("ras-el-hanout", "Ras el hanout"),
        ingredient("olive-oil", "Olive oil"),
    ];

    it("matches the same name, in any language", () => {
        expect(rankCandidates("Huile", catalog, 5).match?.name).toBe("oil");
        expect(rankCandidates("Olive Oil", catalog, 5).match?.name).toBe(
            "olive-oil",
        );
    });

    it("only suggests when the name differs", () => {
        const result = rankCandidates("ras el hanout spice powder", catalog, 5);
        expect(result.match).toBeNull();
        expect(result.candidates[0]?.name).toBe("ras-el-hanout");
    });

    it("prefers the closest candidates", () => {
        const result = rankCandidates("neutral oil", catalog, 2);
        expect(result.candidates.map((c) => c.name)).toEqual([
            "oil",
            "olive-oil",
        ]);
    });
});

describe("slugify", () => {
    it("drops accents and punctuation", () => {
        expect(slugify("Crème fraîche (30%)")).toBe("creme-fraiche-30");
    });
});
