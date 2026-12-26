/**
 * What is kept online of a session: its details, and its lines in parts, one for
 * each time that it went on. All compressed, then encrypted with a key that only
 * the user's computers have.
 */
import type { SessionKind } from "#shared/types";
import {
    createCipheriv,
    createDecipheriv,
    createHash,
    randomBytes,
} from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

/** What can change: the title and the rest of what the list shows. */
export interface SessionDetails {
    kind: SessionKind;
    title: string;
    folder: string | null;
    profileId: string;
    favorite: boolean;
    model: string | null;
    mentions: string[];
    createdAt: number;
    updatedAt: number;
    /** The name of the conversation's file. */
    file: string;
}

export interface SessionPart {
    /** The file was written again: what came before doesn't count. */
    restart: boolean;
    /** The rest follows: until then this may stop in the middle of a line. */
    more: boolean;
    lines: Buffer;
}

const VERSION = 1;
const RESTART = 1;
const MORE = 2;
const IV = 12;
const TAG = 16;
/** Compressed, a small file could fill the memory. */
const MAX_CONTENT = 64 * 1024 * 1024;

/** `name` is part of it: a copy can't be passed off as another. */
export const seal = (key: Buffer, name: string, data: Buffer): Buffer => {
    const iv = randomBytes(IV);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(name));
    return Buffer.concat([
        Buffer.from([VERSION]),
        iv,
        cipher.update(data),
        cipher.final(),
        cipher.getAuthTag(),
    ]);
};

export const unseal = (key: Buffer, name: string, sealed: Buffer): Buffer => {
    if (sealed.length < 1 + IV + TAG || sealed[0] !== VERSION)
        throw new Error("A newer version of Kuma uploaded this session");
    const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        sealed.subarray(1, 1 + IV),
        { authTagLength: TAG },
    );
    decipher.setAAD(Buffer.from(name));
    decipher.setAuthTag(sealed.subarray(-TAG));
    return Buffer.concat([
        decipher.update(sealed.subarray(1 + IV, -TAG)),
        decipher.final(),
    ]);
};

const pack = (key: Buffer, name: string, data: Buffer) =>
    seal(key, name, gzipSync(data));
const unpack = (key: Buffer, name: string, sealed: Buffer) =>
    gunzipSync(unseal(key, name, sealed), { maxOutputLength: MAX_CONTENT });

/** Where it goes is part of it: parts can't change places. */
const partName = (id: string, offset: number) => `${id}/${offset}`;

export const packPart = (
    key: Buffer,
    id: string,
    offset: number,
    { restart, more, lines }: SessionPart,
): Buffer =>
    pack(
        key,
        partName(id, offset),
        Buffer.concat([
            Buffer.from([(restart ? RESTART : 0) | (more ? MORE : 0)]),
            lines,
        ]),
    );

export const unpackPart = (
    key: Buffer,
    id: string,
    offset: number,
    sealed: Buffer,
): SessionPart => {
    const data = unpack(key, partName(id, offset), sealed);
    const flags = data[0] ?? 0;
    return {
        restart: (flags & RESTART) !== 0,
        more: (flags & MORE) !== 0,
        lines: data.subarray(1),
    };
};

export const packDetails = (
    key: Buffer,
    id: string,
    details: SessionDetails,
): Buffer => pack(key, `${id}/details`, Buffer.from(JSON.stringify(details)));

export const unpackDetails = (
    key: Buffer,
    id: string,
    sealed: Buffer,
): SessionDetails => {
    const details = JSON.parse(
        unpack(key, `${id}/details`, sealed).toString(),
    ) as SessionDetails;
    // The conversation is written under this name.
    if (!/^[\w.-]+\.jsonl$/.test(details.file) || !details.file.includes(id))
        throw new Error("This session's file has a wrong name");
    return details;
};

// ---- the recovery key --------------------------------------------------------

/** Tells a mistyped key from a wrong one. */
const checkOf = (key: Buffer) =>
    createHash("sha256").update(key).digest().subarray(0, 4);

export const newKey = () => randomBytes(32);

/** As the user keeps it: groups of letters and digits. */
export const toRecoveryKey = (key: Buffer): string =>
    Buffer.concat([key, checkOf(key)])
        .toString("hex")
        .toUpperCase()
        .match(/.{8}/g)!
        .join("-");

export const fromRecoveryKey = (text: string): Buffer => {
    const bytes = Buffer.from(text.replace(/[\s-]/g, ""), "hex");
    const key = bytes.subarray(0, 32);
    if (bytes.length !== 36 || !checkOf(key).equals(bytes.subarray(32)))
        throw new Error("This isn't a recovery key: copy it again, whole");
    return key;
};
