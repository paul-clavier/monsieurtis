/**
 * The user's own terminals, one per session, in its folder. They are theirs, not
 * the agent's: nothing of a session reads them or writes in them.
 */
import type { IPty } from "node-pty";
import { spawn } from "node-pty";
import { chmodSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/** What is shown again when the panel is opened again. */
const MAX_KEPT = 200_000;

interface Terminal {
    pty: IPty;
    kept: string;
}

/** Package managers drop the permission that this program needs to start. */
const allowHelper = () => {
    const root = dirname(
        createRequire(import.meta.url).resolve("node-pty/package.json"),
    );
    const helper = join(
        root,
        "prebuilds",
        `${process.platform}-${process.arch}`,
        "spawn-helper",
    );
    if (existsSync(helper)) chmodSync(helper, 0o755);
};

const shellEnv = (): Record<string, string> => ({
    ...Object.fromEntries(
        Object.entries(process.env).filter(
            (entry): entry is [string, string] =>
                entry[1] !== undefined && !/^(ELECTRON|KUMA)_/.test(entry[0]),
        ),
    ),
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
    TERM_PROGRAM: "Kuma",
});

export class Terminals {
    private readonly terminals = new Map<string, Terminal>();

    /** `data` is null once the shell has ended. */
    constructor(
        private readonly onData: (id: string, data: string | null) => void,
    ) {}

    /** Starts it, or finds it again. Returns what it has printed so far. */
    open(id: string, folder: string, columns: number, rows: number): string {
        const known = this.terminals.get(id);
        if (known) {
            this.resize(id, columns, rows);
            return known.kept;
        }
        allowHelper();
        const pty = spawn(process.env.SHELL ?? "/bin/zsh", ["-l"], {
            name: "xterm-256color",
            cols: Math.max(2, columns),
            rows: Math.max(1, rows),
            cwd: existsSync(folder) ? folder : homedir(),
            env: shellEnv(),
        });
        const terminal: Terminal = { pty, kept: "" };
        this.terminals.set(id, terminal);
        pty.onData((data) => {
            terminal.kept = (terminal.kept + data).slice(-MAX_KEPT);
            this.onData(id, data);
        });
        pty.onExit(() => {
            if (this.terminals.get(id) !== terminal) return;
            this.terminals.delete(id);
            this.onData(id, null);
        });
        return "";
    }

    write(id: string, data: string) {
        this.terminals.get(id)?.pty.write(data);
    }

    resize(id: string, columns: number, rows: number) {
        this.terminals
            .get(id)
            ?.pty.resize(Math.max(2, columns), Math.max(1, rows));
    }

    close(id: string) {
        const terminal = this.terminals.get(id);
        this.terminals.delete(id);
        terminal?.pty.kill();
    }

    closeAll() {
        for (const id of [...this.terminals.keys()]) this.close(id);
    }
}
