/** The files that the user gave a session, on the disk of the Kuma that has it. */
import { pictureType } from "#shared/artefact-kinds";
import {
    MAX_FILE,
    MAX_FILES,
    MAX_FILES_SIZE,
    splitFiles,
} from "#shared/attachments";
import type { Attachment } from "#shared/types";
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from "node:fs";
import { basename, extname, join } from "node:path";
import type { Prompt } from "./agent-process";
import { paths } from "./paths";

/** Above this, models refuse an image: the agent can still open the file. */
const MAX_PICTURE = 3.5 * 1024 * 1024;

export const attachmentsOf = (sessionId: string) =>
    join(paths.attachments, sessionId);

const cleanName = (name: string) =>
    basename(name.replaceAll("\\", "/"))
        .replace(/[\p{Cc}<>:"|?*]/gu, "-")
        .replace(/^\.+/, "")
        .slice(-120) || "file";

/** Returns the names they are kept under. */
export const keepAttachments = (
    sessionId: string,
    files: Attachment[],
): string[] => {
    if (files.length === 0) return [];
    if (files.length > MAX_FILES)
        throw new Error(`Add ${MAX_FILES} files at most`);
    const contents = files.map((f) => Buffer.from(f.data, "base64"));
    if (
        contents.some((c) => c.length > MAX_FILE) ||
        contents.reduce((sum, c) => sum + c.length, 0) > MAX_FILES_SIZE
    )
        throw new Error("These files are too large");
    const folder = attachmentsOf(sessionId);
    mkdirSync(folder, { recursive: true });
    return files.map((file, i) => {
        const wanted = cleanName(file.name);
        const extension = extname(wanted);
        const stem = wanted.slice(0, wanted.length - extension.length);
        let name = wanted;
        for (let n = 2; existsSync(join(folder, name)); n++)
            name = `${stem}-${n}${extension}`;
        writeFileSync(join(folder, name), contents[i]!);
        return name;
    });
};

/** A message as a model takes it: with its images. */
export const promptOf = (sessionId: string, message: string): Prompt => ({
    text: message,
    images: splitFiles(message).files.flatMap((path) => {
        const file = join(attachmentsOf(sessionId), basename(path));
        const mimeType = pictureType(file);
        if (!mimeType || !existsSync(file)) return [];
        if (statSync(file).size > MAX_PICTURE) return [];
        return [
            {
                type: "image" as const,
                mimeType,
                data: readFileSync(file).toString("base64"),
            },
        ];
    }),
});

export const attachmentNames = (sessionId: string): string[] => {
    const folder = attachmentsOf(sessionId);
    return existsSync(folder) ? readdirSync(folder) : [];
};

/** In base64, by name. */
export const readAttachments = (
    sessionId: string,
    names: string[],
): Record<string, string> =>
    Object.fromEntries(
        names.map((name) => [
            name,
            readFileSync(join(attachmentsOf(sessionId), name)).toString(
                "base64",
            ),
        ]),
    );

export const removeAttachments = (sessionId: string) =>
    rmSync(attachmentsOf(sessionId), { recursive: true, force: true });
