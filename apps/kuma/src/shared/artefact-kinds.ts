import type { ArtefactContent, ArtefactKind } from "./types";

export const ARTEFACT_KINDS = [
    "html",
    "markdown",
    "csv",
    "text",
    "image",
    "pdf",
] as const satisfies ArtefactKind[];

const IMAGES: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
};

const TEXTS: Record<string, ArtefactKind> = {
    html: "html",
    htm: "html",
    md: "markdown",
    markdown: "markdown",
    csv: "csv",
};

const extensionOf = (name: string) =>
    /\.([^./]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";

/** The images that models take. */
export const pictureType = (name: string): string | null => {
    const type = IMAGES[extensionOf(name)];
    return type && type !== IMAGES.svg ? type : null;
};

/** What a file is, as an artefact. */
export const kindOfFile = (
    name: string,
): { kind: ArtefactKind; type: string | null } => {
    const extension = extensionOf(name);
    if (IMAGES[extension]) return { kind: "image", type: IMAGES[extension] };
    if (extension === "pdf") return { kind: "pdf", type: "application/pdf" };
    return { kind: TEXTS[extension] ?? "text", type: null };
};

/** What an artefact is as a file, to download it. */
export const fileOfArtefact = (
    title: string,
    { kind, content }: ArtefactContent,
): { name: string; data: string; encoding: "utf8" | "base64" } => {
    const base =
        title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, "-").trim() || "Artefact";
    const [, type, data] = /^data:([^;,]+);base64,(.*)$/s.exec(content) ?? [];
    const binary = (kind === "image" || kind === "pdf") && data !== undefined;
    const extension = binary
        ? kind === "pdf"
            ? "pdf"
            : (Object.entries(IMAGES).find(([, t]) => t === type)?.[0] ?? "png")
        : ({ html: "html", markdown: "md", csv: "csv" }[kind as string] ??
          "txt");
    return {
        name: extensionOf(base) === extension ? base : `${base}.${extension}`,
        data: binary ? data : content,
        encoding: binary ? "base64" : "utf8",
    };
};

/** The rows of a CSV file, whichever separator it has. */
export const parseCsv = (text: string): string[][] => {
    const first = text.split("\n", 1)[0] ?? "";
    const separator = [",", ";", "\t"].reduce((a, b) =>
        first.split(b).length > first.split(a).length ? b : a,
    );
    const rows: string[][] = [[]];
    let cell = "";
    let quoted = false;
    const endCell = () => {
        rows.at(-1)!.push(cell);
        cell = "";
    };
    for (let i = 0; i < text.length; i++) {
        const char = text[i]!;
        if (quoted) {
            if (char !== '"') cell += char;
            else if (text[i + 1] === '"') {
                cell += '"';
                i++;
            } else quoted = false;
        } else if (char === '"' && cell === "") quoted = true;
        else if (char === separator) endCell();
        else if (char === "\n") {
            endCell();
            rows.push([]);
        } else if (char !== "\r") cell += char;
    }
    endCell();
    return rows.filter((row) => row.length > 1 || row[0] !== "");
};
