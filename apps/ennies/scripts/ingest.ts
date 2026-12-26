/**
 * Builds public/data from open data: bills and amendments of the Assemblée
 * nationale, articles in force from the DILA's LEGI base (as published by
 * the State on Hugging Face, which can be read one column at a time).
 */
import { asyncBufferFromUrl, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";
import type {
    Amendment,
    BillArticle,
    BillVersion,
    Dossier,
    DossierStatus,
    DossierSummary,
    Group,
    LawArticle,
    Person,
    Stage,
    Step,
    VersionStage,
    Vote,
} from "../src/domain/dossier.entity.ts";
import { articleReferences } from "../src/domain/references.ts";
import { tidy } from "../src/domain/text.ts";

const AN = "https://www.assemblee-nationale.fr/dyn";
const AMENDMENTS =
    "https://data.assemblee-nationale.fr/static/openData/repository/17/loi/amendements_div_legis/Amendements.json.zip";
const LEGI =
    "https://huggingface.co/datasets/AgentPublic/legi/resolve/main/data/legi-latest";
// Milestones on stderr: a source that hangs can then be told from a slow one.
const log = (...message: unknown[]) => console.error(...message);

interface VersionSource {
    id: string;
    stage: VersionStage;
    label: string;
}
/** `same`: an article that is not printed again, as it did not change. */
type PrintedVersion = Omit<BillVersion, "articles"> & {
    articles: (BillArticle & { same?: boolean })[];
};
const depot = (id: string): VersionSource => ({
    id,
    stage: "depot",
    label: "Texte déposé",
});
const commission = (id: string): VersionSource => ({
    id,
    stage: "commission",
    label: "Commission",
});
const adopte = (id: string): VersionSource => ({
    id,
    stage: "adopte",
    label: "Voté par l’Assemblée",
});
/** The Assemblée publishes the Sénat's text again when it comes back. */
const senat = (id: string): VersionSource => ({
    id,
    stage: "senat",
    label: "Voté par le Sénat",
});
const cmp = (id: string): VersionSource => ({
    id,
    stage: "cmp",
    label: "Accord députés-sénateurs",
});

const DOSSIERS = [
    {
        id: "titre-restaurant",
        ref: "DLR5L17N54445",
        title: "Moderniser le titre-restaurant",
        votes: "fonctionnement du titre-restaurant",
        versions: [
            depot("PIONANR5L17B2892"),
            commission("PIONANR5L17BTC3274"),
            adopte("PIONANR5L17BTA0352"),
            senat("PIONANR5L17B3487"),
            cmp("PIONANR5L17BTC3600"),
        ],
        code: "code du travail",
    },
    {
        id: "devoir-conjugal",
        ref: "DLR5L17N53279",
        title: "Mettre fin au devoir conjugal",
        votes: "fin au devoir conjugal",
        versions: [
            depot("PIONANR5L17B2175"),
            commission("PIONANR5L17BTC2360"),
            adopte("PIONANR5L17BTA0222"),
            senat("PIONANR5L17B2645"),
        ],
        code: "code civil",
    },
    {
        id: "etablissements-experimentaux",
        ref: "DLR5L17N53886",
        title: "Assouplir l’autorisation des établissements médico-sociaux expérimentaux",
        votes: "médico-sociaux à caractère expérimental",
        versions: [
            { ...senat("PIONANR5L17B2851") },
            commission("PIONANR5L17BTC3220"),
            adopte("PIONANR5L17BTA0353"),
        ],
        code: "code de l’action sociale et des familles",
        // Passed since: it is compared to the law of the day before.
        lawDate: "2026-10-22",
    },
];

const get = async (
    url: string,
    range?: [number, number],
    retries = 2,
): Promise<Buffer> => {
    const response = await fetch(url, {
        // The Assemblée's server hangs on a part of a file if it may compress it.
        headers: range
            ? {
                  Range: `bytes=${range[0]}-${range[1]}`,
                  "Accept-Encoding": "identity",
              }
            : {},
        signal: AbortSignal.timeout(20_000),
    }).catch((error: unknown) => {
        // The server also closes connections that it had kept open.
        if (!retries) throw error;
        log(`Trying again: ${url}`);
        return null;
    });
    if (!response) return get(url, range, retries - 1);
    if (response.status === 429 && retries) {
        const wait = Number(response.headers.get("retry-after")) || 15;
        log(`Asked to slow down, waiting ${wait} s`);
        await new Promise((resolve) => setTimeout(resolve, wait * 1000));
        return get(url, range, retries - 1);
    }
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    if (range && response.status !== 206) throw new Error(`No range: ${url}`);
    return Buffer.from(await response.arrayBuffer());
};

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
};
const decode = (html: string) =>
    html.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, name: string) => {
        if (/^#x/i.test(name))
            return String.fromCodePoint(parseInt(name.slice(2), 16));
        if (name.startsWith("#"))
            return String.fromCodePoint(Number(name.slice(1)));
        const char = NAMED[name];
        if (!char) throw new Error(`Unknown entity ${entity}`);
        return char;
    });
const plain = (html: string) =>
    tidy(
        decode(
            decode(html.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "")),
        ),
    );
const paragraphs = (html: string) =>
    (html.match(/<p[\s>][\s\S]*?<\/p>/g) ?? [html]).map(plain).filter(Boolean);

const fetchVersion = async ({
    id,
    stage,
    label,
}: VersionSource): Promise<PrintedVersion> => {
    const [html, xml] = await Promise.all(
        ["html", "xml"].map(async (type) =>
            (await get(`${AN}/opendata/${id}.${type}`)).toString("utf8"),
        ),
    );
    const articles: (BillArticle & { same?: boolean })[] = [];
    for (const [, name, body] of html!.matchAll(
        /<p(?: class="assnat([^"]*)")?[^>]*>([\s\S]*?)<\/p>/g,
    )) {
        const text = plain(body!);
        if (!text) continue;
        if (name === "9ArticleNum" && /^\(/.test(text)) {
            // "(Conforme)": both chambers agree, and the text is not printed again.
            const article = articles.at(-1);
            if (article) article.same = /conforme/i.test(text);
        } else if (name === "9ArticleNum" && /^Article/.test(text))
            articles.push({ title: text, alineas: [] });
        else if (name === "LoiTexte" && articles.length) {
            // A numbered alinéa carries its number as an image in the margin.
            const article = articles[articles.length - 1];
            const last = article!.alineas.filter((a) => a.number).length;
            article!.alineas.push({
                number: body!.includes("<img") ? last + 1 : null,
                text,
            });
        }
    }
    for (const { alineas } of articles)
        if (alineas.length === 1) alineas[0]!.number ??= 1;
    return {
        id,
        stage,
        label,
        number: String(Number(/\d+$/.exec(id)![0])),
        date: /<date(?:Depot|Creation)>(\d{4}-\d\d-\d\d)/.exec(xml!)?.[1] ?? "",
        url: `${AN}/opendata/${id}.html`,
        articles,
    };
};

/** Reads the archive's index, then only the files it needs: it weighs 390 MB. */
const openArchive = async (url: string) => {
    const head = await fetch(url, { method: "HEAD" });
    const size = Number(head.headers.get("content-length"));
    const end = await get(url, [size - 70_000, size - 1]);
    const eocd = end.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
    const length = end.readUInt32LE(eocd + 12);
    const start = end.readUInt32LE(eocd + 16);
    const index = await get(url, [start, start + length - 1]);
    const files = new Map<string, { offset: number; size: number }>();
    for (
        let p = 0;
        p < index.length && index.readUInt32LE(p) === 0x02014b50;
    ) {
        const name = index.readUInt16LE(p + 28);
        files.set(index.toString("utf8", p + 46, p + 46 + name), {
            size: index.readUInt32LE(p + 20),
            offset: index.readUInt32LE(p + 42),
        });
        p +=
            46 + name + index.readUInt16LE(p + 30) + index.readUInt16LE(p + 32);
    }
    return {
        names: [...files.keys()],
        /** The files of a dossier follow each other: one request for all, as the server limits them. */
        read: async (names: string[]) => {
            const entries = names.map((name) => files.get(name)!);
            const from = Math.min(...entries.map((e) => e.offset));
            const to = Math.max(
                ...entries.map((e) => e.offset + e.size + 1000),
            );
            if (to - from > 20_000_000)
                throw new Error(`${names[0]}: the files are too far apart`);
            const data = await get(url, [from, to]);
            return entries.map(({ offset, size: weight }) => {
                const at = offset - from;
                const skip =
                    at +
                    30 +
                    data.readUInt16LE(at + 26) +
                    data.readUInt16LE(at + 28);
                return inflateRawSync(
                    data.subarray(skip, skip + weight),
                ).toString("utf8");
            });
        },
    };
};

const inBatches = async <T, TResult>(
    items: T[],
    size: number,
    run: (item: T) => Promise<TResult>,
) => {
    const results: TResult[] = [];
    for (let i = 0; i < items.length; i += size)
        results.push(...(await Promise.all(items.slice(i, i + size).map(run))));
    return results;
};

const mapAmendment = (raw: any): Amendment => {
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    const { division } = raw.pointeurFragmentTexte;
    const body = raw.corps.contenuAuteur ?? {};
    return {
        id: raw.uid,
        versionId: raw.texteLegislatifRef,
        number: raw.identification.numeroLong,
        corrections: Number(raw.identification.numeroRect) || 0,
        amends: text(raw.amendementParentRef) || null,
        stage: /PO838901/.test(raw.uid) ? "seance" : "commission",
        articleTitle: text(division.titre).replace(/PREMIER/i, "1er"),
        position: /^avant/i.test(text(division.articleDesignation))
            ? "before"
            : /^apr/i.test(text(division.articleDesignation))
              ? "after"
              : "in",
        authorId: text(raw.signataires.auteur.acteurRef) || null,
        groupId: text(raw.signataires.auteur.groupePolitiqueRef) || null,
        author: plain(text(raw.signataires.libelle)).split(/,| et /)[0]!,
        cosigners: [raw.signataires.cosignataires?.acteurRef ?? []].flat()
            .length,
        voteId: null,
        fate:
            text(raw.cycleDeVie?.sort) ||
            text(raw.cycleDeVie?.etatDesTraitements?.etat?.libelle) ||
            "En traitement",
        date: text(raw.cycleDeVie?.dateDepot).slice(0, 10),
        dispositif: text(body.dispositif) ? paragraphs(body.dispositif) : [],
        summary: text(body.exposeSommaire)
            ? paragraphs(body.exposeSommaire)
            : [],
        url: `${AN}/opendata/${raw.uid}.html`,
    };
};

const slug = (code: string) =>
    code
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z]+/gi, "_");

const fetchLawArticles = async (
    code: string,
    wanted: Set<string>,
    date: string,
): Promise<LawArticle[]> => {
    const name = `legi_${slug(code)}`;
    const file = await asyncBufferFromUrl({
        url: `${LEGI}/${name}/${name}_part_0.parquet`,
    });
    const keys = await parquetReadObjects({
        file,
        compressors,
        columns: ["number", "start_date", "end_date", "chunk_index"],
    });
    const rows = keys.flatMap(
        ({ number, start_date, end_date, chunk_index }, row) =>
            wanted.has(String(number).replace(/[\s.]/g, "")) &&
            String(start_date) <= date &&
            (!end_date || String(end_date) > date) &&
            Number(chunk_index) <= 1
                ? [row]
                : [],
    );
    const articles = await inBatches(rows, 8, async (row) => {
        const [data] = await parquetReadObjects({
            file,
            compressors,
            rowStart: row,
            rowEnd: row + 1,
            columns: ["doc_id", "number", "start_date", "text", "subtitles"],
        });
        return {
            id: String(data!.doc_id),
            code,
            number: String(data!.number).replace(/[\s.]/g, ""),
            since: String(data!.start_date),
            path: String(data!.subtitles ?? "")
                .split(" - ")
                .map(tidy)
                .filter(Boolean),
            alineas: String(data!.text).split(/\n+/).map(tidy).filter(Boolean),
        };
    });
    return [...new Map(articles.map((a) => [a.id, a])).values()].sort((a, b) =>
        a.number.localeCompare(b.number, "fr", { numeric: true }),
    );
};

/** A small archive, read whole. */
const readArchive = async (url: string) => {
    const zip = await get(url);
    const end = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
    const files = new Map<string, () => unknown>();
    for (
        let p = zip.readUInt32LE(end + 16);
        zip.readUInt32LE(p) === 0x02014b50;
    ) {
        const nameSize = zip.readUInt16LE(p + 28);
        const size = zip.readUInt32LE(p + 20);
        const at = zip.readUInt32LE(p + 42);
        const name = zip.toString("utf8", p + 46, p + 46 + nameSize);
        files.set(name.split("/").at(-1)!.replace(".json", ""), () => {
            const skip =
                at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
            return JSON.parse(
                inflateRawSync(zip.subarray(skip, skip + size)).toString(
                    "utf8",
                ),
            );
        });
        p +=
            46 + nameSize + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
    }
    return files;
};

// The Assemblée's files have no published schema.

type Raw = any;
const list = (value: Raw): Raw[] => (value ? [value].flat() : []);
const string = (value: Raw): string => (typeof value === "string" ? value : "");

/** The Assemblée's files still have the first names of the Sénat's groups. */
const SENATE: Record<string, string> = {
    UMPPO: "LR",
    SOCPO: "SER",
    UCPOL: "UC",
};

const mapGroup = (organe: Raw): Group => ({
    id: organe.uid,
    name: organe.libelle,
    short:
        SENATE[organe.libelleAbrev] ??
        (string(organe.libelleAbrev) || organe.libelle),
    color: string(organe.couleurAssociee) || "#8a8f9c",
});

const mapPerson = (acteur: Raw): Person => {
    const id = acteur.uid["#text"] as string;
    const mandates = list(acteur.mandats?.mandat);
    const current = (type: string) =>
        mandates.find((m) => m.typeOrgane === type && !string(m.dateFin)) ??
        mandates.find((m) => m.typeOrgane === type);
    const deputy = current("ASSEMBLEE");
    const senator = current("SENAT");
    const sits = (mandate: Raw) => mandate && !string(mandate.dateFin);
    const role = sits(senator)
        ? "senateur"
        : deputy
          ? "depute"
          : senator
            ? "senateur"
            : "autre";
    const { prenom, nom } = acteur.etatCivil.ident;
    return {
        id,
        name: `${prenom} ${nom}`,
        role,
        groupId:
            string(
                current(role === "senateur" ? "GROUPESENAT" : "GP")?.organes
                    ?.organeRef,
            ) || null,
        photo:
            role === "depute"
                ? `${AN}/static/tribun/17/photos/carre/${id.slice(2)}.jpg`
                : null,
    };
};

const ballot = (votes: Raw) => ({
    for: Number(votes.pour),
    against: Number(votes.contre),
    abstained: Number(votes.abstentions),
});

const mapVote = (raw: Raw): Vote => ({
    id: raw.uid,
    number: raw.numero,
    date: raw.dateScrutin,
    title: tidy(raw.titre)
        .replace(
            / (?:de|à) la proposition de loi .*?(?: \((.*)\))?\.?$/,
            (_, reading?: string) => (reading ? ` (${reading})` : ""),
        )
        .replace(/^l’ensemble/, "Ensemble du texte")
        .replace(/^l’/, "")
        .replace(/^./, (letter) => letter.toUpperCase()),
    adopted: raw.sort.code === "adopté",
    ...ballot(raw.syntheseVote.decompte),
    groups: list(raw.ventilationVotes.organe.groupes.groupe).map((group) => ({
        groupId: group.organeRef,
        members: Number(group.nombreMembresGroupe),
        ...ballot(group.vote.decompteVoix),
    })),
    url: `${AN}/17/scrutins/${raw.numero}`,
});

const result = (label: string): Step["result"] =>
    /rejet/i.test(label)
        ? "rejete"
        : /modifiée/i.test(label)
          ? "modifie"
          : /adopt|accord/i.test(label)
            ? "adopte"
            : null;

const mapStep = (raw: Raw, versions: BillVersion[]): Step | null => {
    const code = raw.codeActe as string;
    const date = string(raw.dateActe).slice(0, 10);
    const personIds = list(raw.rapporteurs?.rapporteur).map(
        (r) => r.acteurRef as string,
    );
    const texts = [
        raw.texteAssocie,
        raw.texteAdopte,
        ...list(raw.textesAssocies?.texteAssocie).map((t) => t.refTexteAssocie),
    ];
    const conclusion = string(raw.statutConclusion?.libelle);
    const step = (
        kind: Step["kind"],
        label: string,
        stage?: VersionStage,
    ): Step => ({
        date,
        kind,
        label,
        personIds,
        result: result(conclusion),
        voteId: string(raw.voteRefs?.voteRef) || null,
        versionId:
            (
                versions.find((v) => texts.includes(v.id)) ??
                versions.find((v) => stage && v.stage === stage)
            )?.id ?? null,
    });
    if (/^(AN|SN)\d.*-DEPOT$/.test(code))
        return {
            ...step("depot", "Dépôt"),
            versionId:
                versions[0] &&
                texts.includes(versions[0].id) &&
                versions[0].stage === "depot"
                    ? versions[0].id
                    : null,
        };
    if (/PROCACC$/.test(code)) return step("urgence", "Procédure accélérée");
    if (/COM-FOND-NOMIN$/.test(code))
        return step(
            "rapporteur",
            personIds.length > 1 ? "Rapporteurs nommés" : "Rapporteur nommé",
        );
    if (/COM-FOND-RAPPORT$/.test(code))
        return step("commission", "Texte de la commission");
    if (/^SN\d-DEBATS-DEC$/.test(code))
        return step("vote", "Vote en séance", "senat");
    if (/DEBATS(?:-AN|-SN)?-DEC$/.test(code))
        return step(
            "vote",
            /-AN-/.test(code)
                ? "Vote de l’Assemblée"
                : /-SN-/.test(code)
                  ? "Vote du Sénat"
                  : "Vote en séance",
        );
    if (code === "CMP-SAISIE") return step("cmp", "Convocation");
    if (code === "CMP-DEC") return step("cmp", conclusion || "Décision", "cmp");
    if (code === "PROM-PUB") return step("promulgation", "Promulgation");
    return null;
};

const mapStage = (raw: Raw, versions: BillVersion[]): Stage => {
    const code = raw.codeActe as string;
    const chamber = code.startsWith("AN")
        ? "assemblee"
        : code.startsWith("SN")
          ? "senat"
          : code === "CMP"
            ? "cmp"
            : "promulgation";
    const reading = Number(/\d/.exec(code)?.[0] ?? 0);
    const steps: Step[] = [];
    const walk = (act: Raw) => {
        const step = mapStep(act, versions);
        if (step?.date || step?.personIds.length) steps.push(step);
        for (const child of list(act.actesLegislatifs?.acteLegislatif))
            walk(child);
    };
    walk(raw);
    return {
        id: code,
        chamber,
        label:
            {
                assemblee: "Assemblée nationale",
                senat: "Sénat",
                cmp: "Commission mixte paritaire",
                promulgation: "Promulgation",
            }[chamber] +
            (reading
                ? ` · ${reading === 1 ? "1re" : `${reading}e`} lecture`
                : ""),
        // A rapporteur of the Sénat has no date: named between the two steps around.
        steps: steps
            .map((step, i) => ({
                step,
                at: step.date || (steps[i - 1]?.date ?? ""),
            }))
            .sort((a, b) => a.at.localeCompare(b.at))
            .map(({ step }) => step),
    };
};

// LEGI is as old as its last edition, whatever the day of the import.
const edition = (await (
    await fetch("https://huggingface.co/api/datasets/AgentPublic/legi")
).json()) as { lastModified: string };
const today = edition.lastModified.slice(0, 10);
const DATA =
    "https://data.assemblee-nationale.fr/static/openData/repository/17";
const [archive, files, actors, ballots] = await Promise.all([
    openArchive(AMENDMENTS),
    readArchive(
        `${DATA}/loi/dossiers_legislatifs/Dossiers_Legislatifs.json.zip`,
    ),
    readArchive(
        `${DATA}/amo/tous_acteurs_mandats_organes_xi_legislature/AMO30_tous_acteurs_tous_mandats_tous_organes_historique.json.zip`,
    ),
    readArchive(`${DATA}/loi/scrutins/Scrutins.json.zip`),
]);
await mkdir("public/data", { recursive: true });
// "bun run ingest titre-restaurant" rebuilds this one only.
const only = process.argv.slice(2);
const allVotes = [...ballots.values()].map((read) => (read() as Raw).scrutin);
for (const source of DOSSIERS) {
    const { id, ref, code, title, lawDate } = source;
    if (only.length && !only.includes(id)) continue;
    const names = archive.names.filter((name) => name.includes(`/${ref}/`));
    const raw = (files.get(ref)!() as Raw).dossierParlementaire;
    const [printed, amendments] = await Promise.all([
        Promise.all(source.versions.map(fetchVersion)),
        archive
            .read(names)
            .then((texts) =>
                texts.map((file) => mapAmendment(JSON.parse(file).amendement)),
            ),
    ]);
    const versions: BillVersion[] = [];
    for (const version of printed) {
        const before = versions.at(-1)?.articles ?? [];
        versions.push({
            ...version,
            articles: version.articles.map(({ same, ...article }) =>
                same
                    ? (before.find((a) => a.title === article.title) ?? article)
                    : article,
            ),
        });
    }
    const votes = allVotes
        .filter(
            (v) =>
                v.objet?.dossierLegislatif?.dossierRef === ref ||
                tidy(v.titre).includes(tidy(source.votes)),
        )
        .map(mapVote)
        .sort((a, b) => Number(b.number) - Number(a.number));
    for (const vote of votes) {
        const number = /mendement n° (\d+)/.exec(vote.title)?.[1];
        const amendment =
            number &&
            amendments.find(
                (a) =>
                    a.stage === "seance" && a.number.split(" ")[0] === number,
            );
        if (amendment) amendment.voteId = vote.id;
    }
    const stages = list(raw.actesLegislatifs.acteLegislatif).map((stage) =>
        mapStage(stage, versions),
    );
    for (const step of stages.flatMap((stage) => stage.steps)) {
        const version = versions.find((v) => v.id === step.versionId);
        if (version && step.date) version.date = step.date;
    }
    const codes = new Set(
        stages.flatMap(({ id: stage, steps }) =>
            steps.map((s) => `${stage}:${s.label}:${s.result}`),
        ),
    );
    const status: DossierStatus = stages.some((s) => s.id === "PROM")
        ? "promulguee"
        : codes.has("CMP:Vote de l’Assemblée:adopte") &&
            codes.has("CMP:Vote du Sénat:adopte")
          ? "definitive"
          : "discussion";
    const authorIds = list(raw.initiateur?.acteurs?.acteur).map(
        (a) => a.acteurRef as string,
    );
    const people = [
        ...new Set([
            ...authorIds,
            ...stages.flatMap((s) => s.steps.flatMap((step) => step.personIds)),
            ...amendments.flatMap((a) => a.authorId ?? []),
        ]),
    ].flatMap((person) => {
        const actor = actors.get(person)?.() as Raw;
        if (!actor) log(`${id}: ${person} is unknown`);
        return actor ? [mapPerson(actor.acteur)] : [];
    });
    // The group that signed counts, not the one that a deputy may have joined since.
    for (const { authorId, groupId } of amendments) {
        const person = people.find((p) => p.id === authorId);
        if (person && groupId) person.groupId = groupId;
    }
    const groups = [
        ...new Set([
            ...people.flatMap((p) => p.groupId ?? []),
            ...votes.flatMap((v) => v.groups.map((g) => g.groupId)),
        ]),
    ].flatMap((group) => {
        const organe = actors.get(group)?.() as Raw;
        return organe ? [mapGroup(organe.organe)] : [];
    });
    log(
        id,
        amendments.length,
        "amendments",
        votes.length,
        "votes",
        people.length,
        "people",
    );
    const wanted = new Set(
        [
            ...versions.flatMap((v) =>
                v.articles.flatMap((a) => a.alineas.map((x) => x.text)),
            ),
            ...amendments.flatMap((a) => a.dispositif),
        ].flatMap(articleReferences),
    );
    const dossier: Dossier = {
        id,
        title,
        status,
        votes,
        people,
        groups,
        authorIds,
        stages,
        versions,
        kind: string(raw.procedureParlementaire?.libelle).replace(
            " ordinaire",
            "",
        ),
        accelerated: stages.some((s) =>
            s.steps.some((step) => step.kind === "urgence"),
        ),
        rapporteurIds: [
            ...new Set(
                stages.flatMap((s) =>
                    s.steps.flatMap((step) => step.personIds),
                ),
            ),
        ],
        url: `${AN}/17/dossiers/${ref}`,
        lawDate: lawDate ?? today,
        enacted: !!lawDate,
        amendments: amendments.sort((a, b) =>
            a.number.localeCompare(b.number, "fr", { numeric: true }),
        ),
        lawArticles: await fetchLawArticles(code, wanted, lawDate ?? today),
    };
    await writeFile(`public/data/${id}.json`, JSON.stringify(dossier));
}
const summaries = await Promise.all(
    DOSSIERS.map(async ({ id }): Promise<DossierSummary> => {
        const d = JSON.parse(
            await readFile(`public/data/${id}.json`, "utf8"),
        ) as Dossier;
        const last = d.stages
            .flatMap((stage) =>
                stage.steps.map((step) => ({
                    date: step.date,
                    label: step.label,
                    stage: stage.label,
                })),
            )
            .sort((a, b) => a.date.localeCompare(b.date))
            .at(-1);
        return {
            id,
            title: d.title,
            kind: d.kind,
            status: d.status,
            authors: d.authorIds.flatMap(
                (a) => d.people.find((p) => p.id === a) ?? [],
            ),
            versionCount: d.versions.length,
            amendmentCount: d.amendments.length,
            voteCount: d.votes.length,
            lastStep: last ?? null,
        };
    }),
);
await writeFile("public/data/index.json", JSON.stringify(summaries));
