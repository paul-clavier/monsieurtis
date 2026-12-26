/** How much of the real amendments and bills the engine applies, and how well. */
import { readFile } from "node:fs/promises";
import { amendBill } from "../src/domain/amend-bill.ts";
import { amendLaw } from "../src/domain/amend-law.ts";
import type {
    BillArticle,
    Dossier,
    DossierSummary,
} from "../src/domain/dossier.entity.ts";

const load = async <T>(name: string): Promise<T> =>
    JSON.parse(await readFile(`public/data/${name}.json`, "utf8"));
const verbose = process.argv.includes("-v");
const law = { full: 0, partial: 0 };
const total = { full: 0, uncertain: 0, partial: 0, unpublished: 0 };
for (const { id } of await load<DossierSummary[]>("index")) {
    const dossier = await load<Dossier>(id);
    console.log(`\n## ${id}`);
    for (const version of dossier.versions) {
        const { articles, missed, standalone } = amendLaw(
            dossier.lawArticles,
            version.articles,
        );
        const traces = [...articles.flatMap((a) => a.traces), ...missed];
        const bad = traces.filter((t) => t.outcome.status !== "applied");
        console.log(
            `${version.label}: ${traces.length - bad.length}/${traces.length} instructions, ${standalone.length} standalone`,
        );
        for (const t of bad)
            console.log(
                `   ${t.outcome.status} ${JSON.stringify(t.outcome)} <- ${t.instruction.slice(0, 160)}`,
            );
    }
    // An independent check: a version with its adopted amendments is the next version.
    for (const [i, version] of dossier.versions.slice(0, -1).entries()) {
        const adopted = dossier.amendments.filter(
            (a) => a.versionId === version.id && a.fate === "Adopté",
        );
        const words = (articles: BillArticle[]) =>
            articles
                .flatMap((a) =>
                    a.alineas.map((x) => x.text.replace(/\(nouveau\)/g, "")),
                )
                .join(" ")
                .split(/[\s«».;,–-]+/)
                .filter(Boolean);
        const target = words(dossier.versions[i + 1]!.articles);
        const score = (articles: BillArticle[]) => {
            const left = new Map<string, number>();
            for (const w of target) left.set(w, (left.get(w) ?? 0) + 1);
            const mine = words(articles);
            const same = mine.filter((w) => {
                const n = left.get(w) ?? 0;
                if (n) left.set(w, n - 1);
                return n > 0;
            }).length;
            return ((200 * same) / (mine.length + target.length)).toFixed(1);
        };
        const { articles } = amendBill(version.articles, adopted);
        console.log(
            `Same words as "${dossier.versions[i + 1]!.label}": ${score(version.articles)} % before, ${score(articles)} % with its ${adopted.length} adopted amendments`,
        );
    }
    for (const amendment of dossier.amendments) {
        const version = dossier.versions.find(
            (v) => v.id === amendment.versionId,
        )!;
        const { traces } = amendBill(version.articles, [amendment]);
        const kind = !amendment.dispositif.length
            ? "unpublished"
            : traces.some((t) => t.outcome.status === "failed") ||
                !traces.length
              ? "partial"
              : traces.some((t) => t.outcome.status === "uncertain")
                ? "uncertain"
                : "full";
        if (kind === "full") {
            // The second step: what the amended bill then does to the law.
            const problems = (bill: BillArticle[]) => {
                const { articles, missed } = amendLaw(
                    dossier.lawArticles,
                    bill,
                );
                return [...articles.flatMap((a) => a.traces), ...missed].filter(
                    (t) => t.outcome.status === "failed",
                );
            };
            const known = new Set(
                problems(version.articles).map((t) => t.instruction),
            );
            const added = problems(
                amendBill(version.articles, [amendment]).articles,
            ).filter((t) => !known.has(t.instruction));
            law[added.length ? "partial" : "full"]++;
            if (verbose)
                for (const t of added)
                    console.log(
                        `   ${amendment.number} law: ${"reason" in t.outcome ? t.outcome.reason : ""} <- ${t.instruction.slice(0, 200)}`,
                    );
        }
        total[kind]++;
        if (verbose && (kind === "partial" || kind === "uncertain"))
            for (const t of traces)
                if (t.outcome.status !== "applied")
                    console.log(
                        `   ${amendment.number} ${"reason" in t.outcome ? t.outcome.reason : ""} <- ${t.instruction.slice(0, 220)}`,
                    );
    }
}
console.log("\nAmendments", total);
console.log("Then, on the law", law);
