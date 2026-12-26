import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * The macOS sandbox a session's shell commands run in, and the CLIs of its
 * accesses. It keeps them from the user's own logins and from Kuma's data.
 */
export interface SandboxInput {
    protectedPaths: string[];
    /** To be read, not changed: see `startupPaths`. */
    startupPaths: string[];
    /** Inside a protected path, but only to be read. */
    readablePaths: string[];
    /** Inside a protected path, but this session's to use. */
    allowedPaths: string[];
}

/**
 * Ways out of the sandbox: each has another process, outside of it, run
 * something or read the keychain.
 */
const ESCAPES = [
    "osascript",
    "open",
    "launchctl",
    "security",
    "crontab",
    "at",
    "batch",
];

/** Who hands out what the keychain holds, and the SSH agent's socket. */
const KEYCHAIN = [
    '(deny mach-lookup (global-name "com.apple.SecurityServer"))',
    '(deny mach-lookup (global-name "com.apple.securityd.xpc"))',
    '(deny network-outbound (regex #"/com\\.apple\\.launchd\\.[^/]+/Listeners$"))',
];

const quote = (value: string) =>
    `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

const escapeRegex = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const ancestors = (path: string): string[] => {
    const parent = dirname(path);
    return parent === path ? [] : [parent, ...ancestors(parent)];
};

export const sandboxProfile = (input: SandboxInput): string =>
    [
        "(version 1)",
        "(allow default)",
        "(deny appleevent-send)",
        // An app or a job that macOS starts is outside of any sandbox.
        "(deny lsopen)",
        "(deny job-creation)",
        ...KEYCHAIN,
        ...ESCAPES.map(
            (name) => `(deny process-exec (regex #"/${escapeRegex(name)}$"))`,
        ),
        ...input.protectedPaths.map(
            (path) =>
                `(deny file-read* file-write* network-outbound (subpath ${quote(path)}))`,
        ),
        ...input.startupPaths.map(
            (path) => `(deny file-write* (subpath ${quote(path)}))`,
        ),
        // Moved, a folder would take what is in it out of these rules.
        ...[
            ...new Set(
                [...input.protectedPaths, ...input.startupPaths].flatMap(
                    ancestors,
                ),
            ),
        ].map((path) => `(deny file-write-unlink (literal ${quote(path)}))`),
        // Git looks at each folder above the one it works in.
        ...[...input.readablePaths, ...input.allowedPaths]
            .flatMap(ancestors)
            .map(
                (path) => `(allow file-read-metadata (literal ${quote(path)}))`,
            ),
        ...input.readablePaths.map(
            (path) => `(allow file-read* (subpath ${quote(path)}))`,
        ),
        ...input.allowedPaths.map(
            (path) => `(allow file-read* file-write* (subpath ${quote(path)}))`,
        ),
        "",
    ].join("\n");

/** In one step: a command that starts right now may be reading it. */
export const writeProfile = (file: string, profile: string) => {
    if (existsSync(file) && readFileSync(file, "utf8") === profile) return;
    writeFileSync(`${file}.new`, profile);
    renameSync(`${file}.new`, file);
};

const shellQuote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;

export const SANDBOX_EXEC = "/usr/bin/sandbox-exec";

/** What the commands of a session's terminal are run by. */
export const sandboxShell = (file: string): string[] => [
    SANDBOX_EXEC,
    "-f",
    file,
];

/** A shell command, as one that `shell` runs. */
export const sandboxed = (shell: string[], command: string): string =>
    `exec ${[...shell, "/bin/bash", "-c", command].map(shellQuote).join(" ")}`;
