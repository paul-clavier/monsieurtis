import {
    asyncBufferFromUrl,
    parquetMetadataAsync,
    parquetReadObjects,
} from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import type { LawArticle } from "../../src/domain/dossier.entity.ts";
import { articleKey, lawKey } from "../../src/domain/references.ts";
import { tidy } from "../../src/domain/text.ts";
import { cached, get, log, pool } from "./net.ts";

/** LEGI, the DILA's base of the law in force, as the State publishes it on Hugging Face. */
const HUB = "https://huggingface.co";
const DATA = "datasets/AgentPublic/legi/resolve/main/data/legi-latest";
const TREE =
    "api/datasets/AgentPublic/legi/tree/main/data/legi-latest?recursive=true&limit=1000";
const EDITION = "api/datasets/AgentPublic/legi";

/** Those that were rewritten kept the old one's name, or a year. */
const FILES: Record<string, string> = {
    code_forestier: "code_forestier_nouveau",
    code_minier: "code_minier_nouveau",
    code_de_justice_militaire: "code_de_justice_militaire_nouveau",
};

interface Row {
    id: string;
    number: string;
    title: string;
    from: string;
    to: string;
    path: string;
    text: string;
}

export interface Legi {
    /** The day of the last edition. */
    date: string;
    /** Every version of an article, the oldest first. */
    find: (key: string) => Promise<(LawArticle & { until: string })[]>;
}

const json = async (path: string) =>
    JSON.parse(
        (await cached(
            `legi/${path.replace(/\W+/g, "_")}.json`,
            () => get(`${HUB}/${path}`),
            1,
        ))!.toString("utf8"),
    );

export const openLegi = async (): Promise<Legi> => {
    const [{ lastModified }, tree] = await Promise.all([
        json(EDITION) as Promise<{ lastModified: string }>,
        json(TREE) as Promise<{ path: string }[]>,
    ]);
    const date = lastModified.slice(0, 10);

    /** One file, without the vectors that are nine tenths of it. */
    const readFile = async (path: string): Promise<Row[]> => {
        const name = path.split("/").at(-1)!.replace(".parquet", "");
        const data = await cached(`legi/${date}/${name}.json.z`, async () => {
            for (let attempt = 0; ; attempt++)
                try {
                    const file = await asyncBufferFromUrl({
                        url: `${HUB}/${DATA}/${path.split("legi-latest/")[1]}`,
                    });
                    const metadata = await parquetMetadataAsync(file);
                    const rows = await parquetReadObjects({
                        file,
                        metadata,
                        compressors,
                        columns: [
                            "doc_id",
                            "chunk_index",
                            "title",
                            "number",
                            "start_date",
                            "end_date",
                            "subtitles",
                            "text",
                        ],
                    });
                    log(name, rows.length);
                    return deflateRawSync(
                        JSON.stringify(
                            rows.flatMap((r): Row[] =>
                                Number(r.chunk_index) > 1 || !r.number
                                    ? []
                                    : [
                                          {
                                              id: String(r.doc_id),
                                              number: String(r.number),
                                              title: String(r.title),
                                              from: String(r.start_date ?? ""),
                                              to: String(r.end_date ?? ""),
                                              path: String(r.subtitles ?? ""),
                                              text: String(r.text ?? ""),
                                          },
                                      ],
                            ),
                        ),
                        { level: 1 },
                    );
                } catch (error) {
                    if (attempt === 3) throw error;
                }
        });
        return JSON.parse(inflateRawSync(data!).toString("utf8")) as Row[];
    };

    const paths = (folder: string) =>
        tree
            .map((f) => f.path)
            .filter(
                (p) => p.includes(`/legi_${folder}/`) && p.endsWith(".parquet"),
            );
    const index = new Map<string, Promise<Map<string, Row[]>>>();
    const load = (folder: string, textOf: (row: Row) => string | null) => {
        index.set(
            folder,
            index.get(folder) ??
                (async () => {
                    const rows = (
                        await pool(paths(folder), 2, readFile)
                    ).flat();
                    const byKey = new Map<string, Row[]>();
                    const seen = new Set<string>();
                    for (const row of rows) {
                        const text = textOf(row);
                        if (!text || seen.has(row.id)) continue;
                        seen.add(row.id);
                        const key = lawKey(text, row.number);
                        byKey.set(key, [...(byKey.get(key) ?? []), row]);
                    }
                    for (const versions of byKey.values())
                        versions.sort((a, b) => a.from.localeCompare(b.from));
                    return byKey;
                })(),
        );
        return index.get(folder)!;
    };

    return {
        date,
        find: async (key) => {
            const text = key.slice(0, key.indexOf("/"));
            const kind = /^(?:loi|ordonnance)/.exec(text)?.[0];
            const sources =
                kind === "loi"
                    ? ["loi", "loi_organique", "loi_constit", "loi_programme"]
                    : [kind ?? FILES[text] ?? text];
            for (const folder of sources) {
                const rows = (
                    await load(folder, ({ title }) => {
                        if (!kind) return text;
                        const number = /n° ?(\d{2,4}-\d+)/.exec(title)?.[1];
                        return number ? `${kind}_${number}` : null;
                    })
                ).get(key);
                if (rows)
                    return rows.map((row) => ({
                        id: row.id,
                        text,
                        textName: "",
                        number: tidy(row.number),
                        since: row.from,
                        until: row.to,
                        path: row.path.split(" - ").map(tidy).filter(Boolean),
                        alineas: row.text
                            .split(/\n+/)
                            .map(tidy)
                            .filter(Boolean),
                    }));
            }
            return [];
        },
    };
};

/** The version in force that day. */
export const versionAt = (
    versions: (LawArticle & { until: string })[],
    date: string,
) =>
    versions
        .filter((v) => v.since <= date && (!v.until || v.until > date))
        .at(-1);

export { articleKey };
