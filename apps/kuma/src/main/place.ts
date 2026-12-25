/** Where the sessions' Pi processes run: on this computer, or in sandboxes. */
import { MAX_FILE } from "#shared/attachments";
import type { Workspace } from "#shared/types";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Writable } from "node:stream";
import { attachmentsOf } from "./attachments";
import { terminalEnv } from "./claude-tools";
import type { ConnectorHub } from "./connectors/hub";
import { readSurely } from "./file-tools";
import { isAt, isInside, namedPath, realPath } from "./grants";
import { protectedPaths } from "./laptop-logins";
import { paths } from "./paths";
import type { StoredSession } from "./store";

export interface Launch {
    args: string[];
    cwd: string;
    env: Record<string, string>;
    /** Variables too, but that no other program can read. */
    secrets: Record<string, string>;
    /** What the process is known by at the bridge. */
    token: string;
}

export interface PiHandlers {
    onOutput: (chunk: Buffer) => void;
    onErrors: (text: string) => void;
    /** `reason` is null when only what Pi wrote can tell. */
    onExit: (reason: string | null) => void;
}

export interface PiLink {
    write: (text: string) => void;
    kill: () => void;
}

export interface Place {
    /** As the Pi process sees them. */
    pi: string;
    sessions: string;
    extension: string;
    bridgeUrl: () => string;
    folder: (session: StoredSession) => string;
    env: (session: StoredSession) => Record<string, string>;
    /** Where Kuma reads the conversation that Pi keeps in `file`. */
    sessionFile: (file: string, sessionId: string) => string;
    launch: (
        session: StoredSession,
        launch: Launch,
        handlers: PiHandlers,
    ) => PiLink;
    /** Where the agent finds a file that the user gave the session. */
    attachment: (sessionId: string, name: string) => string;
    /** New ones are there, for a process that may be running. */
    deliver?: (sessionId: string) => void;
    /** What the window shows of a folder that isn't on this computer. */
    away?: {
        workspace: (session: StoredSession) => Promise<Workspace>;
        diff: (session: StoredSession, path: string) => Promise<string>;
    };
    /** A file of the session's folder. */
    readFile: (session: StoredSession, path: string) => Promise<Buffer>;
    /** Resolves once the session's last process has handed over its file. */
    ended?: (sessionId: string) => Promise<void>;
    /** Deletes what a session leaves behind. */
    remove: (sessionId: string) => void;
}

/**
 * Any program of the user can read the environment that another was started
 * with. So Pi gets its secrets by a pipe, and puts them in its own.
 */
const TAKE_SECRETS = `data:text/javascript,${encodeURIComponent(
    'import { closeSync, readFileSync } from "node:fs";' +
        'Object.assign(process.env, JSON.parse(readFileSync(3, "utf8")));' +
        "closeSync(3);",
)}`;

export const thisComputer = (options: {
    piCli: string;
    extension: string;
    bridgeUrl: () => string;
    hub: () => ConnectorHub;
}): Place => ({
    pi: paths.pi,
    sessions: paths.sessions,
    extension: options.extension,
    bridgeUrl: options.bridgeUrl,
    sessionFile: (file) => file,
    folder: (session) => {
        if (session.folder) return session.folder;
        const own = join(paths.workspaces, session.id);
        mkdirSync(own, { recursive: true });
        return own;
    },
    env: (session) => terminalEnv(options.hub(), session),
    launch: (_session, { args, cwd, env, secrets }, handlers) => {
        if (!existsSync(cwd)) throw new Error(`Folder not found: ${cwd}`);
        // Electron's own binary is a Node, so none has to be installed.
        const child = spawn(
            process.execPath,
            ["--import", TAKE_SECRETS, options.piCli, ...args],
            {
                cwd,
                env: { ...env, ELECTRON_RUN_AS_NODE: "1" },
                stdio: ["pipe", "pipe", "pipe", "pipe"],
            },
        );
        const pipe = child.stdio[3] as Writable;
        pipe.on("error", () => undefined);
        pipe.end(JSON.stringify(secrets));
        let exited = false;
        child.stdout.on("data", handlers.onOutput);
        child.stderr.on("data", (chunk: Buffer) =>
            handlers.onErrors(chunk.toString()),
        );
        child.stdin.on("error", () => undefined);
        child.on("error", (error) => handlers.onExit(error.message));
        child.on("close", () => {
            exited = true;
            handlers.onExit(null);
        });
        return {
            write: (text) => child.stdin.write(text),
            kill: () => {
                child.kill("SIGTERM");
                setTimeout(() => {
                    if (!exited) child.kill("SIGKILL");
                }, 3000).unref();
            },
        };
    },
    attachment: (id, name) => join(attachmentsOf(id), name),
    readFile: async (session, path) => {
        const folder = realPath(
            session.folder ?? join(paths.workspaces, session.id),
        );
        const file = namedPath(path, folder, true);
        if (!isInside(folder, file))
            throw new Error("This file isn't in the session's folder");
        const own = !session.folder;
        if (!own && protectedPaths().some((p) => isAt(p, file)))
            throw new Error("This path holds credentials or Kuma's own data.");
        return readSurely(file, MAX_FILE);
    },
    remove: (id) => {
        rmSync(join(paths.runtime, `${id}.sb`), { force: true });
        rmSync(join(paths.workspaces, id), { recursive: true, force: true });
    },
});
