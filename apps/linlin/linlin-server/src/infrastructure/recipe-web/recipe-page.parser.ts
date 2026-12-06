import type {
    Recipe,
    RecipeIngredientLine,
    RecipeStepSection,
} from "@/domain/recipe-import/recipe-import.entity";

/**
 * Reads a recipe from a page's HTML: the schema.org `Recipe` in its JSON-LD
 * for the title, times and method, and — when the page is built with WP
 * Recipe Maker (julescooking.com is) — WPRM's ingredient markup, which
 * already splits each line into amount, unit, name and notes. Without it,
 * the JSON-LD ingredient strings are split here.
 *
 * Returns `null` when the page has no `Recipe`.
 */
export const parseRecipePage = (html: string, url: string): Recipe | null => {
    const node = findRecipeNode(html);
    if (!node) return null;
    const jsonLines = strings(node.recipeIngredient).map((raw) =>
        parseIngredientLine(raw, null),
    );
    const wprmLines = parseWprmIngredients(html);
    return {
        url,
        title: text(node.name) ?? "Untitled recipe",
        description: text(node.description),
        servings: firstNumber(node.recipeYield),
        prepMinutes: isoMinutes(node.prepTime),
        cookMinutes: isoMinutes(node.cookTime),
        keywords: keywords(node),
        imageUrls: imageUrls(node.image),
        ingredients: wprmLines.length > 0 ? wprmLines : jsonLines,
        method: methodSections(node.recipeInstructions),
    };
};

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const hasType = (node: JsonObject, type: string): boolean =>
    node["@type"] === type ||
    (Array.isArray(node["@type"]) && node["@type"].includes(type));

const findRecipeNode = (html: string): JsonObject | null => {
    const scripts = html.matchAll(
        /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    );
    for (const [, body] of scripts) {
        let data: unknown;
        try {
            data = JSON.parse(body ?? "");
        } catch {
            continue;
        }
        const found = findIn(data);
        if (found) return found;
    }
    return null;
};

const findIn = (data: unknown): JsonObject | null => {
    if (Array.isArray(data)) {
        for (const item of data) {
            const found = findIn(item);
            if (found) return found;
        }
        return null;
    }
    if (!isObject(data)) return null;
    if (hasType(data, "Recipe")) return data;
    return findIn(data["@graph"]);
};

const ENTITIES: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    deg: "°",
    rsquo: "’",
    lsquo: "‘",
    rdquo: "”",
    ldquo: "“",
    ndash: "–",
    mdash: "—",
    hellip: "…",
    frac12: "½",
    frac14: "¼",
    frac34: "¾",
};

const decodeEntities = (value: string): string =>
    value.replace(/&(#x?[0-9a-f]+|\w+);/gi, (entity, code: string) => {
        if (code.startsWith("#x") || code.startsWith("#X")) {
            return String.fromCodePoint(parseInt(code.slice(2), 16));
        }
        if (code.startsWith("#") && /^#\d+$/.test(code)) {
            return String.fromCodePoint(parseInt(code.slice(1), 10));
        }
        return ENTITIES[code.toLowerCase()] ?? entity;
    });

/** Markup → plain text, on one line. */
const plain = (html: string): string =>
    decodeEntities(html.replace(/<[^>]*>/g, " "))
        .replace(/\s+/g, " ")
        .trim();

const text = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const cleaned = plain(value);
    return cleaned.length > 0 ? cleaned : null;
};

const strings = (value: unknown): string[] =>
    (Array.isArray(value) ? value : [value]).flatMap((item) => {
        const cleaned = text(item);
        return cleaned ? [cleaned] : [];
    });

const firstNumber = (value: unknown): number | null => {
    for (const item of Array.isArray(value) ? value : [value]) {
        const match =
            typeof item === "number"
                ? String(item)
                : typeof item === "string"
                  ? /\d+/.exec(item)?.[0]
                  : undefined;
        if (match) {
            const number = parseInt(match, 10);
            if (number > 0) return number;
        }
    }
    return null;
};

/** `PT1H30M` → 90. */
const isoMinutes = (value: unknown): number | null => {
    if (typeof value !== "string") return null;
    const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
        value,
    );
    if (!match) return null;
    const [, days, hours, minutes, seconds] = match.map((part) =>
        part ? parseInt(part, 10) : 0,
    );
    return (
        (days ?? 0) * 1440 +
        (hours ?? 0) * 60 +
        (minutes ?? 0) +
        Math.round((seconds ?? 0) / 60)
    );
};

const keywords = (node: JsonObject): string[] => {
    const all = [
        ...strings(node.recipeCategory),
        ...strings(node.recipeCuisine),
        ...strings(node.keywords).flatMap((value) => value.split(",")),
    ]
        .map((value) => value.trim().toLowerCase())
        .filter((value) => value.length > 0);
    return [...new Set(all)];
};

/**
 * The recipe's photos, largest first as pages list them: `image` is a URL,
 * an `ImageObject`, or a list of either. Only https URLs are kept.
 */
const imageUrls = (value: unknown): string[] => {
    const urls = (Array.isArray(value) ? value : [value]).flatMap((item) => {
        const url = isObject(item) ? (item.url ?? item.contentUrl) : item;
        return typeof url === "string" && url.startsWith("https://")
            ? [decodeEntities(url)]
            : [];
    });
    return [...new Set(urls)];
};

const methodSections = (value: unknown): RecipeStepSection[] => {
    const loose: string[] = [];
    const sections: RecipeStepSection[] = [];
    for (const item of Array.isArray(value) ? value : [value]) {
        if (typeof item === "string") {
            loose.push(...strings(item));
        } else if (isObject(item) && hasType(item, "HowToSection")) {
            const steps = methodSections(item.itemListElement).flatMap(
                (section) => section.steps,
            );
            if (steps.length > 0) {
                sections.push({ title: text(item.name) ?? "", steps });
            }
        } else if (isObject(item)) {
            const step = text(item.text) ?? text(item.name);
            if (step) loose.push(step);
        }
    }
    return loose.length > 0
        ? [{ title: "", steps: loose }, ...sections]
        : sections;
};

const UNICODE_FRACTIONS: Record<string, number> = {
    "½": 0.5,
    "⅓": 1 / 3,
    "⅔": 2 / 3,
    "¼": 0.25,
    "¾": 0.75,
    "⅕": 0.2,
    "⅛": 0.125,
};

/**
 * "300", "0,5", "1/2", "1 1/2", "1½", "½", "2-3" (the low end) → a number.
 */
export const parseQuantity = (value: string): number | null => {
    const cleaned = value.trim().replace(",", ".");
    const range = cleaned.split(/\s*[-–]\s*/)[0] ?? "";
    let total = 0;
    let found = false;
    for (const part of range.split(/\s+/)) {
        const unicode = /^(\d*)([½⅓⅔¼¾⅕⅛])$/.exec(part);
        const fraction = /^(\d+)\/(\d+)$/.exec(part);
        if (unicode) {
            total +=
                (unicode[1] ? parseInt(unicode[1], 10) : 0) +
                (UNICODE_FRACTIONS[unicode[2] ?? ""] ?? 0);
        } else if (fraction) {
            const denominator = parseInt(fraction[2] ?? "1", 10);
            if (denominator === 0) return null;
            total += parseInt(fraction[1] ?? "0", 10) / denominator;
        } else if (/^\d+(\.\d+)?$/.test(part)) {
            total += parseFloat(part);
        } else {
            return null;
        }
        found = true;
    }
    return found && total > 0 ? Math.round(total * 1000) / 1000 : null;
};

const QUANTITY = String.raw`\d+(?:[.,]\d+)?(?:\s+\d+\/\d+|\/\d+)?[½⅓⅔¼¾⅕⅛]?|[½⅓⅔¼¾⅕⅛]`;
const LINE = new RegExp(
    String.raw`^((?:${QUANTITY})(?:\s*[-–]\s*(?:${QUANTITY}))?)\s*(\S+)?\s+(.+)$`,
);

/** Units a line may start with once its quantity is read. */
const KNOWN_UNITS = new Set([
    "g",
    "gr",
    "gram",
    "grams",
    "kg",
    "ml",
    "cl",
    "dl",
    "l",
    "liter",
    "liters",
    "litre",
    "litres",
    "tsp",
    "tsps",
    "teaspoon",
    "teaspoons",
    "tbsp",
    "tbsps",
    "tablespoon",
    "tablespoons",
    "cup",
    "cups",
    "pinch",
    "pinches",
    "piece",
    "pieces",
    "pc",
    "pcs",
    "clove",
    "cloves",
    "slice",
    "slices",
    "bunch",
    "bunches",
    "sprig",
    "sprigs",
    "can",
    "cans",
]);

/** "300 g neutral oil (I use sunflower oil)" → its parts. */
export const parseIngredientLine = (
    raw: string,
    group: string | null,
): RecipeIngredientLine => {
    const notesMatch = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(raw);
    const body = notesMatch?.[1] ?? raw;
    const notes = notesMatch?.[2]?.trim() || null;
    const line = LINE.exec(body);
    let quantity: number | null = null;
    let unit: string | null = null;
    let name = body;
    if (line) {
        quantity = parseQuantity(line[1] ?? "");
        const word = line[2]?.replace(/\.$/, "");
        if (word && KNOWN_UNITS.has(word.toLowerCase())) {
            unit = word;
            name = line[3] ?? "";
        } else {
            name = [line[2], line[3]].filter(Boolean).join(" ");
        }
    }
    return {
        raw,
        group,
        quantity,
        unit,
        name: name.trim(),
        notes,
        linkedUrl: null,
    };
};

/** The inner HTML of the first `<span class="…{cls}…">`, if any. */
const span = (html: string, cls: string): string | null => {
    const match = new RegExp(
        String.raw`<span[^>]*class="[^"]*\b${cls}\b[^"]*"[^>]*>([\s\S]*?)<\/span>`,
    ).exec(html);
    return match ? (match[1] ?? "") : null;
};

/** WP Recipe Maker ingredient lists: one `<li>` per line, split in spans. */
const parseWprmIngredients = (html: string): RecipeIngredientLine[] => {
    const lines: RecipeIngredientLine[] = [];
    const groups = html
        .split(/<div class="wprm-recipe-ingredient-group"/)
        .slice(1);
    // A page can embed the same recipe twice (e.g. a print view): keep the first.
    const seen = new Set<string>();
    for (const groupHtml of groups) {
        const groupName =
            /class="[^"]*wprm-recipe-group-name[^"]*"[^>]*>([\s\S]*?)<\/h\d>/.exec(
                groupHtml,
            );
        const group = groupName ? plain(groupName[1] ?? "") || null : null;
        const items = groupHtml.matchAll(
            /<li class="wprm-recipe-ingredient"[\s\S]*?<\/li>/g,
        );
        for (const [item] of items) {
            const amount = span(item, "wprm-recipe-ingredient-amount");
            const unit = span(item, "wprm-recipe-ingredient-unit");
            const name = span(item, "wprm-recipe-ingredient-name");
            const notesHtml =
                /<span[^>]*class="[^"]*wprm-recipe-ingredient-notes[^"]*"[^>]*>([\s\S]*?)<\/span>\s*<\/li>/.exec(
                    item,
                )?.[1];
            if (name === null) continue;
            const raw = plain(item);
            if (seen.has(`${group}|${raw}`)) continue;
            seen.add(`${group}|${raw}`);
            const link = notesHtml
                ? /href="(https:\/\/[^"]+)"/.exec(notesHtml)?.[1]
                : undefined;
            lines.push({
                raw,
                group,
                quantity: amount ? parseQuantity(plain(amount)) : null,
                unit: unit ? plain(unit) || null : null,
                name: plain(name),
                notes: notesHtml ? plain(notesHtml) || null : null,
                linkedUrl: link ? decodeEntities(link) : null,
            });
        }
    }
    return lines;
};
