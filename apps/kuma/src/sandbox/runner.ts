/**
 * Runs in a session's sandbox, as root: it calls Kuma's server, starts Pi and
 * passes on what they say. What Pi asks Kuma for goes through the same
 * connection, so no address and no key is in the sandbox. The model's commands
 * run as another user, who can't look into this process nor into Pi.
 */
import { MAX_FILE } from "#shared/attachments";
import type { FromSandbox, Task, ToSandbox } from "#shared/sandbox-protocol";
import {
    assemble,
    BRIDGE_TOKEN,
    BRIDGE_URL,
    pieces,
    SANDBOX,
} from "#shared/sandbox-protocol";
import type { ChildProcess } from "node:child_process";
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
    chmodSync,
    chownSync,
    closeSync,
    existsSync,
    mkdirSync,
    openSync,
    readdirSync,
    readSync,
    statSync,
    writeFileSync,
} from "node:fs";
import type { ServerResponse } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join, resolve as resolvePath } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { readDiff, readWorkspace } from "../main/changes";

const PI = "/kuma/node_modules/@earendil-works/pi-coding-agent/dist/cli.js";
const AGENT_UID = 1000;
const SAVE_MS = 300;
const PING_MS = 20_000;
const PART = 512 * 1024;
const MAX_BODY = 50 * 1024 * 1024;

// Shared with the commands' user, through the folder's group.
process.umask(0o002);

const server = process.env.KUMA_SERVER!;
const socket = new WebSocket(server, {
    headers: { Authorization: `Bearer ${process.env.KUMA_PASS}` },
} as never);

const say = (message: FromSandbox) => {
    if (socket.readyState === WebSocket.OPEN)
        for (const piece of pieces(message)) socket.send(piece);
};

// ---- what Pi asks Kuma for ------------------------------------------------

const token = randomBytes(32).toString("base64url");
const asked = new Map<number, ServerResponse>();
let nextAsk = 0;

const bridge = createServer((request, response) => {
    if (request.headers.authorization !== `Bearer ${token}`)
        return void response.writeHead(401).end();
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BODY) request.destroy();
        else chunks.push(chunk);
    });
    request.on("end", () => {
        const id = nextAsk++;
        asked.set(id, response);
        response.on("close", () => {
            if (asked.delete(id)) say({ type: "ask-cancel", id });
        });
        say({
            type: "ask",
            id,
            path: request.url ?? "/",
            body: Buffer.concat(chunks).toString("base64"),
        });
    });
});
// An approval can take hours.
bridge.requestTimeout = 0;
const listening = new Promise<void>((resolve) =>
    bridge.listen(0, "127.0.0.1", resolve),
);

// ---- the conversation's file ----------------------------------------------

const sent = new Map<string, number>();
let saving: NodeJS.Timeout | null = null;

const save = () => {
    if (saving) clearTimeout(saving);
    saving = null;
    for (const name of readdirSync(SANDBOX.sessions)) {
        if (!name.endsWith(".jsonl")) continue;
        const file = join(SANDBOX.sessions, name);
        const { size } = statSync(file);
        let at = sent.get(name) ?? 0;
        if (size === at) continue;
        // Shorter: Pi wrote it again.
        if (size < at) at = 0;
        const fd = openSync(file, "r");
        const part = Buffer.alloc(PART);
        for (let read; (read = readSync(fd, part, 0, PART, at)) > 0; at += read)
            say({
                type: "session",
                name,
                at,
                data: part.subarray(0, read).toString("base64"),
            });
        closeSync(fd);
        sent.set(name, at);
    }
};

// ---- Pi -------------------------------------------------------------------

let pi: ChildProcess | null = null;
/** What came before Pi was there to read it. */
const early: string[] = [];

const end = (reason: string | null) => {
    if (!pi) return;
    pi = null;
    save();
    // The server says when this sandbox is of no more use, by hanging up.
    say({ type: "exit", reason });
};

const start = (
    port: number,
    { args, env, files }: Extract<ToSandbox, { type: "start" }>,
) => {
    const own = (text: string) =>
        text
            .replaceAll(BRIDGE_URL, `http://127.0.0.1:${port}`)
            .replaceAll(BRIDGE_TOKEN, token);

    for (const folder of [SANDBOX.pi, SANDBOX.sessions]) {
        mkdirSync(folder, { recursive: true });
        chmodSync(folder, 0o700);
    }
    for (const [path, data] of Object.entries(files)) {
        mkdirSync(dirname(path), { recursive: true });
        const content = Buffer.from(data, "base64");
        const config = dirname(path) === SANDBOX.pi;
        writeFileSync(path, config ? own(content.toString()) : content);
        if (dirname(path) === SANDBOX.sessions)
            sent.set(path.slice(SANDBOX.sessions.length + 1), content.length);
    }
    pi = spawn(process.execPath, [PI, ...args], {
        cwd: SANDBOX.work,
        env: {
            HOME: SANDBOX.home,
            LANG: "C.UTF-8",
            PATH: process.env.PATH,
            USER: "agent",
            ...Object.fromEntries(
                Object.entries(env).map(([name, value]) => [name, own(value)]),
            ),
        },
        stdio: ["pipe", "pipe", "pipe"],
    });
    pi.stdout!.on("data", (chunk: Buffer) => {
        say({ type: "output", data: chunk.toString("base64") });
        saving ??= setTimeout(save, SAVE_MS);
    });
    pi.stderr!.on("data", (chunk: Buffer) =>
        say({ type: "errors", text: chunk.toString() }),
    );
    pi.stdin!.on("error", () => undefined);
    const started = pi;
    pi.on("error", (error) => pi === started && end(error.message));
    pi.on("close", () => pi === started && end(null));
    for (const text of early.splice(0)) pi.stdin!.write(text);
};

const stop = () => {
    const stopped = pi;
    stopped?.kill("SIGTERM");
    setTimeout(() => stopped?.kill("SIGKILL"), 3000).unref();
};

// ---- what the user looks at ------------------------------------------------

/** Runs a program as the user that the model's commands run as. */
const AS_AGENT = [
    "--reuid=agent",
    "--regid=agent",
    "--init-groups",
    "--no-new-privs",
    "--inh-caps=-all",
];
const AGENT_ENV = {
    HOME: SANDBOX.home,
    LANG: "C.UTF-8",
    PATH: process.env.PATH,
    USER: "agent",
};

const asAgent = (
    cwd: string,
    args: string[],
    maxBuffer = 32 * 1024 * 1024,
): Promise<Buffer> =>
    new Promise((resolve, reject) =>
        execFile(
            "setpriv",
            [...AS_AGENT, ...args],
            { cwd, env: AGENT_ENV, encoding: "buffer", maxBuffer },
            (error, stdout, stderr) =>
                error
                    ? reject(
                          new Error(stderr.toString().trim() || error.message),
                      )
                    : resolve(stdout),
        ),
    );

const git = async (folder: string, args: string[]) =>
    (await asAgent(folder, ["git", ...args])).toString();

/** The repository worked in last: the folder itself, or one inside. */
const repository = async (): Promise<string> => {
    const found = await asAgent(SANDBOX.work, [
        "find",
        SANDBOX.work,
        "-maxdepth",
        "3",
        "-name",
        ".git",
        "-prune",
        "-printf",
        "%T@ %h\n",
    ]);
    const [last] = found
        .toString()
        .split("\n")
        .filter(Boolean)
        .sort((a, b) => parseFloat(b) - parseFloat(a));
    return last ? last.slice(last.indexOf(" ") + 1) : SANDBOX.work;
};

const perform = async (task: Task): Promise<unknown> => {
    switch (task.name) {
        case "workspace":
            return {
                ...(await readWorkspace(git, await repository())),
                instructions: null,
            };
        case "diff":
            return readDiff(git, await repository(), task.path);
        case "file":
            // Not by this process, which could read more than the agent.
            return (
                await asAgent(
                    SANDBOX.work,
                    ["cat", "--", resolvePath(SANDBOX.work, task.path)],
                    MAX_FILE,
                )
            ).toString("base64");
    }
};

let terminal: ChildProcess | null = null;
let terminalDevice = "";

const sizeOf = (columns: number, rows: number) => [
    "cols",
    String(Math.max(2, Math.floor(columns))),
    "rows",
    String(Math.max(1, Math.floor(rows))),
];

let terminalSize: string[] = [];

/** Once there is a terminal, and a size that isn't its first one. */
const applySize = () => {
    if (terminalDevice && terminalSize.length > 0)
        execFile(
            "stty",
            ["-F", terminalDevice, ...terminalSize],
            () => undefined,
        );
};

const resizeTerminal = (columns: number, rows: number) => {
    terminalSize = sizeOf(columns, rows);
    applySize();
};

/** A shell on a terminal of its own, which `script` makes. */
const openTerminal = (columns: number, rows: number) => {
    const command = [
        // Its first line says which one it is, and isn't shown.
        "tty",
        `stty sane ${sizeOf(columns, rows).join(" ")}`,
        'chown agent "$(tty)"',
        `exec setpriv ${AS_AGENT.join(" ")} bash -i`,
    ].join("; ");
    const shell = spawn("script", ["-qfec", command, "/dev/null"], {
        cwd: SANDBOX.work,
        env: { ...AGENT_ENV, TERM: "xterm-256color", SHELL: "/bin/bash" },
        stdio: ["pipe", "pipe", "ignore"],
    });
    terminal = shell;
    terminalDevice = "";
    terminalSize = [];
    let first = "";
    const decoder = new StringDecoder("utf8");
    shell.stdout.on("data", (chunk: Buffer) => {
        let data = decoder.write(chunk);
        if (!terminalDevice) {
            first += data;
            const at = first.indexOf("\n");
            if (at < 0) return;
            terminalDevice = first.slice(0, at).trim();
            data = first.slice(at + 1);
            applySize();
        }
        if (data && terminal === shell) say({ type: "terminal", data });
    });
    shell.stdin.on("error", () => undefined);
    const over = () => {
        if (terminal !== shell) return;
        terminal = null;
        say({ type: "terminal", data: null });
    };
    shell.on("error", over);
    shell.on("close", over);
};

const attach = (files: Record<string, string>) => {
    if (Object.keys(files).length === 0) return;
    mkdirSync(SANDBOX.attachments, { recursive: true });
    for (const [name, data] of Object.entries(files)) {
        const file = join(SANDBOX.attachments, name);
        // The agent may have changed it since.
        if (!existsSync(file)) writeFileSync(file, Buffer.from(data, "base64"));
    }
};

const receive = (message: ToSandbox) => {
    switch (message.type) {
        case "start":
            return void listening.then(() =>
                start((bridge.address() as AddressInfo).port, message),
            );
        case "input":
            if (pi) pi.stdin!.write(message.text);
            else early.push(message.text);
            return;
        case "stop":
            return stop();
        case "attach":
            return attach(message.files);
        case "terminal":
            return openTerminal(message.columns, message.rows);
        case "terminal-input":
            return void terminal?.stdin?.write(message.data);
        case "terminal-size":
            return resizeTerminal(message.columns, message.rows);
        case "terminal-end":
            return void terminal?.kill("SIGTERM");
        case "task":
            return void perform(message.task).then(
                (result) => say({ type: "task-end", id: message.id, result }),
                (error: Error) =>
                    say({
                        type: "task-end",
                        id: message.id,
                        error: error.message.slice(0, 500),
                    }),
            );
        case "answer":
            return void asked
                .get(message.id)
                ?.writeHead(message.status, message.headers);
        case "answer-data":
            return void asked
                .get(message.id)
                ?.write(Buffer.from(message.data, "base64"));
        case "answer-end": {
            const response = asked.get(message.id);
            asked.delete(message.id);
            if (message.failed) response?.destroy();
            else response?.end();
        }
    }
};

// New files take the folder's group, so both users can change them.
chownSync(SANDBOX.work, AGENT_UID, AGENT_UID);
chmodSync(SANDBOX.work, 0o2775);

const put = assemble<ToSandbox>(receive);
socket.addEventListener("message", ({ data }) => put(String(data)));
socket.addEventListener("error", () => process.exit(1));
// Without Kuma there is nobody to work for.
socket.addEventListener("close", () => {
    pi?.kill("SIGKILL");
    process.exit();
});
// So that nothing on the way takes a long silence for the end.
setInterval(() => say({ type: "errors", text: "" }), PING_MS).unref();
process.on("SIGTERM", () => {
    save();
    process.exit();
});
