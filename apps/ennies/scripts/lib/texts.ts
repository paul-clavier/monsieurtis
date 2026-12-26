import type { BillArticle } from "../../src/domain/dossier.entity.ts";
import { tidy } from "../../src/domain/text.ts";
import { cached, get } from "./net.ts";
import { AN } from "./raw.ts";

const NAMED: Record<string, string> = {
    nbsp: " ",
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "’",
    laquo: "«",
    raquo: "»",
    rsquo: "’",
    ndash: "–",
    mdash: "—",
    hellip: "…",
    eacute: "é",
    egrave: "è",
    ecirc: "ê",
    agrave: "à",
    acirc: "â",
    ccedil: "ç",
    ocirc: "ô",
    icirc: "î",
    iuml: "ï",
    ucirc: "û",
    ugrave: "ù",
    euml: "ë",
    oelig: "œ",
    Eacute: "É",
    Egrave: "È",
    Agrave: "À",
    Ccedil: "Ç",
    Ecirc: "Ê",
    OElig: "Œ",
    lsquo: "‘",
    ldquo: "“",
    rdquo: "”",
    deg: "°",
    euro: "€",
    sup2: "²",
    sup3: "³",
    times: "×",
    middot: "·",
    thinsp: " ",
    ensp: " ",
    emsp: " ",
    shy: "",
    frac12: "½",
    le: "≤",
    ge: "≥",
    minus: "−",
    sect: "§",
    permil: "‰",
};
const decode = (html: string) =>
    html.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, name: string) => {
        if (/^#x/i.test(name))
            return String.fromCodePoint(parseInt(name.slice(2), 16));
        if (name.startsWith("#"))
            return String.fromCodePoint(Number(name.slice(1)));
        return NAMED[name] ?? entity;
    });
export const plain = (html: string) =>
    tidy(
        decode(
            decode(html.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "")),
        ),
    );
export const paragraphs = (html: string) =>
    (html.match(/<p[\s>][\s\S]*?<\/p>/g) ?? [html]).map(plain).filter(Boolean);

/** `same`: an article that is not printed again, as it did not change. */
export type PrintedArticle = BillArticle & { same?: boolean };

const parseBill = (html: string): PrintedArticle[] => {
    const articles: PrintedArticle[] = [];
    for (const [, name = "", body = ""] of html.matchAll(
        /<p(?: class="(?:assnat)?([^"]*)")?[^>]*>([\s\S]*?)<\/p>/g,
    )) {
        const text = plain(body);
        if (!text) continue;
        if (/ArticleNum/i.test(name)) {
            const article = articles.at(-1);
            // "(Conforme)": both chambers agree, and the text is not printed again.
            if (/^\(/.test(text)) {
                if (article) article.same = /conforme/i.test(text);
            } else if (/^Articles? /.test(text))
                articles.push({ title: text, alineas: [] });
        } else if (/LoiTexte/i.test(name)) {
            // A numbered alinéa carries its number as an image in the margin.
            const article = articles.at(-1);
            if (!article) continue;
            const last = article.alineas.filter((a) => a.number).length;
            article.alineas.push({
                number: body.includes("<img") ? last + 1 : null,
                text,
            });
        }
    }
    for (const { alineas } of articles)
        if (alineas.length === 1) alineas[0]!.number ??= 1;
    return articles;
};

const LOOSE_HEADING =
    /^article (liminaire|unique|premier|\d+(?:er)?(?: (?:bis|ter|quater|quinquies|sexies|septies|octies|nonies|decies|[A-Z]{1,3}))*)(?: \([^)]*\))?(?: ?:.*)?$/i;

/** For what doesn't come from the usual template: old bills, and those on finances. */
const parseLoosely = (html: string): PrintedArticle[] => {
    const articles: PrintedArticle[] = [];
    let open = false;
    for (const [, tag, name = "", body = ""] of html.matchAll(
        /<(p|li|h[1-6])(?: class="(?:assnat)?([^"]*)")?[^>]*>([\s\S]*?)<\/\1>/g,
    )) {
        if (/TOC/.test(name)) continue;
        const text = plain(body);
        if (!text || /^– \d+ –$/.test(text)) continue;
        const heading = LOOSE_HEADING.exec(text);
        if (heading) {
            open = true;
            const number = heading[1]!
                .replace(/^premier$/i, "1er")
                .replace(/^1$/, "1er");
            articles.push({ title: `Article ${number}`, alineas: [] });
        } else if (/^(?:Exposé des motifs|Délibéré en séance)/i.test(text))
            open = false;
        else if (
            open &&
            text !== "(Supprimé)" &&
            (tag === "li" || !/^FAR|^FPF/.test(name))
        )
            articles.at(-1)!.alineas.push({
                number: articles.at(-1)!.alineas.length + 1,
                text,
            });
    }
    return articles;
};

const readBill = async (
    id: string,
    days?: number,
): Promise<PrintedArticle[] | null> => {
    const html = await cached(
        `texts/${id}.html`,
        async () => {
            const page = await get(`${AN}/opendata/${id}.html`);
            // The numbers in the margin are pictures: nine tenths of the page.
            return (
                page &&
                Buffer.from(
                    page
                        .toString("utf8")
                        .replace(/src="data:[^"]*"/g, 'src=""'),
                )
            );
        },
        days,
    );
    if (!html) return null;
    const text = html.toString("utf8");
    const articles = parseBill(text);
    return articles.length ? articles : parseLoosely(text);
};

/**
 * Null if the Assemblée doesn't publish it. A printed text doesn't change, but
 * one that has no article yet is asked for again: it often comes days later.
 */
export const fetchBill = async (
    id: string,
): Promise<PrintedArticle[] | null> => {
    const articles = await readBill(id);
    return articles?.length ? articles : readBill(id, 0.5);
};
