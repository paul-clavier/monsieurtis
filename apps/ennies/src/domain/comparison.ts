import type { Trace } from "./amend-bill.ts";
import { amendBill } from "./amend-bill.ts";
import type { AmendedLaw } from "./amend-law.ts";
import { amendLaw } from "./amend-law.ts";
import type { Row } from "./diff.ts";
import { diffParagraphs, isChanged } from "./diff.ts";
import type { Dossier, FullAmendment, LawArticle } from "./dossier.entity.ts";
import { articleKey, lawKey } from "./references.ts";

/** The law in force, or a version of the bill, alone or with amendments. */
export interface Reading {
    versionId: string;
    amendments: FullAmendment[];
}
export const LAW_IN_FORCE = "loi";

/** "loi": the articles of law. "projet": the articles of the bill. */
export type Subject = "loi" | "projet";

export interface ComparedText {
    key: string;
    title: string;
    /** Where it is: the code, then its books, titles and chapters. */
    path: string[];
    url: string | null;
    before: string[] | null;
    after: string[] | null;
    rows: Row[];
    changed: boolean;
    /** In paragraphs. */
    stat: { added: number; removed: number };
    traces: Trace[];
}

export interface Comparison {
    texts: ComparedText[];
    standalone: AmendedLaw["standalone"];
    missed: Trace[];
    /** What each chosen amendment did to the bill. */
    amendmentTraces: Trace[];
}

/** "L3262-1" → "L. 3262-1" */
export const articleName = (number: string): string =>
    number.replace(/^(LO|[LRD])\.? ?(?=\d)/, (_, letter: string) =>
        letter === "LO" ? "L.O. " : `${letter}. `,
    );

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A new article is next to the ones that it is named after. */
const neighbor = (law: LawArticle[], text: string, number: string) => {
    const articles = law.filter((a) => a.text === text);
    for (
        let name = articleKey(number);
        name.includes("-");
        name = name.replace(/-[^-]*$/, "")
    ) {
        const found = articles.find((a) =>
            articleKey(a.number).startsWith(name),
        );
        if (found) return found;
    }
    return undefined;
};

const legifrance = ({ id, text }: LawArticle) =>
    `https://www.legifrance.gouv.fr/${/^(?:code|livre)/.test(text) ? "codes" : "loda"}/article_lc/${id}`;

const read = (dossier: Dossier, { versionId, amendments }: Reading) => {
    const version = dossier.versions.find((v) => v.id === versionId);
    if (!version) return { bill: [], traces: [] };
    const chosen = amendments.filter((a) => a.versionId === versionId);
    const { articles, traces } = amendBill(version.articles, chosen);
    return { bill: articles, traces };
};

const billKey = (title: string) =>
    title.replace(/\s*\(.*?\)/g, "").toLowerCase();

const text = (
    base: Omit<ComparedText, "rows" | "changed" | "stat">,
): ComparedText => {
    const rows = diffParagraphs(base.before ?? [], base.after ?? []);
    return {
        ...base,
        rows,
        changed: rows.some(isChanged),
        stat: {
            added: rows.filter((r) => isChanged(r) && r.after !== null).length,
            removed: rows.filter((r) => isChanged(r) && r.before !== null)
                .length,
        },
    };
};

export const compare = (
    dossier: Dossier,
    subject: Subject,
    from: Reading,
    to: Reading,
    /** The articles that only amendments change: they come in another file. */
    moreLaw: LawArticle[] = [],
): Comparison => {
    const before = read(dossier, from);
    const after = read(dossier, to);
    if (subject === "projet") {
        const keys = [
            ...new Set(
                [...after.bill, ...before.bill].map((a) => billKey(a.title)),
            ),
        ];
        // An article that is only in the older text goes back to its place.
        const order = (key: string) => {
            const at = after.bill.findIndex((a) => billKey(a.title) === key);
            return at < 0
                ? before.bill.findIndex((a) => billKey(a.title) === key)
                : at;
        };
        return {
            standalone: [],
            missed: [],
            amendmentTraces: after.traces,
            texts: keys
                .sort((a, b) => order(a) - order(b))
                .map((key) => {
                    const find = (bill: typeof after.bill) =>
                        bill.find((a) => billKey(a.title) === key);
                    const [old, current] = [
                        find(before.bill),
                        find(after.bill),
                    ];
                    return text({
                        key,
                        title: (current ?? old)!.title.replace(
                            /\s*\(nouveau\)/,
                            "",
                        ),
                        path: [],
                        url: null,
                        before: old?.alineas.map((a) => a.text) ?? null,
                        after: current?.alineas.map((a) => a.text) ?? null,
                        traces: [],
                    });
                }),
        };
    }

    const lawArticles = [...dossier.lawArticles, ...moreLaw];
    const oldLaw = amendLaw(lawArticles, before.bill);
    const newLaw = amendLaw(lawArticles, after.bill);
    const inForce = new Map(
        lawArticles.map((a) => [lawKey(a.text, a.number), a]),
    );
    const changes = new Map(
        [...oldLaw.articles, ...newLaw.articles].map((a) => [a.key, a]),
    );
    const byKey = (law: AmendedLaw) =>
        new Map(law.articles.map((a) => [a.key, a]));
    const [old, current] = [byKey(oldLaw), byKey(newLaw)];
    const state = (law: typeof old, key: string) => {
        const amended = law.get(key);
        return amended ? amended.after : (inForce.get(key)?.alineas ?? null);
    };
    return {
        standalone: newLaw.standalone,
        missed: newLaw.missed,
        amendmentTraces: after.traces,
        texts: [...changes].map(([key, { text: law, number }]) => {
            const article = inForce.get(key);
            return text({
                key,
                title: `Article ${articleName(article?.number ?? number)}`,
                path: [
                    capital(law.name),
                    ...((article ?? neighbor(lawArticles, law.id, number))
                        ?.path ?? []),
                ],
                url: article ? legifrance(article) : null,
                before: state(old, key),
                after: state(current, key),
                traces: current.get(key)?.traces ?? [],
            });
        }),
    };
};
