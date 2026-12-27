import type { BillArticle, FullAmendment } from "./dossier.entity.ts";
import type { Outcome } from "./edit.ts";
import { applyInstruction, newLines, toLines } from "./edit.ts";
import { parseInstructions } from "./instructions.ts";

export interface Trace {
    /** The article of the bill, or the amendment, that gives the instruction. */
    from: string;
    instruction: string;
    outcome: Outcome;
}

const titleKey = (title: string) =>
    title
        .toLowerCase()
        .replace(/\(.*?\)/g, "")
        .replace("premier", "1er")
        .trim();

/** The bill as it would read with these amendments, all counted from its original paragraphs. */
export const amendBill = (
    articles: BillArticle[],
    amendments: FullAmendment[],
): { articles: BillArticle[]; traces: Trace[] } => {
    const traces: Trace[] = [];
    const drafts = articles.map(({ title, alineas }) => ({
        title,
        key: titleKey(title),
        lines: toLines(alineas),
    }));
    for (const amendment of amendments) {
        const from = `Amendement ${amendment.number}`;
        const index = drafts.findIndex(
            (d) => d.key === titleKey(amendment.articleTitle),
        );
        const fail = (reason: string) =>
            traces.push({
                from,
                instruction: amendment.dispositif.join(" "),
                outcome: { status: "failed", reason },
            });
        if (!amendment.dispositif.length) {
            fail("le texte de cet amendement n’est pas publié");
        } else if (amendment.amends) {
            fail(
                "ce sous-amendement modifie un autre amendement, pas le projet lui-même",
            );
        } else if (index < 0) {
            fail(
                `« ${amendment.articleTitle} » est introuvable dans cette version`,
            );
        } else if (amendment.position !== "in") {
            const title = `Article additionnel (${amendment.number})`;
            drafts.splice(index + (amendment.position === "after" ? 1 : 0), 0, {
                title,
                key: title,
                lines: newLines(amendment.dispositif, false),
            });
            traces.push({
                from,
                instruction: title,
                outcome: { status: "applied" },
            });
        } else {
            let alinea = "";
            let previous: string | null = null;
            let previousQuotes: string[] = [];
            for (const instruction of parseInstructions(amendment.dispositif)) {
                let current = instruction;
                // "La seconde phrase du même alinéa."
                const place = [current.text, ...current.parents].join(" ");
                if (/alinéas? \d/.test(place))
                    alinea = /alinéas? \d+/.exec(place)![0];
                else if (/(?:même|dudit|ledit|cet) alinéa/i.test(place))
                    current = {
                        ...current,
                        text: `${current.text} (${alinea})`,
                    };
                // "Procéder à la même substitution à l'alinéa 7."
                if (
                    /même (?:substitution|suppression|insertion|modification)/i.test(
                        current.text,
                    ) &&
                    previous
                )
                    current = {
                        ...current,
                        text: `${current.text} ${previous.replace(/alinéas? \d+(?: (?:à|et) \d+)?/gi, "")}`,
                        quotes: previousQuotes,
                    };
                else {
                    previous = current.text;
                    previousQuotes = current.quotes;
                }
                traces.push({
                    from,
                    instruction: instruction.source,
                    outcome: applyInstruction(drafts[index]!.lines, current, {
                        bill: true,
                    }),
                });
            }
        }
    }
    return {
        traces,
        articles: drafts.map(({ title, lines }) => ({
            title,
            alineas: lines
                .filter((line) => !line.removed)
                .map(({ number, text }) => ({ number, text })),
        })),
    };
};
