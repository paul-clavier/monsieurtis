/**
 * Pi's file tools, on this computer. What was allowed is a path: while a
 * session's commands run, they could put a link in its place before it is
 * opened. So a file is opened only if nothing moved on the way to it, and what
 * is written goes through the sandbox of those commands.
 */
import { agentEnv, AS_AGENT } from "#shared/sandbox-protocol";
import { spawn } from "node:child_process";
import {
    closeSync,
    constants,
    fstatSync,
    lstatSync,
    openSync,
    readdirSync,
    readFileSync,
    realpathSync,
    statSync,
} from "node:fs";
import { access } from "node:fs/promises";
import { dirname } from "node:path";
import { SANDBOX_EXEC } from "./sandbox";

const TRIES = 5;
const MOVED = "This path keeps changing: try again later";

/** Changes when anything is put in, or taken out of, a folder above `path`. */
const wayTo = (path: string): string => {
    const parent = dirname(path);
    const { ino, ctimeNs } = lstatSync(parent, { bigint: true });
    return `${parent === dirname(parent) ? "" : wayTo(parent)}/${ino}:${ctimeNs}`;
};

/** The way to `path`, or null if there is a link on it. */
const straightWay = (path: string): string | null =>
    realpathSync.native(path) === path ? wayTo(path) : null;

/** Does `look`, which has to be quick, on `path` and nowhere else. */
const surely = <T>(
    path: string,
    look: () => T,
    undo?: (result: T) => void,
): T => {
    for (let i = 0; i < TRIES; i++) {
        const before = straightWay(path);
        if (before === null) continue;
        const result = look();
        if (straightWay(path) === before) return result;
        undo?.(result);
    }
    throw new Error(MOVED);
};

/** Reads the file at `path`, a real path. */
export const readSurely = (path: string, max = Infinity): Buffer => {
    const file = surely(
        path,
        // Without waiting: it may be a pipe.
        () => openSync(path, constants.O_RDONLY | constants.O_NONBLOCK),
        closeSync,
    );
    try {
        const found = fstatSync(file);
        if (!found.isFile()) throw new Error("This isn't a file");
        if (found.size > max) throw new Error("This file is too large");
        return readFileSync(file);
    } finally {
        closeSync(file);
    }
};

/** What a file read whole may hold. */
const MAX_READ = 100 * 1024 * 1024;

const run = (
    command: string[],
    input = "",
    env: NodeJS.ProcessEnv = {},
): Promise<Buffer> =>
    new Promise((resolve, reject) => {
        // Not this process's variables: the session's commands could see them.
        const child = spawn(command[0]!, command.slice(1), { env });
        let errors = "";
        let size = 0;
        const output: Buffer[] = [];
        child.stdout.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_READ) child.kill("SIGKILL");
            else output.push(chunk);
        });
        child.stderr.on("data", (chunk: Buffer) => (errors += chunk));
        child.stdin.on("error", () => undefined);
        child.on("error", reject);
        child.on("close", (code) =>
            code === 0
                ? resolve(Buffer.concat(output))
                : reject(
                      new Error(
                          size > MAX_READ
                              ? "This file is too large"
                              : errors.trim() || "This didn't work",
                      ),
                  ),
        );
        child.stdin.end(input);
    });

interface FileTool {
    execute: (...args: never[]) => Promise<unknown>;
}

/** `path` is the real one: see `authorize`. */
const pathOf = (args: unknown[]) => (args[1] as { path: string }).path;

/**
 * For a search, which takes a while and is another program: what it found
 * counts if nothing moved meanwhile.
 */
const steady = <T extends FileTool>(tool: T): T => ({
    ...tool,
    execute: async (...args: never[]) => {
        for (let i = 0; i < TRIES; i++) {
            const before = straightWay(pathOf(args));
            const result = await tool.execute(...args).then(
                (value) => ({ value }),
                (error: unknown) => ({ error }),
            );
            if (before === null || straightWay(pathOf(args)) !== before)
                continue;
            if ("error" in result) throw result.error;
            return result.value;
        }
        throw new Error(MOVED);
    },
});

/**
 * How the file tools of a session that has a terminal work. Null without one,
 * where nothing runs beside them, or in a sandbox of its own.
 */
export const guardedFiles = (shell: string[] | null) => {
    if (shell?.[0] !== SANDBOX_EXEC) return null;
    const readFile = (path: string) =>
        Promise.resolve().then(() => readSurely(path));
    const writeFile = (path: string, content: string) =>
        run(
            [...shell, "/bin/sh", "-c", 'cat > "$1"', "write", path],
            content,
        ).then(() => undefined);
    return {
        read: {
            readFile,
            access: (path: string) => access(path, constants.R_OK),
        },
        ls: {
            exists: (path: string) =>
                access(path).then(
                    () => true,
                    () => false,
                ),
            stat: (path: string) => statSync(path),
            readdir: (path: string) => surely(path, () => readdirSync(path)),
        },
        edit: {
            readFile,
            writeFile,
            access: (path: string) =>
                access(path, constants.R_OK | constants.W_OK),
        },
        write: {
            writeFile,
            mkdir: (path: string) =>
                run([...shell, "/bin/mkdir", "-p", "--", path]).then(
                    () => undefined,
                ),
        },
        steady,
    };
};

/**
 * The same in a session's own sandbox, where Pi is another user than the
 * model's commands: its file tools do what these commands could, and no more.
 * Its searches do too: see `runner.ts`.
 */
export const agentFiles = () => {
    const asAgent = (command: string[], input?: string) =>
        run([...AS_AGENT, ...command], input, agentEnv());
    /** Pi tries a name's other spellings only when there is no such file. */
    const check = (path: string, flags: string[]) =>
        asAgent([
            "sh",
            "-c",
            'p=$1; shift; [ -e "$p" ] || { echo ENOENT >&2; exit 1; }; for f; do [ "$f" "$p" ] || { echo "Permission denied" >&2; exit 1; }; done',
            "check",
            path,
            ...flags,
        ]).then(
            () => undefined,
            (error: Error) => {
                throw error.message === "ENOENT"
                    ? Object.assign(new Error("No such file or directory"), {
                          code: "ENOENT",
                      })
                    : error;
            },
        );
    const readFile = (path: string) => asAgent(["cat", "--", path]);
    const writeFile = (path: string, content: string) =>
        asAgent(
            ["sh", "-c", 'umask 002; cat > "$1"', "write", path],
            content,
        ).then(() => undefined);
    return {
        read: { readFile, access: (path: string) => check(path, ["-r"]) },
        ls: {
            exists: (path: string) =>
                check(path, []).then(
                    () => true,
                    () => false,
                ),
            stat: (path: string) => statSync(path),
            readdir: async (path: string) =>
                (
                    await asAgent([
                        "find",
                        path,
                        "-mindepth",
                        "1",
                        "-maxdepth",
                        "1",
                        "-printf",
                        "%f\\0",
                    ])
                )
                    .toString()
                    .split("\0")
                    .filter(Boolean),
        },
        edit: {
            readFile,
            writeFile,
            access: (path: string) => check(path, ["-r", "-w"]),
        },
        write: {
            writeFile,
            mkdir: (path: string) =>
                asAgent(["mkdir", "-p", "--", path]).then(() => undefined),
        },
        steady: <T extends FileTool>(tool: T): T => tool,
    };
};
