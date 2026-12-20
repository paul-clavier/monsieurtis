import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import { describe, expect, it } from "vitest";
import { buildTambouillePlan, type PlanSetup } from "./tambouille.plan";

const ingredient = (name: string): Ingredient => ({
    id: `ingredient-${name}`,
    name,
    label: name,
    labelFr: null,
    defaultUnit: null,
});

const flour = ingredient("flour");
const milk = ingredient("milk");
const salt = ingredient("salt");
const oil = ingredient("oil");

let next = 0;
const setup = (
    label: string,
    ingredients: [Ingredient, number, string][] = [],
    subSetups: PlanSetup[] = [],
): PlanSetup => {
    const id = `setup-${label}-${next++}`;
    return {
        id,
        name: label,
        label,
        cookingDuration: 10,
        heatingDuration: 0,
        restDuration: 0,
        sourceUrl: null,
        capacity: null,
        ownerId: "me",
        isPublic: false,
        isRoot: false,
        blocks: [],
        ingredients: ingredients.map(([item, quantity, unit], position) => ({
            setupId: id,
            ingredientId: item.id,
            ingredient: item,
            quantity,
            unit,
            position,
        })),
        subSetups: subSetups.map((child) => {
            const copy: Partial<PlanSetup> = { ...child };
            delete copy.ingredients;
            delete copy.subSetups;
            return copy as PlanSetup;
        }),
    };
};

const labels = (setups: { label: string }[]) => setups.map((s) => s.label);

describe("buildTambouillePlan", () => {
    it("cooks sub-setups before the setups that use them", () => {
        const dough = setup("dough");
        const sauce = setup("sauce");
        const pizza = setup("pizza", [], [dough, sauce]);
        const salad = setup("salad");

        const plan = buildTambouillePlan(
            [pizza.id, salad.id],
            [pizza, salad, dough, sauce],
        );

        expect(plan.cooking.map((step) => step.setup.label)).toEqual([
            "dough",
            "sauce",
            "pizza",
            "salad",
        ]);
        expect(plan.cooking.map((step) => step.picked)).toEqual([
            false,
            false,
            true,
            true,
        ]);
        expect(labels(plan.cooking[0]!.usedIn)).toEqual(["pizza"]);
        expect(labels(plan.cooking[2]!.subSetups)).toEqual(["dough", "sauce"]);
    });

    it("makes a shared sub-setup once per use and scales its ingredients", () => {
        const bechamel = setup("bechamel", [
            [milk, 500, "ml"],
            [flour, 40, "g"],
        ]);
        const lasagna = setup("lasagna", [[flour, 200, "g"]], [bechamel]);
        const gratin = setup("gratin", [], [bechamel]);

        const plan = buildTambouillePlan(
            [lasagna.id, gratin.id],
            [lasagna, gratin, bechamel],
        );

        const step = plan.cooking.find((s) => s.setup.id === bechamel.id)!;
        expect(step.batches).toBe(2);
        expect(step.ingredients.map((item) => item.quantity)).toEqual([
            1000, 80,
        ]);
        expect(labels(step.usedIn).sort()).toEqual(["gratin", "lasagna"]);
        expect(
            plan.cooking.filter((s) => s.setup.id === bechamel.id),
        ).toHaveLength(1);

        // In cooking order: the béchamel comes first.
        expect(plan.shopping).toEqual([
            { ingredient: milk, amounts: [{ quantity: 1000, unit: "ml" }] },
            { ingredient: flour, amounts: [{ quantity: 280, unit: "g" }] },
        ]);
    });

    it("merges convertible units only when they are mixed", () => {
        const a = setup("a", [
            [milk, 50, "cl"],
            [flour, 800, "g"],
        ]);
        const b = setup("b", [
            [milk, 250, "ml"],
            [flour, 0.5, "kg"],
            [salt, 2, "piece"],
        ]);

        const plan = buildTambouillePlan([a.id, b.id], [a, b]);

        expect(plan.shopping).toEqual([
            { ingredient: milk, amounts: [{ quantity: 750, unit: "ml" }] },
            { ingredient: flour, amounts: [{ quantity: 1.3, unit: "kg" }] },
            { ingredient: salt, amounts: [{ quantity: 2, unit: "piece" }] },
        ]);
    });

    it("sends spoon and pinch measures to the pantry list", () => {
        const a = setup("a", [
            [salt, 1, "pinch"],
            [oil, 2, "tbsp"],
            [flour, 100, "g"],
        ]);
        const b = setup("b", [
            [salt, 1, "tsp"],
            [oil, 200, "ml"],
        ]);

        const plan = buildTambouillePlan([a.id, b.id], [a, b]);

        expect(plan.pantry).toEqual([
            {
                ingredient: salt,
                amounts: [
                    { quantity: 1, unit: "pinch" },
                    { quantity: 1, unit: "tsp" },
                ],
            },
        ]);
        // Oil also bought by the bottle: it goes on the shopping list.
        expect(plan.shopping.map((item) => item.ingredient)).toEqual([
            oil,
            flour,
        ]);
    });

    it("skips setups it was not given (unreadable)", () => {
        const hidden = setup("hidden", [[flour, 100, "g"]]);
        const dish = setup("dish", [], [hidden]);

        const plan = buildTambouillePlan([dish.id, "setup-gone"], [dish]);

        expect(labels(plan.cooking.map((step) => step.setup))).toEqual([
            "dish",
        ]);
        expect(plan.cooking[0]!.subSetups).toEqual([]);
        expect(plan.shopping).toEqual([]);
    });
});
