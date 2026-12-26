import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { amendBill } from "./amend-bill.ts";
import { amendLaw } from "./amend-law.ts";
import {
    diffParagraphs,
    diffWords,
    foldLines,
    toLines as toDiffLines,
} from "./diff.ts";
import type {
    Amendment,
    BillArticle,
    Dossier,
    LawArticle,
} from "./dossier.entity.ts";
import { tidy } from "./text.ts";

const article = (title: string, ...texts: string[]): BillArticle => ({
    title,
    alineas: texts.map((text, i) => ({ number: i + 1, text: tidy(text) })),
});
const law = (number: string, ...alineas: string[]): LawArticle => ({
    id: number,
    code: "code du travail",
    number,
    since: "2020-01-01",
    path: [],
    alineas: alineas.map(tidy),
});
const amendment = (
    dispositif: string[],
    over: Partial<Amendment> = {},
): Amendment => ({
    id: "A1",
    versionId: "V1",
    number: "1",
    corrections: 0,
    amends: null,
    stage: "seance",
    articleTitle: "Article 1er",
    position: "in",
    authorId: null,
    groupId: null,
    author: "",
    cosigners: 0,
    voteId: null,
    fate: "",
    date: "",
    summary: [],
    url: "",
    dispositif: dispositif.map(tidy),
    ...over,
});
const texts = (articles: BillArticle[], index = 0) =>
    articles[index]?.alineas.map((a) => a.text);

describe("amendBill", () => {
    const bill = [
        article(
            "Article 1er",
            "L’article L. 1 est ainsi modifié :",
            "« Art. L. 1. – Le plafond peut être fixé. Dans ce cas, il est annuel.",
            "« Il est public. »",
        ),
    ];

    it("reads words quoted on the next line", () => {
        const { articles, traces } = amendBill(bill, [
            amendment([
                "À la première phrase de l'alinéa 2, substituer aux mots :",
                "« peut être »",
                "le mot :",
                "« est ».",
            ]),
        ]);
        expect(traces.map((t) => t.outcome.status)).toEqual(["applied"]);
        expect(texts(articles)?.[1]).toBe(
            "« Art. L. 1. – Le plafond est fixé. Dans ce cas, il est annuel.",
        );
    });

    it("counts every paragraph from the original text", () => {
        const { articles } = amendBill(bill, [
            amendment(["Supprimer l’alinéa 2."]),
            amendment([
                "Après l’alinéa 3, insérer l’alinéa suivant :",
                "« Il est révisé. »",
            ]),
        ]);
        expect(texts(articles)).toEqual([
            "L’article L. 1 est ainsi modifié :",
            "« Il est public. »",
            "« Il est révisé.",
        ]);
    });

    it("removes the article, or adds one after it", () => {
        expect(
            texts(
                amendBill(bill, [amendment(["Supprimer cet article."])])
                    .articles,
            ),
        ).toEqual([]);
        const { articles } = amendBill(bill, [
            amendment(["Un rapport est remis."], { position: "after" }),
        ]);
        expect(articles.map((a) => a.title)).toEqual([
            "Article 1er",
            "Article additionnel (1)",
        ]);
    });

    it("keeps apart the words for the law in what it adds", () => {
        const { articles } = amendBill(bill, [
            amendment([
                "Rédiger ainsi cet article :",
                "« L’article L. 1 est complété par un 3° ainsi rédigé :",
                "« 3° Les autres cas. »",
            ]),
        ]);
        expect(texts(articles)).toEqual([
            "L’article L. 1 est complété par un 3° ainsi rédigé :",
            "« 3° Les autres cas.",
        ]);
    });

    it("says so when the words are not there, and leaves the text alone", () => {
        const { articles, traces } = amendBill(bill, [
            amendment(["À l’alinéa 2, supprimer le mot : « mensuel »."]),
        ]);
        expect(traces[0]?.outcome.status).toBe("failed");
        expect(articles).toEqual(bill);
    });
});

describe("amendLaw", () => {
    it("follows nested instructions down to the sentence", () => {
        const { articles } = amendLaw(
            [
                law(
                    "L3262-2",
                    "Un compte est ouvert.",
                    "Sauf pour l'employeur.",
                    "Il est vérifié. Les émetteurs payent.",
                ),
            ],
            [
                article(
                    "Article 1er",
                    "Le code du travail est ainsi modifié :",
                    "1° L’article L. 3262-2 est ainsi modifié :",
                    "a) Le deuxième alinéa est supprimé ;",
                    "b) À la seconde phrase du dernier alinéa, les mots : « Les émetteurs » sont remplacés par les mots : « Les entreprises » ;",
                    "2° Après le même article L. 3262-2, il est inséré un article L. 3262-2-1 ainsi rédigé :",
                    "« Art. L. 3262-2-1. – Nouveau texte. »",
                ),
            ],
        );
        expect(articles.map((a) => [a.key, a.after])).toEqual([
            [
                "L3262-2",
                [
                    "Un compte est ouvert.",
                    "Il est vérifié. Les entreprises payent.",
                ],
            ],
            ["L3262-2-1", ["Nouveau texte."]],
        ]);
    });

    it("goes on after an article that was dropped, whose quote never closes", () => {
        const { articles } = amendLaw(
            [law("L1", "Une règle."), law("L1-1", "Autre règle.")],
            [
                article(
                    "Article 1er",
                    "I. – Le code du travail est ainsi modifié :",
                    "1° Après l’article L. 1, sont insérés deux articles ainsi rédigés :",
                    "« Art. L. 1-2 A (nouveau). – Texte.",
                    "« Art. L. 1-3. – (Supprimé)",
                    "2° L’article L. 1-1 est abrogé.",
                ),
            ],
        );
        expect(articles.map((a) => [a.key, a.after])).toEqual([
            ["L1-1", null],
            ["L1-2A", ["Texte."]],
        ]);
    });

    it("adds a sentence and a paragraph", () => {
        const { articles } = amendLaw(
            [law("L1", "Une règle."), law("L2", "Une autre.")],
            [
                article(
                    "Article 1er",
                    "Le premier alinéa de l’article L. 1 du code du travail est complété par une phrase ainsi rédigée : « Elle est simple. »",
                ),
                article(
                    "Article 2",
                    "L’article L. 2 du code du travail est complété par un alinéa ainsi rédigé :",
                    "« Et claire. »",
                ),
            ],
        );
        expect(articles.map((a) => a.after)).toEqual([
            ["Une règle. Elle est simple."],
            ["Une autre.", "Et claire."],
        ]);
    });

    it("doesn't change an article of another code that has the same number", () => {
        const { articles, missed } = amendLaw(
            [law("L1", "Une règle.")],
            [
                article(
                    "Article 1er",
                    "L’article L. 1 du code de la route est abrogé.",
                ),
            ],
        );
        expect(articles).toEqual([]);
        expect(missed).toHaveLength(1);
    });

    it("keeps apart what changes no article", () => {
        const { standalone, missed } = amendLaw(
            [law("L1", "Une règle.")],
            [
                article(
                    "Article 3",
                    "La présente loi entre en vigueur le 1er janvier 2028.",
                ),
            ],
        );
        expect([standalone.length, missed.length]).toEqual([1, 0]);
    });
});

describe("diff", () => {
    it("gives back both texts", () => {
        const before =
            "La durée ne peut être supérieure à cinq ans, sauf décret.";
        const after =
            "La durée ne peut excéder dix ans, sauf décret contraire.";
        const pieces = diffWords(before, after);
        const side = (hidden: string) =>
            pieces
                .filter((p) => p.kind !== hidden)
                .map((p) => p.text)
                .join("");
        expect([side("added"), side("removed")]).toEqual([before, after]);
    });

    it("pairs the paragraphs that match", () => {
        const rows = diffParagraphs(
            ["Un premier texte.", "Le reste."],
            ["Un ajout ici même.", "Un premier texte modifié.", "Le reste."],
        );
        expect(rows.map((r) => [r.before, r.after])).toEqual([
            [null, "Un ajout ici même."],
            ["Un premier texte.", "Un premier texte modifié."],
            ["Le reste.", "Le reste."],
        ]);
    });
});

describe("git lines", () => {
    it("numbers both sides, and folds what is far from a change", () => {
        const before = ["Un.", "Deux.", "Trois.", "Quatre texte ici."];
        const after = ["Un.", "Deux.", "Trois.", "Quatre texte là."];
        const blocks = foldLines(toDiffLines(diffParagraphs(before, after)));
        expect(
            blocks.map((b) => [
                b.kind,
                b.lines.map((l) => [l.kind, l.oldNumber, l.newNumber]),
            ]),
        ).toEqual([
            [
                "fold",
                [
                    ["same", 1, 1],
                    ["same", 2, 2],
                ],
            ],
            ["row", [["same", 3, 3]]],
            [
                "row",
                [
                    ["removed", 4, null],
                    ["added", null, 4],
                ],
            ],
        ]);
    });
});

describe("a real bill", () => {
    it("gives the article as it was then published in the Journal officiel", () => {
        const dossier = JSON.parse(
            readFileSync(
                "public/data/etablissements-experimentaux.json",
                "utf8",
            ),
        ) as Dossier;
        const { articles } = amendLaw(
            dossier.lawArticles,
            dossier.versions.at(-1)!.articles,
        );
        // LEGIARTI000055008354, in force since 23 October 2026.
        expect(articles.map((a) => [a.key, a.after])).toEqual([
            [
                "L313-7",
                [
                    "Les autorisations des établissements et services à caractère expérimental mentionnés au 12° du I de l’article L. 312-1 sont accordées pour une durée déterminée, qui ne peut excéder cinq ans. Elles peuvent être renouvelées au vu des résultats positifs d’une évaluation, dans la limite d’une durée totale de dix ans. Au terme de cette période d’expérimentation et sous réserve d’une nouvelle évaluation positive, l’établissement ou le service peut être autorisé dans les mêmes conditions, pour la durée prévue au I de l’article L. 313-1.",
                ],
            ],
        ]);
    });
});
