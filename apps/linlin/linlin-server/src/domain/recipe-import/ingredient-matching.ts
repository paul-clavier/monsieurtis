import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import {
    INGREDIENT_UNITS,
    type IngredientUnitDTO,
} from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";

/** "Ras el hanout spice powder" → "ras-el-hanout-spice-powder". */
export const slugify = (value: string): string =>
    value
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const UNIT_SYNONYMS: Record<string, IngredientUnitDTO> = {
    gr: "g",
    gram: "g",
    grams: "g",
    gramme: "g",
    grammes: "g",
    kilo: "kg",
    kilogram: "kg",
    kilograms: "kg",
    liter: "l",
    liters: "l",
    litre: "l",
    litres: "l",
    tsps: "tsp",
    teaspoon: "tsp",
    teaspoons: "tsp",
    tl: "tsp",
    tbsps: "tbsp",
    tablespoon: "tbsp",
    tablespoons: "tbsp",
    el: "tbsp",
    cups: "cup",
    pinches: "pinch",
    pieces: "piece",
    pc: "piece",
    pcs: "piece",
    cloves: "clove",
    slices: "slice",
    bunches: "bunch",
    sprigs: "sprig",
    cans: "can",
};

const isUnit = (value: string): value is IngredientUnitDTO =>
    (INGREDIENT_UNITS as readonly string[]).includes(value);

/**
 * A page's unit in Linlin's units. A counted ingredient with no unit
 * ("2 eggs") is in pieces; a unit Linlin does not have is `null`, for the
 * user to pick.
 */
export const toLinlinUnit = (
    unit: string | null,
    quantity: number | null,
): IngredientUnitDTO | null => {
    if (!unit) return quantity === null ? null : "piece";
    const key = unit.trim().toLowerCase().replace(/\.$/, "");
    if (isUnit(key)) return key;
    return UNIT_SYNONYMS[key] ?? null;
};

const STOP_WORDS = new Set([
    "and",
    "or",
    "the",
    "of",
    "for",
    "with",
    "fresh",
    "dried",
    "ground",
    "powder",
    "chopped",
    "large",
    "small",
    "medium",
]);

/** The words worth searching the catalog for. */
export const searchWords = (name: string): string[] => [
    ...new Set(
        slugify(name)
            .split("-")
            .filter((word) => word.length >= 3 && !STOP_WORDS.has(word)),
    ),
];

const sameName = (ingredient: Ingredient, name: string): boolean => {
    const slug = slugify(name);
    return [ingredient.name, ingredient.label, ingredient.labelFr].some(
        (value) => value !== null && slugify(value) === slug,
    );
};

/**
 * Ranks catalog `ingredients` against a line's `name`: the same name first,
 * then by how many of the name's words they contain. The match is only set
 * when the name is the same: anything looser is for the user to confirm.
 */
export const rankCandidates = (
    name: string,
    ingredients: Ingredient[],
    limit: number,
): { match: Ingredient | null; candidates: Ingredient[] } => {
    const words = searchWords(name);
    const score = (ingredient: Ingredient): number => {
        if (sameName(ingredient, name)) return 1000;
        const haystack = slugify(
            [ingredient.name, ingredient.label, ingredient.labelFr ?? ""].join(
                " ",
            ),
        ).split("-");
        return words.filter((word) => haystack.includes(word)).length;
    };
    const ranked = ingredients
        .map((ingredient) => ({ ingredient, score: score(ingredient) }))
        .filter((entry) => entry.score > 0)
        .sort(
            (a, b) =>
                b.score - a.score ||
                a.ingredient.label.length - b.ingredient.label.length,
        )
        .map((entry) => entry.ingredient);
    const first = ranked[0];
    return {
        match: first && sameName(first, name) ? first : null,
        candidates: ranked.slice(0, limit),
    };
};
