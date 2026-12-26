/**
 * Builds public/data from open data: every bill of the current term at the
 * Assemblée nationale, with its versions, amendments, votes and people, and the
 * articles of law that they change.
 *
 * What is downloaded stays in .cache. "bun run ingest N54445" builds only that one.
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { amendBill } from "../src/domain/amend-bill.ts";
import { amendLaw } from "../src/domain/amend-law.ts";
import type {
    Amendment,
    AmendmentWords,
    BillArticle,
    BillVersion,
    Dossier,
    DossierStatus,
    DossierSummary,
    FullAmendment,
    Group,
    LawArticle,
    Person,
    Stage,
    Vote,
} from "../src/domain/dossier.entity.ts";
import {
    articleReferences,
    findTexts,
    lawKey,
    slug,
} from "../src/domain/references.ts";
import { tidy } from "../src/domain/text.ts";
import { openLegi, versionAt } from "./lib/legi.ts";
import { cached, get, log, pool } from "./lib/net.ts";
import { readPath } from "./lib/path.ts";
import { mapGroup, mapPerson, mapVote } from "./lib/people.ts";
import type { Raw } from "./lib/raw.ts";
import { AN, list, string } from "./lib/raw.ts";
import { fetchBill, paragraphs, plain } from "./lib/texts.ts";
import { openZip } from "./lib/zip.ts";

const DATA =
    "https://data.assemblee-nationale.fr/static/openData/repository/17";
const OUT = "public/data";
/** Workers serve no file above 25 MiB. */
const MAX_FILE = 24_000_000;
const PER_FILE = 200;
/** An amendment to a finance bill can name hundreds of articles: they would fill the file. */
const MAX_LAW = 12_000_000;

const archive = async (name: string, path: string) =>
    openZip(
        (await cached(
            name,
            () => get(`${DATA}/${path}`, { timeout: 600 }),
            1,
        ))!,
    );

const [files, actors, ballots, amendmentFiles, legi] = await Promise.all([
    archive(
        "dossiers.zip",
        "loi/dossiers_legislatifs/Dossiers_Legislatifs.json.zip",
    ),
    archive(
        "acteurs.zip",
        "amo/tous_acteurs_mandats_organes_xi_legislature/AMO30_tous_acteurs_tous_mandats_tous_organes_historique.json.zip",
    ),
    archive("scrutins.zip", "loi/scrutins/Scrutins.json.zip"),
    archive(
        "Amendements.json.zip",
        "loi/amendements_div_legis/Amendements.json.zip",
    ),
    openLegi(),
]);
const base = (path: string) => path.split("/").at(-1)!.replace(".json", "");
const actorById = new Map(
    [...actors].map(([path, read]) => [base(path), read]),
);
const amendmentsOf = new Map<string, (() => unknown)[]>();
for (const [path, read] of amendmentFiles) {
    const ref = /\/(DLR\w+)\//.exec(path)?.[1];
    if (ref) amendmentsOf.set(ref, [...(amendmentsOf.get(ref) ?? []), read]);
}
log(
    files.size,
    "dossiers",
    amendmentFiles.size,
    "amendments, law of",
    legi.date,
);

// A third of the votes don't say which bill they are on, but others with the same title do.
const billName = (title: string) =>
    /(?:proposition|projet) de loi (.*?)(?: \(|\.?$)/i.exec(tidy(title))?.[1] ??
    "";
const allVotes = [...ballots.values()].map((read) => (read() as Raw).scrutin);
const billOfVote = new Map<string, string>();
for (const vote of allVotes) {
    const ref = string(vote.objet?.dossierLegislatif?.dossierRef);
    if (ref) billOfVote.set(billName(vote.titre), ref);
}
for (const [path, read] of files) {
    if (!path.includes("dossierParlementaire")) continue;
    const { uid, titreDossier, procedureParlementaire } = (read() as Raw)
        .dossierParlementaire;
    // A motion of censure has a file of its own, with the name of the bill.
    if (!/loi/i.test(string(procedureParlementaire?.libelle))) continue;
    const name = billName(string(titreDossier.titre));
    if (name && !billOfVote.has(name)) billOfVote.set(name, uid);
}
const votesOf = new Map<string, Raw[]>();
for (const vote of allVotes) {
    const ref =
        string(vote.objet?.dossierLegislatif?.dossierRef) ||
        billOfVote.get(billName(vote.titre));
    if (ref) votesOf.set(ref, [...(votesOf.get(ref) ?? []), vote]);
}

const mapAmendment = (raw: Raw): FullAmendment => {
    const { division } = raw.pointeurFragmentTexte;
    const body = raw.corps?.contenuAuteur ?? {};
    const place = string(division?.articleDesignation);
    return {
        id: raw.uid,
        versionId: string(raw.texteLegislatifRef),
        number: string(raw.identification.numeroLong),
        amends: string(raw.amendementParentRef) || null,
        articleTitle: tidy(string(division?.titre).replace(/PREMIER/i, "1er")),
        position: /^avant/i.test(place)
            ? "before"
            : /^apr/i.test(place)
              ? "after"
              : "in",
        authorId: string(raw.signataires?.auteur?.acteurRef) || null,
        groupId: string(raw.signataires?.auteur?.groupePolitiqueRef) || null,
        author: plain(string(raw.signataires?.libelle)).split(/,| et /)[0]!,
        cosigners: list(raw.signataires?.cosignataires?.acteurRef).length,
        voteId: null,
        fate: tidy(
            string(raw.cycleDeVie?.sort) ||
                string(raw.cycleDeVie?.etatDesTraitements?.etat?.libelle) ||
                "En traitement",
        ),
        file: null,
        dispositif: string(body.dispositif) ? paragraphs(body.dispositif) : [],
        summary: string(body.exposeSommaire)
            ? paragraphs(body.exposeSommaire)
            : [],
    };
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const titleKey = (title: string) =>
    title
        .toLowerCase()
        .replace(/\(.*?\)/g, "")
        .trim();

const statusOf = (stages: Stage[]): DossierStatus => {
    if (stages.some((s) => s.chamber === "promulgation")) return "promulguee";
    const votes = stages.flatMap((s) =>
        s.steps
            .filter((x) => x.kind === "vote")
            .map((x) => ({ ...x, chamber: s.chamber })),
    );
    const joint = votes.filter(
        (v) => v.chamber === "cmp" && v.result === "adopte",
    );
    if (joint.length >= 2) return "definitive";
    if (votes.at(-1)?.result === "rejete") return "rejetee";
    return votes.length ||
        stages.some((s) => s.steps.some((x) => x.kind === "commission"))
        ? "discussion"
        : "deposee";
};

/** Who changed which article of law, through the amendments that were passed. */
const creditAuthors = (
    versions: BillVersion[],
    amendments: FullAmendment[],
    law: LawArticle[],
) => {
    const credits = new Map<string, Set<string>>();
    versions.forEach((version, i) => {
        version.contributors = Object.fromEntries(
            [...credits].map(([key, ids]) => [key, [...ids]]),
        );
        if (i === versions.length - 1) return;
        for (const amendment of amendments) {
            const { authorId } = amendment;
            if (
                amendment.versionId !== version.id ||
                amendment.fate !== "Adopté" ||
                !authorId ||
                amendment.amends
            )
                continue;
            // Its article alone: a finance bill has hundreds, and thousands of amendments.
            const at = version.articles.findIndex(
                (a) => titleKey(a.title) === titleKey(amendment.articleTitle),
            );
            if (at < 0) continue;
            const before = [version.articles[at]!];
            const states = [
                before,
                amendBill(before, [amendment]).articles,
            ].map(
                (bill) =>
                    new Map(
                        amendLaw(law, bill).articles.map((a) => [
                            a.key,
                            JSON.stringify(a.after),
                        ]),
                    ),
            );
            for (const key of new Set(states.flatMap((s) => [...s.keys()])))
                if (states[0]!.get(key) !== states[1]!.get(key))
                    credits.set(
                        key,
                        (credits.get(key) ?? new Set()).add(authorId),
                    );
        }
    });
};

const only = process.argv.slice(2);
const names = new Set<string>();
const sizes: number[] = [];
const save = async (path: string, data: unknown) => {
    const text = JSON.stringify(data);
    sizes.push(Buffer.byteLength(text));
    if (sizes.at(-1)! > MAX_FILE)
        throw new Error(`${path} is too big: ${sizes.at(-1)}`);
    await writeFile(`${OUT}/${path}`, text);
};

const build = async (raw: Raw): Promise<DossierSummary | null> => {
    const ref = raw.uid as string;
    const { stages, versions: sources } = readPath(raw);
    if (!sources.length) return null;

    const project = sources[0]!.id.startsWith("PRJL");
    const versions: BillVersion[] = [];
    for (const { id, stage, label, date } of sources) {
        const printed = await fetchBill(id);
        if (!printed?.length) continue;
        const before = versions.at(-1)?.articles ?? [];
        versions.push({
            id,
            stage,
            label,
            date,
            number: String(Number(/\d+$/.exec(id)![0])),
            url: `${AN}/opendata/${id}.html`,
            contributors: {},
            articles: printed.map(
                ({ same, ...article }): BillArticle =>
                    same
                        ? (before.find(
                              (a) =>
                                  titleKey(a.title) === titleKey(article.title),
                          ) ?? article)
                        : article,
            ),
        });
    }
    for (const step of stages.flatMap((s) => s.steps))
        if (!versions.some((v) => v.id === step.versionId))
            step.versionId = null;

    const votes: Vote[] = (votesOf.get(ref) ?? [])
        .map(mapVote)
        .sort((a, b) => Number(b.number) - Number(a.number));
    const amendments = (amendmentsOf.get(ref) ?? [])
        .map((read) => mapAmendment((read() as Raw).amendement))
        .sort((a, b) =>
            a.number.localeCompare(b.number, "fr", { numeric: true }),
        );
    const inSession = new Map(
        amendments
            .filter((a) => a.id.includes("PO838901"))
            .map((a) => [`${a.number.split(" ")[0]}`, a]),
    );
    for (const vote of votes) {
        const number = /mendement n° (\d+)/.exec(vote.title)?.[1];
        const amendment = number && inSession.get(number);
        if (amendment) amendment.voteId = vote.id;
    }

    // The law of the day before it was passed, or of today.
    const passed = stages.find((s) => s.chamber === "promulgation")?.steps[0]
        ?.date;
    const lawDate = passed
        ? new Date(Date.parse(passed) - 86_400_000).toISOString().slice(0, 10)
        : legi.date;
    const textNames = new Map<string, string>();
    const wanted = new Set<string>();
    for (const { articles } of versions)
        for (const { key, text } of amendLaw([], articles).wanted) {
            wanted.add(key);
            textNames.set(text.id, text.name);
        }
    const later = new Set<string>();
    for (const { dispositif, articleTitle, versionId } of amendments) {
        const text = dispositif.join(" ");
        const numbers = articleReferences(text);
        if (!numbers.length) continue;
        const article = versions
            .find((v) => v.id === versionId)
            ?.articles.find(
                (a) => titleKey(a.title) === titleKey(articleTitle),
            );
        const own = findTexts(text);
        for (const t of own.length
            ? own
            : (article?.alineas ?? []).flatMap((a) => findTexts(a.text))) {
            textNames.set(t.id, t.name);
            for (const number of numbers)
                if (!wanted.has(lawKey(t.id, number)))
                    later.add(lawKey(t.id, number));
        }
    }
    const load = async (keys: Iterable<string>): Promise<LawArticle[]> => {
        const found: LawArticle[] = [];
        for (const key of keys) {
            const article = versionAt(await legi.find(key), lawDate);
            if (!article) continue;
            const { until: _, ...kept } = article;
            found.push({
                ...kept,
                textName: textNames.get(kept.text) ?? kept.text,
            });
        }
        return found;
    };
    const lawArticles = await load(wanted);
    const moreLaw = await load(later);
    creditAuthors(versions, amendments, [...lawArticles, ...moreLaw]);

    const authorIds = list(raw.initiateur?.acteurs?.acteur).map(
        (a) => a.acteurRef as string,
    );
    const steps = stages.flatMap((s) => s.steps);
    const people: Person[] = [
        ...new Set([
            ...authorIds,
            ...steps.flatMap((s) => s.personIds),
            ...amendments.flatMap((a) => a.authorId ?? []),
        ]),
    ].flatMap((id) => {
        const actor = actorById.get(id)?.() as Raw;
        return actor ? [mapPerson(actor.acteur)] : [];
    });
    // The group that signed counts, not the one that a deputy may have joined since.
    const signed = new Map(amendments.map((a) => [a.authorId, a.groupId]));
    for (const person of people)
        person.groupId =
            signed.get(person.id) ??
            // A minister signs for the Government, whatever group they came from.
            (project && authorIds.includes(person.id) ? null : person.groupId);
    const groups: Group[] = [
        ...new Set([
            ...people.flatMap((p) => p.groupId ?? []),
            ...votes.flatMap((v) => v.groups.map((g) => g.groupId)),
        ]),
    ].flatMap((id) => {
        const organe = actorById.get(id)?.() as Raw;
        return organe ? [mapGroup(organe.organe)] : [];
    });

    let id = slug(
        string(raw.titreDossier.titreChemin) || string(raw.titreDossier.titre),
    )
        .replace(/_1\de$/, "")
        .replace(/^_|_$/g, "")
        .replace(/_/g, "-")
        .slice(0, 90);
    if (!id || names.has(id)) id = `${id}-${ref.split("N").at(-1)}`;
    names.add(id);
    await mkdir(`${OUT}/${id}`, { recursive: true });

    const rows: Amendment[] = [];
    for (let i = 0; i * PER_FILE < amendments.length; i++) {
        const words: Record<string, AmendmentWords> = {};
        for (const { dispositif, summary, ...row } of amendments.slice(
            i * PER_FILE,
            (i + 1) * PER_FILE,
        )) {
            rows.push({ ...row, file: dispositif.length ? i : null });
            if (dispositif.length) words[row.id] = { dispositif, summary };
        }
        await save(`${id}/words-${i}.json`, words);
    }
    if (rows.length) await save(`${id}/amendments.json`, rows);
    let room = MAX_LAW;
    const kept = moreLaw.filter(
        (a) => (room -= Buffer.byteLength(JSON.stringify(a))) > 0,
    );
    if (kept.length < moreLaw.length)
        log(id, "law left out:", moreLaw.length - kept.length);
    if (rows.length) await save(`${id}/law.json`, kept);

    const dossier: Dossier = {
        id,
        stages,
        versions,
        votes,
        people,
        groups,
        authorIds,
        lawDate,
        lawArticles,
        title: capital(
            tidy(string(raw.titreDossier.titre)).replace(
                /^(?:proposition|projet) de loi (?:organique |constitutionnelle )?visant à /i,
                "",
            ),
        ),
        kind: `${project ? "Projet" : "Proposition"} de loi${/organique/i.test(raw.titreDossier.titre) ? " organique" : /constitutionnelle/i.test(raw.titreDossier.titre) ? " constitutionnelle" : ""}`,
        status: statusOf(stages),
        accelerated: steps.some((s) => s.kind === "urgence"),
        enacted: !!passed,
        amendmentCount: amendments.length,
        rapporteurIds: [...new Set(steps.flatMap((s) => s.personIds))],
        url: `${AN}/17/dossiers/${ref}`,
    };
    await save(`${id}/bill.json`, dossier);

    const author = people.find((p) => p.id === authorIds[0]);
    const dated = steps
        .filter((s) => s.date)
        .sort((a, b) => a.date.localeCompare(b.date))
        .at(-1);
    const where = stages.find((s) => dated && s.steps.includes(dated));
    return {
        id,
        title: dossier.title,
        kind: dossier.kind,
        status: dossier.status,
        author: project ? "Gouvernement" : (author?.name ?? null),
        photo: project ? null : (author?.photo ?? null),
        group: project
            ? null
            : (groups.find((g) => g.id === author?.groupId)?.short ?? null),
        amendments: amendments.length,
        votes: votes.length,
        step:
            dated && where
                ? where.label === dated.label
                    ? dated.label
                    : `${where.label} · ${dated.label}`
                : "",
        date: dated?.date ?? "",
    };
};

const bills = [...files]
    .filter(([path]) => path.includes("dossierParlementaire"))
    .map(([, read]) => (read() as Raw).dossierParlementaire)
    .filter(
        (raw) =>
            /loi/i.test(string(raw.procedureParlementaire?.libelle)) &&
            (!only.length || only.some((id) => raw.uid.endsWith(id))),
    );
if (!only.length) await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

let done = 0;
const summaries = await pool(bills, 4, async (raw) => {
    const summary = await build(raw).catch((error: Error) => {
        throw new Error(`${raw.uid}: ${error.message}`, { cause: error });
    });
    if (++done % 250 === 0) log(`${done}/${bills.length}`);
    return summary;
});
const index = summaries
    .filter((s) => s !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
if (!only.length) await save("index.json", { date: legi.date, bills: index });
log(
    index.length,
    "bills,",
    sizes.length,
    "files,",
    Math.round(sizes.reduce((a, b) => a + b, 0) / 1e6),
    "MB, biggest",
    Math.round(Math.max(...sizes) / 1e6),
    "MB",
);
