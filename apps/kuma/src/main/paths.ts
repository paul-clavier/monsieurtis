import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const root = process.env.KUMA_HOME ?? join(homedir(), ".kuma");

/** Everything Kuma keeps on this computer. */
export const paths = {
    root,
    db: join(root, "kuma.db"),
    /** Pi's own configuration, kept apart from a `~/.pi` of the user's. */
    pi: join(root, "pi"),
    /** Pi's conversations, one file per session. */
    sessions: join(root, "sessions"),
    /** The folders of the sessions started without one. */
    workspaces: join(root, "workspaces"),
    skills: join(root, "skills"),
    tools: join(root, "tools"),
    bin: join(root, "bin"),
    /** Chromium, and the profile it keeps the user's sign-ins in. */
    browsers: join(root, "browsers"),
    browserProfile: join(root, "browser-profile"),
    runtime: join(root, "runtime"),
    /** What a program needs as a file for a moment. Emptied at each start. */
    passing: join(root, "runtime", "passing"),
    /** Kuma's own gh, git and kubectl. */
    programs: join(root, "programs"),
    /** A new version of the app, while it is downloaded. */
    updates: join(root, "updates"),
    /** What the user gave each session with a message. */
    attachments: join(root, "attachments"),
    /** A home folder for each access, apart from the user's. */
    accesses: join(root, "accesses"),
};

export const createFolders = () => {
    mkdirSync(paths.root, { recursive: true, mode: 0o700 });
    rmSync(paths.passing, { recursive: true, force: true });
    for (const path of Object.values(paths))
        if (path !== paths.db) mkdirSync(path, { recursive: true });
};

/** A folder to delete right after, where no session's terminal can look. */
export const passingFolder = (): string => {
    mkdirSync(paths.passing, { recursive: true, mode: 0o700 });
    return mkdtempSync(join(paths.passing, "kuma-"));
};

export const expandHome = (path: string): string =>
    path === "~" || path.startsWith("~/")
        ? join(homedir(), path.slice(1))
        : path;

/**
 * An app opened from the Dock gets a bare PATH, without Homebrew or mise.
 * Asks the user's login shell for the real one.
 */
export const loadShellPath = async (): Promise<void> => {
    if (process.platform === "win32") return;
    try {
        const { stdout } = await promisify(execFile)(
            process.env.SHELL ?? "/bin/zsh",
            ["-ilc", 'printf "<<%s>>" "$PATH"'],
            { timeout: 5000 },
        );
        const found = /<<(.+)>>/s.exec(stdout)?.[1];
        if (found) process.env.PATH = found;
    } catch {
        process.env.PATH = `${process.env.PATH ?? ""}:/opt/homebrew/bin:/usr/local/bin`;
    }
};
