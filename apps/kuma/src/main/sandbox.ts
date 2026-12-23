/**
 * The macOS sandbox a session's shell commands run in. It keeps the terminal
 * from reaching what the profile doesn't grant: CLIs that are turned off, the
 * logins of those CLIs, and Kuma's own data.
 */
export interface SandboxInput {
    blockedBinaries: string[];
    protectedPaths: string[];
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

const quote = (value: string) =>
    `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

const escapeRegex = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const sandboxProfile = (input: SandboxInput): string =>
    [
        "(version 1)",
        "(allow default)",
        "(deny appleevent-send)",
        ...[...ESCAPES, ...input.blockedBinaries].map(
            (name) => `(deny process-exec (regex #"/${escapeRegex(name)}$"))`,
        ),
        ...input.protectedPaths.map(
            (path) =>
                `(deny file-read* file-write* network-outbound (subpath ${quote(path)}))`,
        ),
        ...input.readablePaths.map(
            (path) => `(allow file-read* (subpath ${quote(path)}))`,
        ),
        ...input.allowedPaths.map(
            (path) => `(allow file-read* file-write* (subpath ${quote(path)}))`,
        ),
        "",
    ].join("\n");
