/** Where the sessions' Pi processes run: on this computer, or in sandboxes. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { terminalEnv } from "./claude-tools";
import type { ConnectorHub } from "./connectors/hub";
import { paths } from "./paths";
import type { StoredSession } from "./store";

export interface Launch {
    args: string[];
    cwd: string;
    env: Record<string, string>;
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
    sessionFile: (file: string) => string;
    launch: (
        session: StoredSession,
        launch: Launch,
        handlers: PiHandlers,
    ) => PiLink;
    /** Resolves once the session's last process has handed over its file. */
    ended?: (sessionId: string) => Promise<void>;
    /** Deletes what a session leaves behind. */
    remove: (sessionId: string) => void;
}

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
    launch: (_session, { args, cwd, env }, handlers) => {
        if (!existsSync(cwd)) throw new Error(`Folder not found: ${cwd}`);
        // Electron's own binary is a Node, so none has to be installed.
        const child = spawn(process.execPath, [options.piCli, ...args], {
            cwd,
            env: { ...env, ELECTRON_RUN_AS_NODE: "1" },
            stdio: ["pipe", "pipe", "pipe"],
        });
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
    remove: (id) => {
        rmSync(join(paths.runtime, `${id}.sb`), { force: true });
        rmSync(join(paths.workspaces, id), { recursive: true, force: true });
    },
});
