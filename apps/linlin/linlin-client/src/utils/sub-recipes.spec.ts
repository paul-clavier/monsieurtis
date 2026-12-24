import type {
    SetupBlockWithSubSetup,
    SetupWithIngredientsAndBlocks,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { describe, expect, it } from "vitest";
import { layOutSubRecipes } from "./sub-recipes";

let next = 0;

const setupBlock = (sub: SetupWithIngredientsAndBlocks) =>
    ({
        id: `block-${next++}`,
        setupId: "parent",
        position: 0,
        kind: "setup",
        subSetupId: sub.id,
        subSetup: sub,
    }) as SetupBlockWithSubSetup;

const recipe = (
    label: string,
    subs: SetupWithIngredientsAndBlocks[] = [],
): SetupWithIngredientsAndBlocks =>
    ({
        id: label,
        label,
        cookingDuration: 10,
        heatingDuration: 0,
        restDuration: 0,
        ingredients: [],
        blocks: subs.map(setupBlock),
    }) as unknown as SetupWithIngredientsAndBlocks;

const labels = (setups: SetupWithIngredientsAndBlocks[] | undefined) =>
    setups?.map((setup) => setup.label);

describe("layOutSubRecipes", () => {
    it("writes a shared sub-recipe once, before its first use", () => {
        const fond = recipe("Fond");
        const a = recipe("A", [fond]);
        const b = recipe("B", [fond]);
        const blocks = [setupBlock(a), setupBlock(b)];

        const { before, all } = layOutSubRecipes(blocks, [a, b, fond]);

        expect(labels(before.get(blocks[0]!.id))).toEqual(["Fond", "A"]);
        expect(labels(before.get(blocks[1]!.id))).toEqual(["B"]);
        expect(labels(all)).toEqual(["Fond", "A", "B"]);
    });

    it("goes any depth, and skips what cannot be read", () => {
        const deep = recipe("Deep");
        const hidden = recipe("Hidden", [recipe("Below hidden")]);
        const mid = recipe("Mid", [deep, hidden]);
        const blocks = [setupBlock(mid)];

        const { all } = layOutSubRecipes(blocks, [mid, deep]);

        expect(labels(all)).toEqual(["Deep", "Mid"]);
    });
});
