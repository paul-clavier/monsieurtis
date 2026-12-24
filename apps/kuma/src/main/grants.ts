/** What a profile lets a session do. Pure: everything here is tested. */
import type { Profile, ToolMode } from "#shared/types";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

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
    /** Searches go down the folders below `path`. */
    recursive: boolean;
}): FileDecision => {
    const { mode, path, folder, protectedPaths } = input;
    if (mode === "off")
        return { decision: "deny", reason: "Not allowed in this profile." };
    const insideOwn = input.ownFolder && isInside(folder, path);
    if (!insideOwn) {
        if (protectedPaths.some((p) => isInside(p, path)))
            return {
                decision: "deny",
                reason: "This path holds credentials or Kuma's own data.",
            };
        if (input.recursive && protectedPaths.some((p) => isInside(path, p)))
            return {
                decision: "deny",
                reason: "This folder contains credentials. Search a narrower one.",
            };
    }
    if (!isInside(folder, path)) return { decision: "ask" };
    return { decision: mode === "on" || input.ownFolder ? "allow" : "ask" };
};
