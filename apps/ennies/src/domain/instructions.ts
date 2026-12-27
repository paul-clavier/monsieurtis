import { SUFFIX } from "./references.ts";
import { tidy } from "./text.ts";

/**
 * Bills and amendments speak the same language: numbered instructions, nested
 * ("1°", "a)", "–"), some followed by the quoted text that they add.
 */
export interface Instruction {
    /** Its words, each quote replaced by ⟦n⟧, without its marker. */
    text: string;
    quotes: string[];
    /** The instructions it is nested in, nearest first. */
    parents: string[];
    /** The quoted paragraphs that follow it. */
    payload: string[];
    /** As written, to show to the reader. */
    source: string;
}

const NEW = String.raw`(?: ?\(nouveau\))?`;
const NTH = String.raw`(?: (?:${SUFFIX}|[A-Z](?![\p{L}’])))*`;
const MARKERS: [RegExp, number][] = (
    [
        [String.raw`[IVX]+${NTH}${NEW}(?:\.? ?[–-] ?|\. )`, 1],
        [String.raw`[A-Z]${NTH}${NEW}(?:\. ?[–-] ?|\. (?=[A-ZÀ-Ý0-9]))`, 2],
        // The tax code counts "1." above "1°".
        [String.raw`\d+${NTH}${NEW}\. ?(?:[–-] ?)?(?=\D)`, 3],
        [String.raw`\d+°${NTH}${NEW} ?(?:[–-] )?`, 4],
        [
            String.raw`[a-z]{1,2}(?: (?:${SUFFIX}))?${NEW} ?(?:\)|\. (?=[A-ZÀ-Ý])) ?`,
            5,
        ],
        [String.raw`[–-] ?`, 6],
    ] as const
).map(([pattern, level]) => [new RegExp(`^${pattern}`, "u"), level]);

export const splitMarker = (line: string): { level: number; body: string } => {
    for (const [pattern, level] of MARKERS) {
        const marker = pattern.exec(line);
        if (marker)
            return {
                level,
                body: line
                    .slice(marker[0].length)
                    .replace(/^\(nouveau\) ?(?:[–-] ?)?/, ""),
            };
    }
    return { level: 0, body: line.replace(/^\(nouveau\) ?/, "") };
};

/** Takes the quotes out, the nested ones kept inside the one that holds them. */
export const extractQuotes = (
    line: string,
): { text: string; quotes: string[]; open: boolean } => {
    let text = "";
    let quote = "";
    let depth = 0;
    const quotes: string[] = [];
    for (const char of line) {
        if (char === "«" && depth++ === 0) {
            quote = "";
        } else if (char === "»" && depth > 0 && --depth === 0) {
            text += `⟦${quotes.length}⟧`;
            quotes.push(quote.trim());
        } else if (depth > 0) quote += char;
        else text += char;
    }
    return { text: tidy(text), quotes, open: depth > 0 };
};

/** « Text » ; → Text */
export const unquote = (line: string): string => {
    let text = line.replace(/^«\s*/, "");
    const closers = (text.match(/»/g) ?? []).length;
    const openers = (text.match(/«/g) ?? []).length;
    if (closers > openers) text = text.replace(/\s*»\s*[;.,]?\s*$/, "");
    return text.trim();
};

const ANNOUNCES_PARAGRAPHS =
    /(?:alinéas?|articles?|paragraphes?|phrases?|divisions?|sections?|chapitres?|rédigée?s?|suivante?s?|[IVX]+|\d+°|cet article)[^«»]*:$/;

/** "Après le mot :" quotes the words of the text; the quote is a part of the sentence. */
const ANNOUNCES_WORDS =
    /(?:mots?|mentions?|références?|années?|dates?|nombres?|taux|montants?|sommes?|chiffres?|signes?|pourcentages?|durées?) ?:$/;

/** Each quoted paragraph opens with "«", but only the last one closes. */
const closes = (line: string): boolean => {
    const openers = (line.match(/«/g) ?? []).length;
    const closers = (line.match(/»/g) ?? []).length;
    return line.startsWith("«") ? closers >= openers : closers > openers;
};
const isNewInstruction = (line: string): boolean =>
    /alinéas? \d|[Ee]n conséquence|cet article/.test(line);

/** A bill has "«" at the start of every quoted paragraph; amendments often forget it. */
export const parseInstructions = (
    lines: string[],
    { bill = false } = {},
): Instruction[] => {
    const nodes: { level: number; line: string; payload: string[] }[] = [];
    for (const raw of lines) {
        const line = tidy(raw).replace(
            /^((?:.{0,12} )?)\((?:Non modifié|Supprimé)e?s?\) (?=\S)/,
            "$1",
        );
        if (
            !line ||
            /^(?:.{0,40} )?\((?:Supprimé|Non modifié|Conforme)e?s?\)[ ;.]*$/.test(
                line,
            )
        )
            continue;
        const last = nodes.at(-1);
        const { level, body } = splitMarker(line);
        const quoted = last?.payload.at(-1);
        if (
            !bill &&
            last &&
            quoted &&
            !line.startsWith("«") &&
            !closes(quoted) &&
            !isNewInstruction(line)
        ) {
            last.payload.push(line);
        } else if (last && line.startsWith("«")) {
            if (
                last.payload.length ||
                (ANNOUNCES_PARAGRAPHS.test(last.line) &&
                    !ANNOUNCES_WORDS.test(last.line))
            )
                last.payload.push(line);
            else last.line += ` ${line}`;
        } else if (
            last &&
            level === 0 &&
            /^[a-zà-ÿ,;.]/.test(line) &&
            !last.payload.length
        )
            last.line += ` ${line}`;
        else if (/^[;.,»]+$/.test(line)) continue;
        else nodes.push({ level, line: body, payload: [] });
    }
    const stack: { level: number; text: string }[] = [];
    return nodes.flatMap(({ level, line, payload }, index) => {
        const { text, quotes } = extractQuotes(line);
        // A plain paragraph in the middle of a list doesn't end the list.
        const aside = level === 0 && !text.endsWith(":") && index > 0;
        while (
            !aside &&
            stack.length &&
            stack[stack.length - 1]!.level >= level
        )
            stack.pop();
        const parents = aside ? [] : stack.map((node) => node.text).reverse();
        if (!aside) stack.push({ level, text });
        const next = nodes.at(index + 1);
        const opensList =
            next && next.level > level && !payload.length && /:$/.test(text);
        if (opensList || !text || /^\(Supprimé\)/.test(text)) return [];
        return [
            {
                text,
                quotes,
                parents,
                payload: payload.map(unquote),
                source: line,
            },
        ];
    });
};

/** The Assemblée prints each quote on its own line: puts the sentences back together. */
export const joinSentences = (lines: string[]): string[] => {
    const result: string[] = [];
    for (const line of lines) {
        const last = result.at(-1);
        const goesOn =
            last !== undefined &&
            (/^[a-zà-ÿ,;.](?!\))/.test(line) ||
                (line.startsWith("«") && ANNOUNCES_WORDS.test(last)));
        if (goesOn) result[result.length - 1] = `${last} ${line}`;
        else result.push(line);
    }
    return result;
};
