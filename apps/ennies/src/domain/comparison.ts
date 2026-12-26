import type { Trace } from "./amend-bill.ts";
import { amendBill } from "./amend-bill.ts";
import type { AmendedLaw } from "./amend-law.ts";
import { amendLaw } from "./amend-law.ts";
import type { Row } from "./diff.ts";
import { diffParagraphs, isChanged } from "./diff.ts";
import type { Amendment, Dossier } from "./dossier.entity.ts";
import { articleKey } from "./references.ts";

/** The law in force, or a version of the bill, alone or with amendments. */
export interface Reading {
    versionId: string;
    amendmentIds: string[];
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
export const articleName = (key: string): string =>
    key
        .replace(/^([LRD])O?/, (letter) => `${letter}. `)
        .replace(/(\d)([A-Z])$/, "$1 $2");

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const neighbor = (dossier: Dossier, key: string) => {
    for (
        let name = key;
        name.includes("-");
        name = name.replace(/-[^-]*$/, "")
    ) {
        const found = dossier.lawArticles.find((a) =>
            a.number.startsWith(name),
        );
        if (found) return found;
    }
    return undefined;
};

const legifrance = (id: string) =>
    `https://www.legifrance.gouv.fr/codes/article_lc/${id}`;

const read = (dossier: Dossier, { versionId, amendmentIds }: Reading) => {
    const version = dossier.versions.find((v) => v.id === versionId);
    if (!version) return { bill: [], traces: [] };
    const chosen = dossier.amendments.filter(
        (a) => amendmentIds.includes(a.id) && a.versionId === versionId,
    );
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

    const oldLaw = amendLaw(dossier.lawArticles, before.bill);
    const newLaw = amendLaw(dossier.lawArticles, after.bill);
    const inForce = (key: string) =>
        dossier.lawArticles.find((a) => articleKey(a.number) === key) ?? null;
    const state = (law: AmendedLaw, key: string) => {
        const amended = law.articles.find((a) => a.key === key);
        return amended ? amended.after : (inForce(key)?.alineas ?? null);
    };
    const keys = [
        ...new Set([...oldLaw.articles, ...newLaw.articles].map((a) => a.key)),
    ].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
    return {
        standalone: newLaw.standalone,
        missed: newLaw.missed,
        amendmentTraces: after.traces,
        texts: keys.map((key) => {
            const article = inForce(key);
            return text({
                key,
                title: `Article ${articleName(key)}`,
                path: [
                    capital(dossier.lawArticles[0]?.code ?? ""),
                    // A new article is next to the ones that it is named after.
                    ...((article ?? neighbor(dossier, key))?.path ?? []),
                ],
                url: article ? legifrance(article.id) : null,
                before: state(oldLaw, key),
                after: state(newLaw, key),
                traces:
                    newLaw.articles.find((a) => a.key === key)?.traces ?? [],
            });
        }),
    };
};

/** The amendments passed on the version before that changed each article of law. */
export const contributions = (
    dossier: Dossier,
    versionId: string,
): Map<string, Amendment[]> => {
    const index = dossier.versions.findIndex((v) => v.id === versionId);
    const result = new Map<string, Amendment[]>();
    for (const version of dossier.versions.slice(0, Math.max(index, 0)))
        for (const amendment of dossier.amendments) {
            if (
                amendment.versionId !== version.id ||
                amendment.fate !== "Adopté"
            )
                continue;
            const without = { versionId: version.id, amendmentIds: [] };
            const { texts } = compare(dossier, "loi", without, {
                versionId: version.id,
                amendmentIds: [amendment.id],
            });
            for (const { key, changed } of texts)
                if (changed)
                    result.set(key, [...(result.get(key) ?? []), amendment]);
        }
    return result;
};
