/** What a profile lets a session do. Pure: everything here is tested. */
import { LIGHT_PROFILE, MEMORY } from "#shared/mentions";
import type { Profile, ToolMode } from "#shared/types";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expandHome } from "./paths";

/** The Light profile, with what the user mentioned in the session. */
export const withMentions = (profile: Profile, mentions: string[]): Profile => {
    if (profile.id !== LIGHT_PROFILE || mentions.length === 0) return profile;
    const connectors = { ...profile.connectors };
    const skills = { ...profile.skills };
    for (const mention of mentions)
        if (mention.startsWith("/")) skills[mention.slice(1)] = true;
        else if (mention !== MEMORY)
            connectors[mention] = {
                tools: {},
                ...connectors[mention],
                enabled: true,
            };
    return {
        ...profile,
        connectors,
        skills,
        memory: profile.memory || mentions.includes(MEMORY),
    };
};

/** A side chat answers questions: it looks in the folder, and changes nothing. */
export const sideChatProfile = (profile: Profile): Profile => ({
    ...profile,
    memory: false,
    includeAll: false,
    skills: {},
    connectors: {
        files: {
            enabled: profile.connectors.files?.enabled ?? profile.includeAll,
            tools: {
                read:
                    profile.connectors.files?.tools.read ??
                    profile.connectors.files?.packages?.read ??
                    "on",
                change: "off",
            },
        },
    },
});

export const hasSkill = (
    profile: Pick<Profile, "includeAll" | "skills">,
    name: string,
): boolean => profile.skills[name] ?? profile.includeAll;

export const isInside = (parent: string, path: string): boolean => {
    const rel = relative(parent, path);
    return rel === "" || (!rel.startsWith("..") && !rel.startsWith("/"));
};

/** Follows links, for a path that may not exist yet. */
export const realPath = (path: string): string => {
    const absolute = resolve(path);
    if (existsSync(absolute)) return realpathSync.native(absolute);
    const parent = dirname(absolute);
    return parent === absolute
        ? absolute
        : join(realPath(parent), basename(absolute));
};

/** The spellings that Pi tries for a name that isn't there. */
const spellings = (path: string): string[] =>
    [
        path,
        path.replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " "),
    ].flatMap((p) => [
        p,
        p.replace(/ (AM|PM)\./gi, "\u202F$1."),
        p.normalize("NFD"),
        p.replace(/'/g, "\u2019"),
        p.normalize("NFD").replace(/'/g, "\u2019"),
    ]);

/**
 * The real path of what a file tool was asked for. It is the only one that is
 * decided on and then opened: two readings of a name would be a way around.
 */
export const namedPath = (
    given: string,
    folder: string,
    /** For something that should be there. */
    existing: boolean,
): string => {
    const at = (name: string) => resolve(folder, expandHome(name));
    const written = /^file:/i.test(given) ? fileURLToPath(given) : given;
    const names = [written, written.replace(/^@/, "")];
    const found = existing
        ? names.flatMap(spellings).find((name) => existsSync(at(name)))
        : undefined;
    return realPath(at(found ?? written));
};

/** This computer's disk doesn't tell "a" from "A". */
export const isAt = (parent: string, path: string) =>
    isInside(parent.toLowerCase(), path.toLowerCase());

export type FileDecision =
    | { decision: "allow" }
    | { decision: "ask" }
    | { decision: "deny"; reason: string };

/** Whether a file tool may touch a path. `path` and `folder` are real paths. */
export const decideFile = (input: {
    mode: ToolMode;
    path: string;
    folder: string;
    /** The session's own empty folder: nothing of the user's is in it. */
    ownFolder: boolean;
    protectedPaths: string[];
    /** Set for a change: what other programs run by themselves. */
    startupPaths?: string[];
    /** Searches go down the folders below `path`. */
    recursive: boolean;
}): FileDecision => {
    const { mode, path, folder, protectedPaths } = input;
    if (mode === "off")
        return { decision: "deny", reason: "Not allowed in this profile." };
    if (input.startupPaths?.some((p) => isAt(p, path)))
        return {
            decision: "deny",
            reason: "Programs of this computer start from this file: only the user changes it.",
        };
    const insideOwn = input.ownFolder && isInside(folder, path);
    if (!insideOwn) {
        if (protectedPaths.some((p) => isAt(p, path)))
            return {
                decision: "deny",
                reason: "This path holds credentials or Kuma's own data.",
            };
        if (input.recursive && protectedPaths.some((p) => isAt(path, p)))
            return {
                decision: "deny",
                reason: "This folder contains credentials. Search a narrower one.",
            };
    }
    if (!isInside(folder, path)) return { decision: "ask" };
    return { decision: mode === "on" || input.ownFolder ? "allow" : "ask" };
};
