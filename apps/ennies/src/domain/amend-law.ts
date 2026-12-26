import type { Trace } from "./amend-bill.ts";
import type { BillArticle, LawArticle } from "./dossier.entity.ts";
import type { Line, Outcome } from "./edit.ts";
import { applyInstruction, toLines } from "./edit.ts";
import type { Instruction } from "./instructions.ts";
import { parseInstructions } from "./instructions.ts";
import type { LawText } from "./references.ts";
import { ARTICLE_NUMBER, findTexts, lawKey } from "./references.ts";

export interface AmendedArticle {
    /** Its text and its number: "code_civil/215". */
    key: string;
    text: LawText;
    number: string;
    /** Null for an article that the bill creates. */
    before: LawArticle | null;
    /** Null for an article that the bill repeals. */
    after: string[] | null;
    traces: Trace[];
}

export interface AmendedLaw {
    articles: AmendedArticle[];
    /** What the bill rules by itself, without a change to an existing article. */
    standalone: { from: string; text: string }[];
    /** What it changes in a text that could not be shown. */
    missed: Trace[];
    /** Every article that it looked for. */
    wanted: { text: LawText; key: string }[];
}

const HEADING = new RegExp(`^Art\\. (${ARTICLE_NUMBER})\\.? ?[–-] ?`, "u");
const TARGET = new RegExp(
    `\\b[Aa]rticles? (${ARTICLE_NUMBER})((?:(?:, | et |, et | à )(?:(?:de |à |après )?l’article )?${ARTICLE_NUMBER})*)`,
    "u",
);
const NUMBER = new RegExp(
    `(, | et | à )(?:[^\\d]*?l’article )?(${ARTICLE_NUMBER})`,
    "gu",
);
const CHANGES =
    /remplac|supprim|abrog|insér|ajout|complét|ainsi (?:rédig|modifi)|rétabli/i;

/** "Les articles L. 1, L. 2 et L. 5": all of them. Null for a range, "L. 1 à L. 5". */
const findTargets = (text: string): string[] | null | undefined => {
    const match = TARGET.exec(text);
    if (!match) return undefined;
    // "Article 39 A¤": half a number is another article.
    if (
        /^ \p{Lu}\p{L}{0,2}(?=[ ,;.]|$)/u.test(
            text.slice(match.index + match[0].length),
        )
    )
        return null;
    const others = [...match[2]!.matchAll(NUMBER)];
    // "Au 1° de l'article L. 1 et au II de l'article L. 2" are two places.
    if (!/rticles /.test(match[0])) return [match[1]!];
    if (others.some(([, link]) => link === " à ")) return null;
    return [match[1]!, ...others.map(([, , number]) => number!)];
};

const MENTION = new RegExp(
    `(?:l’article|des articles|les articles|aux articles) ${ARTICLE_NUMBER}(?:(?:, | et |, et | à )${ARTICLE_NUMBER})*(?: d(?:u|e la|e l’)[^,⟦]*?(?=, | et à | et au))?`,
    "gu",
);

/**
 * "At the first sentence of article 1 and in 2° of article 3, the word…": one
 * instruction for each place.
 */
const splitPlaces = (instruction: Instruction): Instruction[] => {
    const { text } = instruction;
    const head = text.slice(0, text.search(/⟦|(?:est|sont) |$/));
    const mentions = [...head.matchAll(MENTION)].filter(
        ({ index }) =>
            !/(?:résultant|mentionnée?s?|prévue?s?|application|issue?) (?:à |de |au[x]? )?$/.test(
                head.slice(0, index),
            ),
    );
    if (mentions.length < 2) return [instruction];
    const ends = mentions.map((m) => m.index + m[0].length);
    const rest = text.slice(ends.at(-1));
    return ends.map((end, i) => ({
        ...instruction,
        text:
            head
                .slice(i ? ends[i - 1] : 0, end)
                .replace(/^(?:,| et|, et| ainsi qu’)+ ?/, "") + rest,
    }));
};

/** "Section 2", then its title on the next line. */
const DIVISION =
    /^(?:(?:Sous-)?(?:[Ss]ection|[Pp]aragraphe)|Chapitre|Titre|Livre|TITRE|LIVRE|CHAPITRE|Partie|(?:\p{L}+ )?[Pp]artie)(?: |$)(?!.*[.;:]$)/u;

const splitArticles = (payload: string[]) => {
    let between = false;
    const articles: { number: string; alineas: string[] }[] = [];
    for (const quoted of payload) {
        // A mark for the readers of the bill: it is not a part of the law.
        const text = quoted.replace(/ ?\(nouveau\)/g, "");
        const heading = HEADING.exec(text);
        if (DIVISION.test(text)) between = true;
        if (heading) {
            between = false;
            articles.push({
                number: heading[1]!,
                alineas: [text.slice(heading[0].length)],
            });
        } else if (!between) articles.at(-1)?.alineas.push(text);
    }
    // Numbers of articles that the other chamber dropped are kept, without a text.
    return articles.filter(({ alineas }) => alineas[0] !== "(Supprimé)");
};

/** The law as it would read if this bill were passed as it stands. */
export const amendLaw = (
    law: LawArticle[],
    bill: BillArticle[],
): AmendedLaw => {
    interface Draft {
        text: LawText;
        number: string;
        before: LawArticle | null;
        lines: Line[];
        traces: Trace[];
    }
    const drafts = new Map<string, Draft>();
    const standalone: AmendedLaw["standalone"] = [];
    const missed: Trace[] = [];
    const wanted = new Map<string, LawText>();
    const known = new Map(law.map((a) => [lawKey(a.text, a.number), a]));
    /** The text of law that the article of the bill named last. */
    let named: LawText | null = null;

    const inForce = (text: LawText, number: string) => {
        const key = lawKey(text.id, number);
        wanted.set(key, text);
        return known.get(key) ?? null;
    };
    const draftOf = (text: LawText, number: string): Draft | null => {
        const key = lawKey(text.id, number);
        const before = inForce(text, number);
        const draft = drafts.get(key);
        if (draft ?? !before) return draft ?? null;
        const lines = toLines(before.alineas.map((line) => ({ text: line })));
        const created = { text, number, before, lines, traces: [] };
        drafts.set(key, created);
        return created;
    };

    const run = (from: string, instruction: Instruction): void => {
        const { text, parents, payload, source } = instruction;
        const chain = [text, ...parents];
        const trace = (outcome: Outcome): Trace => ({
            from,
            instruction: source,
            outcome,
        });
        const miss = (reason: string) =>
            void missed.push(trace({ status: "failed", reason }));

        // "Du même code" is the last one named, and not that of the parents.
        const same =
            /(?:même|dudit|ladite|ledit) (?:code|loi|ordonnance|livre)/i;
        const own = findTexts(text)[0];
        const target =
            own ??
            (same.test(text) ? named : null) ??
            parents.flatMap((parent) => findTexts(parent)[0] ?? [])[0] ??
            named;

        const targets = chain
            .map(findTargets)
            .find((found) => found !== undefined);
        const added = splitArticles(payload);
        const inLaw = targets !== undefined || added.length > 0;
        if (
            !CHANGES.test(text) ||
            (!inLaw && !chain.some((part) => findTexts(part).length)) ||
            (!target && !added.length)
        )
            return void standalone.push({
                from,
                text: [source, ...payload].join("\n"),
            });
        // Only what changes a text of law sets the one that comes next.
        if (own ?? parents.some((parent) => findTexts(parent).length))
            named = target;
        if (/(?:de la présente loi|du présent article)/.test(text) && !own)
            return miss("cette instruction modifie la proposition elle-même");
        if (!target) return miss("texte de loi visé non reconnu");
        if (targets === null) return miss("numéros d’articles non reconnus");
        if (!added.length && payload.some((line) => line.startsWith("Art.")))
            return miss("articles ajoutés non reconnus");

        if (added.length) {
            for (const { number, alineas } of added) {
                const key = lawKey(target.id, number);
                const lines = toLines(alineas.map((line) => ({ text: line })));
                const draft = drafts.get(key);
                drafts.set(key, {
                    text: target,
                    number,
                    before: inForce(target, number),
                    lines,
                    traces: [
                        ...(draft?.traces ?? []),
                        trace({ status: "applied" }),
                    ],
                });
            }
            return;
        }
        if (!targets)
            return miss(
                /intitulé/.test(text)
                    ? "les intitulés ne sont pas pris en charge"
                    : /(?:chapitre|section|titre|livre|partie|paragraphe)/i.test(
                            text,
                        )
                      ? "une division entière n’est pas prise en charge"
                      : "article visé non reconnu",
            );
        for (const number of targets) {
            const draft = draftOf(target, number);
            if (draft)
                draft.traces.push(
                    trace(
                        applyInstruction(draft.lines, instruction, {
                            bill: false,
                        }),
                    ),
                );
            else miss(`article ${number} introuvable : ${target.name}`);
        }
    };

    for (const { title, alineas } of bill) {
        named = null;
        for (const instruction of parseInstructions(
            alineas.map((a) => a.text),
            { bill: true },
        ))
            for (const place of splitPlaces(instruction)) run(title, place);
    }

    const order = new Map<string, number>();
    for (const { text } of drafts.values())
        if (!order.has(text.id)) order.set(text.id, order.size);
    return {
        standalone,
        missed,
        wanted: [...wanted].map(([key, text]) => ({ key, text })),
        articles: [...drafts]
            .map(([key, { lines, ...draft }]) => {
                const kept = lines
                    .filter((line) => !line.removed)
                    .map((line) => line.text);
                return { key, ...draft, after: kept.length ? kept : null };
            })
            .sort(
                (a, b) =>
                    order.get(a.text.id)! - order.get(b.text.id)! ||
                    a.number.localeCompare(b.number, "fr", { numeric: true }),
            ),
    };
};
