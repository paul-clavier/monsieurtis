import type { Instruction } from "./instructions.ts";
import { splitMarker } from "./instructions.ts";
import { tidy } from "./text.ts";

/**
 * A paragraph being edited. Instructions count the paragraphs of the text as
 * it was before all of them, so removed ones stay, and added ones don't count.
 */
export interface Line {
    text: string;
    number: number | null;
    origin: boolean;
    removed: boolean;
}

export type Outcome =
    | { status: "applied" }
    | { status: "uncertain"; reason: string }
    | { status: "failed"; reason: string };

const applied: Outcome = { status: "applied" };
const failed = (reason: string): Outcome => ({ status: "failed", reason });

export const toLines = (
    paragraphs: { text: string; number?: number | null }[],
): Line[] =>
    paragraphs.map(({ text, number = null }) => ({
        text,
        number,
        origin: true,
        removed: false,
    }));

interface Scope {
    lines: Line[];
    /** Set when the scope is a part of its only line. */
    span?: [number, number];
}

const ORDINALS: Record<string, number> = {
    premier: 0,
    première: 0,
    second: 1,
    seconde: 1,
    deuxième: 1,
    troisième: 2,
    quatrième: 3,
    cinquième: 4,
    sixième: 5,
    septième: 6,
    huitième: 7,
    neuvième: 8,
    dixième: 9,
    "avant-dernier": -2,
    "avant-dernière": -2,
    dernier: -1,
    dernière: -1,
};
const ORDINAL = Object.keys(ORDINALS)
    .sort((a, b) => b.length - a.length)
    .join("|");
const COUNTS: Record<string, number> = {
    deux: 2,
    trois: 3,
    quatre: 4,
    cinq: 5,
};

const pick = <T>(items: T[], ordinal: string): T | undefined =>
    items.at(ORDINALS[ordinal.toLowerCase()]!);

const pickMany = <T>(items: T[], count: string, last: boolean): T[] => {
    const size = COUNTS[count.toLowerCase()];
    return last ? items.slice(-size!) : items.slice(0, size);
};

const sentences = (text: string): [number, number][] => {
    const spans: [number, number][] = [];
    let start = 0;
    // "L. 3262-1" and "Art. L" don't end a sentence.
    for (const gap of text.matchAll(
        /(?<=[^\sA-Z][.!?])(?<!\bArt\.)\s+(?=[A-ZÀ-Ý«])/g,
    )) {
        spans.push([start, gap.index]);
        start = gap.index + gap[0].length;
    }
    return [...spans, [start, text.length]];
};

const markerOf = (line: string): { level: number; label: string }[] => {
    const markers: { level: number; label: string }[] = [];
    let rest = line.replace(/^«\s*/, "");
    for (;;) {
        const { level, body } = splitMarker(rest);
        if (!level || body === rest) return markers;
        const label = rest.slice(0, rest.length - body.length);
        markers.push({
            level,
            label: label
                .replace(/ ?\(nouveau\)/, "")
                .replace(/[.\s)–-]+$/, "")
                .trim(),
        });
        rest = body;
    }
};

/** The paragraphs of "II", "2°" or "a", up to the next one of the same rank. */
const section = (lines: Line[], label: string): Line[] | null => {
    const level = markerOf(
        `${label}${/°/.test(label) ? " " : /^[a-z]/.test(label) ? ") " : ". – "}`,
    ).at(0)?.level;
    if (!level) return null;
    const start = lines.findIndex((line) =>
        markerOf(line.text).some((m) => m.level === level && m.label === label),
    );
    if (start < 0) return null;
    const end = lines.findIndex(
        (line, i) =>
            i > start && markerOf(line.text).some((m) => m.level <= level),
    );
    return lines.slice(start, end < 0 ? undefined : end);
};

const firstMatch = (texts: string[], pattern: RegExp) => {
    for (const text of texts) {
        const match = pattern.exec(text);
        if (match) return match;
    }
    return null;
};

const locate = (
    all: Line[],
    { text, parents }: Instruction,
    bill: boolean,
): Scope | string => {
    let lines = all.filter((line) => line.origin);
    // "… in its wording resulting from 2° of I" names a place in the bill.
    const chain = [text, ...parents].map((part) =>
        part.replace(/dans sa rédaction résultant [^,]*,/, ""),
    );

    const numbered = firstMatch(
        chain,
        /alinéas? (\d+)(?: (à|et) (?:l’alinéa )?(\d+))?/i,
    );
    if (numbered) {
        const from = Number(numbered[1]);
        const to = Number(numbered[3] ?? from);
        lines = lines.filter(
            ({ number }) =>
                number !== null &&
                (numbered[2] === "et"
                    ? number === from || number === to
                    : number >= from && number <= to),
        );
        if (!lines.length) return `l’alinéa ${from} n’existe pas`;
    } else {
        for (const pattern of bill
            ? []
            : [
                  /\b(?:du|au|le|même) ([IVX]+(?: (?:bis|ter|quater|[A-Z]))?)(?=[\s,;:]|$)/i,
                  /\b(?:du|au|le|même) (\d+°(?: (?:bis|ter|quater|[A-Z]))?)(?=[\s,;:]|$)/i,
                  /\b(?:du|au|le|même) ([a-z])\)?(?=[\s,;:]|$)/i,
              ]) {
            const match = firstMatch(chain, pattern);
            if (!match) continue;
            const found = section(lines, match[1]!);
            if (!found) return `le ${match[1]} est introuvable dans l’article`;
            lines = found;
        }
        const group = firstMatch(
            chain,
            /\b(deux|trois|quatre|cinq) (premiers|derniers) alinéas/i,
        );
        const one = firstMatch(
            chain,
            new RegExp(`(?<![\\p{L}-])(${ORDINAL}) alinéa(?!s)`, "iu"),
        );
        if (group)
            lines = pickMany(lines, group[1]!, /derniers/i.test(group[2]!));
        else if (one) {
            const line = pick(lines, one[1]!);
            if (!line) return `il n’y a pas de ${one[1]} alinéa`;
            lines = [line];
        }
    }

    const many = firstMatch(
        chain,
        /\b(deux|trois|quatre) (premières|dernières) phrases/i,
    );
    const one = firstMatch(
        chain,
        new RegExp(`(?<![\\p{L}-])(${ORDINAL}) phrase(?!s)`, "iu"),
    );
    if (!many && !one) return { lines };
    if (lines.length !== 1)
        return "la phrase visée peut être dans plusieurs alinéas";
    const spans = sentences(lines[0]!.text);
    const chosen = many
        ? pickMany(spans, many[1]!, /dernières/i.test(many[2]!))
        : [pick(spans, one![1]!)].filter((span) => span !== undefined);
    if (!chosen.length) return "la phrase visée n’existe pas";
    return { lines, span: [chosen[0]![0], chosen[chosen.length - 1]![1]] };
};

interface Occurrence {
    line: Line;
    start: number;
    end: number;
}

const occurrences = ({ lines, span }: Scope, words: string): Occurrence[] => {
    const isWord = (char?: string) => !!char && /[\p{L}\d]/u.test(char);
    const body = words
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\s*[“”"]\s*/g, '\\s*[“”"]\\s*')
        .replace(/ /g, "\\s+");
    const pattern = new RegExp(
        `${isWord(words[0]) ? "(?<![\\p{L}\\d])" : ""}${body}${isWord(words.at(-1)) ? "(?![\\p{L}\\d])" : ""}`,
        "gu",
    );
    return lines
        .filter((line) => !line.removed)
        .flatMap((line) =>
            [...line.text.matchAll(pattern)]
                .map((m) => ({
                    line,
                    start: m.index,
                    end: m.index + m[0].length,
                }))
                .filter(
                    ({ start, end }) =>
                        !span || (start >= span[0] && end <= span[1]),
                ),
        );
};

const splice = (line: Line, start: number, end: number, text: string) => {
    // "restaurateur|, d'hôtelier" replaced by "ou d'hôtelier" needs its space back.
    const glued =
        end > start &&
        /[\p{L}\d]$/u.test(line.text.slice(0, start)) &&
        /^[\p{L}\d]/u.test(text);
    line.text = tidy(
        line.text.slice(0, start) +
            (glued ? " " : "") +
            text +
            line.text.slice(end),
    )
        .replace(/ ([,.])(?=[\s»]|$)/g, "$1")
        .replace(/’ /g, "’");
};

/** Finds the one place meant, or says why it can't. */
const findOne = (
    scope: Scope,
    words: string,
    text: string,
): { found: Occurrence[]; outcome: Outcome } => {
    let found = occurrences(scope, words);
    let outcome: Outcome = applied;
    if (!found.length && /^[’“”"]\s*,/.test(words)) {
        found = occurrences(scope, words.slice(1).trim());
        outcome = {
            status: "uncertain",
            reason: "une coquille du texte officiel a été ignorée",
        };
    }
    if (!found.length)
        return {
            found,
            outcome: failed(`« ${words} » est introuvable à l’endroit indiqué`),
        };
    if (
        /(?:deux|trois|quatre) fois|toutes les occurrences|chaque occurrence/i.test(
            text,
        )
    )
        return { found, outcome };
    const nth = new RegExp(`(${ORDINAL}) occurrence`, "i").exec(text);
    if (nth) {
        const one = pick(found, nth[1]!);
        return one
            ? { found: [one], outcome }
            : {
                  found: [],
                  outcome: failed(
                      `pas de ${nth[1]} occurrence de « ${words} »`,
                  ),
              };
    }
    if (/(?:à|À) la fin/.test(text))
        return { found: [found[found.length - 1]!], outcome };
    if (found.length > 1)
        return {
            found: [found[0]!],
            outcome: {
                status: "uncertain",
                reason: `« ${words} » apparaît ${found.length} fois, la première a été retenue`,
            },
        };
    return { found, outcome };
};

const GIVES_ORDERS =
    /(?:est|sont) (?:ainsi )?(?:supprimé|remplacé|inséré|ajouté|complété|abrogé|modifié|rédigé)/;

/**
 * In a bill, the paragraphs meant for the law are in quotes. An amendment often
 * drops these, being itself a quote: they are what follows "ainsi rédigé :".
 */
export const newLines = (texts: string[], quoted: boolean): Line[] => {
    let announced = false;
    return texts.map((text) => {
        if (announced && splitMarker(text).level > 0 && GIVES_ORDERS.test(text))
            announced = false;
        const inQuotes = quoted || announced;
        if (/ainsi rédigée?s? ?:$/.test(text)) announced = true;
        return {
            text: inQuotes ? `« ${text.replace(/^«\s*/, "")}` : text,
            number: null,
            origin: false,
            removed: false,
        };
    });
};

const insertAround = (
    all: Line[],
    scope: Line[],
    after: boolean,
    added: Line[],
) => {
    if (!after) return void all.splice(all.indexOf(scope[0]!), 0, ...added);
    let at = all.indexOf(scope[scope.length - 1]!) + 1;
    while (all[at] && !all[at]!.origin) at++;
    all.splice(at, 0, ...added);
};

/** What is next to a quoted paragraph is quoted too, but not a whole new article. */
const isQuoted = (scope: Line[], text: string) =>
    !/cet article/i.test(text) &&
    /^«/.test(scope[scope.length - 1]?.text ?? "");

/** Applies one instruction to a text, in place. Leaves it as it is on failure. */
export const applyInstruction = (
    all: Line[],
    instruction: Instruction,
    { bill }: { bill: boolean },
): Outcome => {
    const { text, quotes, payload } = instruction;
    const scope = locate(all, instruction, bill);
    if (typeof scope === "string") return failed(scope);
    const { lines, span } = scope;
    if (!lines.length) return failed("le passage visé est vide");
    const context = [text, ...instruction.parents].join(" ");
    const ids = [...text.matchAll(/⟦(\d+)⟧/g)].map(
        ([, n]) => quotes[Number(n)]!,
    );
    const added = payload.length ? payload : ids.slice(-1);
    const live = lines.filter((line) => !line.removed);
    if (!live.length) return failed("le passage visé est déjà supprimé");
    const last = live[live.length - 1];

    const tail =
        /(?:après|Après|à partir|À compter).*?⟦0⟧.*(?:la )?fin (?:de|du|est)/.exec(
            text,
        );
    if (tail) {
        const { found, outcome } = findOne(
            scope,
            ids[0]!,
            text.replace(/la fin/g, ""),
        );
        if (!found.length) return outcome;
        const { line, end } = found[0]!;
        const stop = span?.[1] ?? line.text.length;
        const rest = /supprim/i.test(text) ? "." : ` ${added[0]}`;
        splice(line, end, stop, rest);
        return outcome;
    }

    const replaces =
        /⟦0⟧.*remplac.*par.*⟦1⟧/.test(text) ||
        /(?:substituer|remplacer).*⟦0⟧.*⟦1⟧/i.test(text);
    if (replaces) {
        if (/respectivement/.test(text) && ids.length % 2 === 0) {
            const half = ids.length / 2;
            const pairs = ids.slice(0, half).map((words, i) => ({
                ...findOne(scope, words, context),
                by: ids[half + i],
            }));
            const missing = pairs.find(({ found }) => !found.length);
            if (missing) return missing.outcome;
            // From the end, so that a replacement doesn't move the next one.
            pairs
                .flatMap(({ found, by }) =>
                    found.map((place) => ({ ...place, by })),
                )
                .sort((a, b) => b.start - a.start)
                .forEach(({ line, start, end, by }) =>
                    splice(line, start, end, by!),
                );
            return (
                pairs.find((p) => p.outcome.status !== "applied")?.outcome ??
                applied
            );
        }
        if (ids.length !== 2)
            return failed("plusieurs remplacements dans une même phrase");
        const { found, outcome } = findOne(scope, ids[0]!, context);
        for (const { line, start, end } of found.reverse())
            splice(line, start, end, ids[1]!);
        return outcome;
    }

    const beside = /\b(après|avant) [^⟦]*⟦0⟧.*(?:insér|ajout).*⟦1⟧/i.exec(text);
    if (beside && !/après l’alinéa/i.test(beside[0])) {
        const { found, outcome } = findOne(scope, ids[0]!, context);
        for (const { line, start, end } of found.reverse())
            if (/après/i.test(beside[1]!))
                splice(
                    line,
                    end,
                    end,
                    `${/^[,.;)]/.test(ids[1]!) ? "" : " "}${ids[1]}`,
                );
            else splice(line, start, start, `${ids[1]} `);
        return outcome;
    }

    if (/supprim/i.test(text) && ids.length && !payload.length) {
        let result: Outcome = applied;
        for (const words of ids) {
            const { found, outcome } = findOne(scope, words, context);
            for (const { line, start, end } of found.reverse())
                splice(line, start, end, "");
            if (outcome.status !== "applied") result = outcome;
        }
        return result;
    }

    const adds = /complét|ajout|insér|insèr/i.test(text);
    if (adds && added.length) {
        const start = span?.[0] ?? 0;
        const stop = span?.[1] ?? last!.text.length;
        if (
            /(?:au|Au) début/.test(text) &&
            !/alinéas? (?:ainsi|suivant)/.test(text)
        ) {
            const at = span
                ? start
                : (/^«\s*/.exec(live[0]!.text)?.[0].length ?? 0);
            splice(live[0]!, at, at, `${added[0]} `);
            return applied;
        }
        if (
            /(?:une|deux|trois|la|les(?: \S+)?) phrases? (?:ainsi|suivante)/.test(
                text,
            )
        ) {
            const closing = span
                ? 0
                : (/(?:\s*»(?:\s*[;.])?)+\s*$/.exec(last!.text)?.[0].length ??
                  0);
            const before = /avant la/i.test(text);
            splice(
                last!,
                before ? start : stop - closing,
                before ? start : stop - closing,
                before ? `${added.join(" ")} ` : ` ${added.join(" ")}`,
            );
            return applied;
        }
        if (
            /(?:alinéas?|paragraphes?|[IVX]+|\d+°(?: \S+)?|[a-z]) (?:\S+ )?(?:ainsi rédigée?s?|suivante?s?)/.test(
                text,
            ) ||
            payload.length
        ) {
            insertAround(
                all,
                lines,
                !/^\s*avant|, avant/i.test(text),
                newLines(added, bill && isQuoted(live, text)),
            );
            return applied;
        }
        if (
            /(?:mots?|signes?|mention|références?|taux|nombre|année)/.test(text)
        ) {
            const closing =
                /(?:\s*[.;:»])*\s*$/.exec(last!.text.slice(0, stop))?.[0]
                    .length ?? 0;
            const words = added[added.length - 1];
            splice(
                last!,
                stop - closing,
                stop - closing,
                `${/^[,.;)]/.test(words!) ? "" : " "}${words}`,
            );
            return applied;
        }
        return failed("cet ajout n’est pas compris");
    }

    const rewrites =
        /ainsi rédig|rédiger ainsi/i.test(text) ||
        /substituer.*(?:alinéas?|paragraphes?|phrases?).*suivante?s?/i.test(
            text,
        ) ||
        /remplacée?s? par.*alinéas?.*ainsi/i.test(text);
    if (rewrites && added.length) {
        if (span) {
            splice(last!, span[0], span[1], added.join(" "));
            return applied;
        }
        const replacement = newLines(added, bill && isQuoted(live, text));
        live[0]!.text = replacement[0]!.text;
        for (const line of live.slice(1)) line.removed = true;
        all.splice(all.indexOf(live[0]!) + 1, 0, ...replacement.slice(1));
        return applied;
    }

    if (/supprim|abrog/i.test(text)) {
        if (span) splice(last!, span[0], span[1], "");
        else for (const line of lines) line.removed = true;
        return applied;
    }
    return failed("cette instruction n’est pas comprise");
};
