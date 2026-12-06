import { describe, expect, it } from "vitest";
import {
    parseIngredientLine,
    parseQuantity,
    parseRecipePage,
} from "./recipe-page.parser";

const URL = "https://julescooking.com/?recipes=ras-el-hanout-oil";

const jsonLd = (recipe: object) =>
    `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org/",
        "@graph": [{ "@type": "WebPage" }, { "@type": "Recipe", ...recipe }],
    })}</script>`;

// Shaped like a WP Recipe Maker card, as julescooking.com renders it.
const WPRM = `<div class="wprm-recipe-ingredient-group"><ul class="wprm-recipe-ingredients"><li class="wprm-recipe-ingredient" style="list-style-type: disc;" data-uid="0"><span class="wprm-recipe-ingredient-amount">300</span>&#32;<span class="wprm-recipe-ingredient-unit">g</span>&#32;<span class="wprm-recipe-ingredient-name">neutral oil</span>&#32;<span class="wprm-recipe-ingredient-notes wprm-recipe-ingredient-notes-faded">I use sunflower or grape seed oil </span></li><li class="wprm-recipe-ingredient" data-uid="1"><span class="wprm-recipe-ingredient-amount">15</span>&#32;<span class="wprm-recipe-ingredient-unit">g</span>&#32;<span class="wprm-recipe-ingredient-name">ras el hanout spice powder</span>&#32;<span class="wprm-recipe-ingredient-notes wprm-recipe-ingredient-notes-faded"><a href="https://julescooking.com/?post_type=recipes&amp;p=14175">the recipe</a></span></li></ul></div>
<div class="wprm-recipe-ingredient-group"><h4 class="wprm-recipe-group-name wprm-recipe-ingredient-group-name">To finish</h4><ul class="wprm-recipe-ingredients"><li class="wprm-recipe-ingredient" data-uid="3"><span class="wprm-recipe-ingredient-amount">½</span>&#32;<span class="wprm-recipe-ingredient-name">lemon</span></li></ul></div>`;

describe("parseRecipePage", () => {
    it("reads the JSON-LD recipe and WPRM ingredient markup", () => {
        const html = `<html><head>${jsonLd({
            name: "Ras el hanout oil",
            recipeYield: ["30", "30 dishes"],
            prepTime: "PT10M",
            cookTime: "PT1H30M",
            keywords: "Oil, Spices",
            image: [
                "https://julescooking.com/wp-content/uploads/oil-scaled.jpg",
                {
                    "@type": "ImageObject",
                    url: "https://julescooking.com/oil-500x500.jpg",
                },
                "http://julescooking.com/insecure.jpg",
                "https://julescooking.com/wp-content/uploads/oil-scaled.jpg",
            ],
            recipeIngredient: ["300 g neutral oil"],
            recipeInstructions: [
                { "@type": "HowToStep", text: "Mix the oil and spices." },
                { "@type": "HowToStep", text: "Heat to 70 &deg;C." },
            ],
        })}</head><body>${WPRM}</body></html>`;

        const recipe = parseRecipePage(html, URL);

        expect(recipe).toMatchObject({
            url: URL,
            title: "Ras el hanout oil",
            servings: 30,
            prepMinutes: 10,
            cookMinutes: 90,
            keywords: ["oil", "spices"],
            imageUrls: [
                "https://julescooking.com/wp-content/uploads/oil-scaled.jpg",
                "https://julescooking.com/oil-500x500.jpg",
            ],
            method: [
                {
                    title: "",
                    steps: ["Mix the oil and spices.", "Heat to 70 °C."],
                },
            ],
        });
        expect(recipe?.ingredients).toEqual([
            {
                raw: "300 g neutral oil I use sunflower or grape seed oil",
                group: null,
                quantity: 300,
                unit: "g",
                name: "neutral oil",
                notes: "I use sunflower or grape seed oil",
                linkedUrl: null,
            },
            {
                raw: "15 g ras el hanout spice powder the recipe",
                group: null,
                quantity: 15,
                unit: "g",
                name: "ras el hanout spice powder",
                notes: "the recipe",
                linkedUrl:
                    "https://julescooking.com/?post_type=recipes&p=14175",
            },
            {
                raw: "½ lemon",
                group: "To finish",
                quantity: 0.5,
                unit: null,
                name: "lemon",
                notes: null,
                linkedUrl: null,
            },
        ]);
    });

    it("falls back to JSON-LD ingredients and keeps method sections", () => {
        const html = jsonLd({
            name: "Dressing",
            recipeIngredient: [
                "2 tbsp olive oil",
                "1 shallot (finely chopped)",
            ],
            recipeInstructions: [
                {
                    "@type": "HowToSection",
                    name: "Dressing",
                    itemListElement: [{ "@type": "HowToStep", text: "Whisk." }],
                },
            ],
        });

        const recipe = parseRecipePage(html, URL);

        expect(recipe?.ingredients.map((line) => line.name)).toEqual([
            "olive oil",
            "shallot",
        ]);
        expect(recipe?.ingredients[1]?.notes).toBe("finely chopped");
        expect(recipe?.method).toEqual([
            { title: "Dressing", steps: ["Whisk."] },
        ]);
    });

    it("returns null without a recipe", () => {
        expect(parseRecipePage("<html></html>", URL)).toBeNull();
    });
});

describe("parseQuantity", () => {
    it.each([
        ["300", 300],
        ["0,5", 0.5],
        ["1/2", 0.5],
        ["1 1/2", 1.5],
        ["1½", 1.5],
        ["2-3", 2],
        ["a few", null],
    ])("%s → %s", (input, expected) => {
        expect(parseQuantity(input)).toBe(expected);
    });
});

describe("parseIngredientLine", () => {
    it("keeps the first word in the name when it is not a unit", () => {
        expect(parseIngredientLine("3 large eggs", null)).toMatchObject({
            quantity: 3,
            unit: null,
            name: "large eggs",
        });
    });

    it("reads lines without a quantity as a name", () => {
        expect(parseIngredientLine("Salt", null)).toMatchObject({
            quantity: null,
            unit: null,
            name: "Salt",
        });
    });
});
