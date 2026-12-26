import type { Trace } from "./amend-bill.ts";
import type { BillArticle, LawArticle } from "./dossier.entity.ts";
import type { Line, Outcome } from "./edit.ts";
import { applyInstruction, toLines } from "./edit.ts";
import type { Instruction } from "./instructions.ts";
import { parseInstructions } from "./instructions.ts";
import { ARTICLE_NUMBER, articleKey } from "./references.ts";

export interface AmendedArticle {
    key: string;
    code: string;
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
}

const HEADING = new RegExp(`^Art\\. (${ARTICLE_NUMBER})\\.? [–-] ?`, "u");
const TARGET = new RegExp(`\\b[Aa]rticles? (${ARTICLE_NUMBER})`, "u");
const CHANGES =
    /remplac|supprim|abrog|insér|ajout|complét|ainsi (?:rédig|modifi)|rétabli/i;

const splitArticles = (payload: string[]) => {
    const articles: { key: string; alineas: string[] }[] = [];
    for (const quoted of payload) {
        // A mark for the readers of the bill: it is not a part of the law.
        const text = quoted.replace(/ ?\(nouveau\)/g, "");
        const heading = HEADING.exec(text);
        if (heading)
            articles.push({
                key: articleKey(heading[1]!),
                alineas: [text.slice(heading[0].length)],
            });
        else articles.at(-1)?.alineas.push(text);
    }
    // Numbers of articles that the other chamber dropped are kept, without a text.
    return articles.filter(({ alineas }) => alineas[0] !== "(Supprimé)");
};

/** The law as it would read if this bill were passed as it stands. */
export const amendLaw = (
    law: LawArticle[],
    bill: BillArticle[],
): AmendedLaw => {
    const drafts = new Map<
        string,
        {
            code: string;
            before: LawArticle | null;
            lines: Line[];
            traces: Trace[];
        }
    >();
    const standalone: AmendedLaw["standalone"] = [];
    const missed: Trace[] = [];
    const code = law[0]?.code ?? "";
    const known = new Map(law.map((article) => [article.number, article]));

    const draftOf = (key: string) => {
        const draft = drafts.get(key);
        if (draft) return draft;
        const before = known.get(key);
        if (!before) return null;
        const lines = toLines(before.alineas.map((text) => ({ text })));
        const created = { code, before, lines, traces: [] };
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
        const target = chain.map((t) => TARGET.exec(t)?.[1]).find(Boolean);
        const names = splitArticles(payload);
        if (
            !CHANGES.test(text) ||
            (!target && !names.length && !/\bcode\b/.test(chain.join(" ")))
        )
            return void standalone.push({
                from,
                text: [source, ...payload].join("\n"),
            });

        const named = chain
            .map(
                (t) =>
                    /\b(code (?:de |du |des |d’|civil|pénal|général|rural|électoral|monétaire)[^,;:⟦]*|loi n° ?[\d-]+)/i.exec(
                        t,
                    )?.[1],
            )
            .find(Boolean);
        if (named && !named.toLowerCase().startsWith(code.toLowerCase()))
            return void missed.push(
                trace({
                    status: "failed",
                    reason: `texte non chargé : ${named.replace(/ (?:est|sont) .*/, "")}`,
                }),
            );

        if (!names.length && payload.some((line) => line.startsWith("Art.")))
            return void missed.push(
                trace({
                    status: "failed",
                    reason: "articles ajoutés non reconnus",
                }),
            );

        const key = target ? articleKey(target) : null;
        const creates =
            names.length > 0 && !(key && names.every((n) => known.has(n.key)));
        if (creates) {
            for (const { key: created, alineas } of names)
                drafts.set(created, {
                    code,
                    before: known.get(created) ?? null,
                    lines: toLines(alineas.map((t) => ({ text: t }))),
                    traces: [trace({ status: "applied" })],
                });
            return;
        }
        if (names.length) {
            for (const { key: rewritten, alineas } of names) {
                const draft = draftOf(rewritten)!;
                draft.lines = toLines(alineas.map((t) => ({ text: t })));
                draft.traces.push(trace({ status: "applied" }));
            }
            return;
        }
        const draft = key && draftOf(key);
        if (!draft)
            return void missed.push(
                trace({
                    status: "failed",
                    reason: key
                        ? `article ${target} non chargé`
                        : "article visé non reconnu",
                }),
            );
        draft.traces.push(
            trace(applyInstruction(draft.lines, instruction, { bill: false })),
        );
    };

    for (const { title, alineas } of bill)
        for (const instruction of parseInstructions(
            alineas.map((a) => a.text),
            { bill: true },
        ))
            run(title, instruction);

    return {
        standalone,
        missed,
        articles: [...drafts]
            .map(([key, { lines, ...draft }]) => {
                const kept = lines
                    .filter((line) => !line.removed)
                    .map((line) => line.text);
                return { key, ...draft, after: kept.length ? kept : null };
            })
            .sort((a, b) =>
                a.key.localeCompare(b.key, "fr", { numeric: true }),
            ),
    };
};
