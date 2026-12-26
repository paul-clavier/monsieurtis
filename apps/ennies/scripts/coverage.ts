/**
 * How well the engine reads the real texts of public/data. The best judge is the
 * law itself: once a bill is promulgated, LEGI has each article as it was changed.
 */
import { readFile } from "node:fs/promises";
import { amendLaw } from "../src/domain/amend-law.ts";
import type { Dossier, DossierSummary } from "../src/domain/dossier.entity.ts";
import { openLegi } from "./lib/legi.ts";

const load = async <T>(name: string): Promise<T> =>
    JSON.parse(await readFile(`public/data/${name}.json`, "utf8")) as T;
const verbose = process.argv.includes("-v");
const percent = (part: number, all: number) =>
    `${part}/${all} (${((100 * part) / (all || 1)).toFixed(1)} %)`;
/** LEGI has no accent on capitals, and gives the bill its number once it is a law. */
const words = (alineas: string[]) =>
    alineas
        .join(" ")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/œ/g, "oe")
        .toLowerCase()
        .replace(
            /loi (organique )?n° ?(?:[\d-]+ )?du (?:\d+(?:er)? \p{L}+ \d+ )?/gu,
            "loi ",
        )
        .replace(/[^\p{L}\d]+/gu, " ")
        .trim();

const { bills } = await load<{ bills: DossierSummary[] }>("index");
const legi = await openLegi();
const instructions = { applied: 0, uncertain: 0, failed: 0 };
const reasons = new Map<string, number>();
const official = { same: 0, silent: 0, warned: 0, unknown: 0 };
let readable = 0;
let clean = 0;
for (const { id } of bills) {
    const bill = await load<Dossier>(`${id}/bill`);
    const last = bill.versions.at(-1);
    if (!last) continue;
    readable++;
    const { articles, missed } = amendLaw(bill.lawArticles, last.articles);
    const traces = [...articles.flatMap((a) => a.traces), ...missed];
    for (const { outcome, instruction } of traces) {
        instructions[outcome.status]++;
        if (outcome.status !== "failed") continue;
        const reason = outcome.reason
            .replace(/«.*»/, "« … »")
            .replace(/article .*? introuvable : .*/, "article introuvable")
            .replace(/\b(le|l’alinéa) [\dIVXa-z°]+( (?:bis|ter))? /, "$1 N ");
        reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
        if (verbose)
            console.log(
                `${id}\t${outcome.reason.slice(0, 120)}\t${instruction.slice(0, 200)}`,
            );
    }
    if (traces.every((t) => t.outcome.status === "applied")) clean++;

    if (!bill.enacted) continue;
    for (const { key, after, traces: mine } of articles) {
        // Another law can have changed it since: any later version will do.
        const later = (await legi.find(key)).filter(
            (v) => v.since > bill.lawDate && v.since < "2030",
        );
        const next = later[0];
        if (!next || !after) {
            official.unknown++;
            continue;
        }
        if (later.some((v) => words(v.alineas) === words(after)))
            official.same++;
        else if (mine.some((t) => t.outcome.status !== "applied"))
            official.warned++;
        else {
            official.silent++;
            if (verbose)
                console.log(
                    `DIFF ${id} ${key} ${next.since}\n  ours: ${words(after).slice(0, 300)}\n  law:  ${words(next.alineas).slice(0, 300)}`,
                );
        }
    }
}
const all = instructions.applied + instructions.uncertain + instructions.failed;
console.log(
    `Bills with a text: ${readable} of ${bills.length}, fully applied: ${percent(clean, readable)}`,
);
console.log(
    `Instructions applied: ${percent(instructions.applied, all)}, with a doubt: ${instructions.uncertain}, failed: ${instructions.failed}`,
);
const known = official.same + official.silent + official.warned;
console.log(
    `Against the law as published, ${known} articles: same ${percent(official.same, known)}, different with a warning ${official.warned}, different without one ${percent(official.silent, known)} (${official.unknown} can't be compared)`,
);
for (const [reason, n] of [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 14))
    console.log(`${String(n).padStart(6)}  ${reason}`);
