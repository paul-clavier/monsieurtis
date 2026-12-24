/**
 * Runs in a session's sandbox, as root: it calls Kuma's server, starts Pi and
 * passes on what they say. What Pi asks Kuma for goes through the same
 * connection, so no address and no key is in the sandbox. The model's commands
 * run as another user, who can't look into this process nor into Pi.
 */
import type { FromSandbox, ToSandbox } from "#shared/sandbox-protocol";
import {
    assemble,
    BRIDGE_TOKEN,
    BRIDGE_URL,
    pieces,
    SANDBOX,
} from "#shared/sandbox-protocol";
import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
    chmodSync,
    chownSync,
    closeSync,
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
import { dirname, join } from "node:path";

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
    save();
    say({ type: "exit", reason });
    socket.close();
    // It closes once all was sent; not for ever if the server is gone.
    setTimeout(() => process.exit(), 5000).unref();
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
    // New files take the folder's group, so both users can change them.
    chownSync(SANDBOX.work, AGENT_UID, AGENT_UID);
    chmodSync(SANDBOX.work, 0o2775);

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
    pi.on("error", (error) => end(error.message));
    pi.on("close", () => end(null));
    for (const text of early.splice(0)) pi.stdin!.write(text);
};

const stop = () => {
    if (!pi) return process.exit();
    pi.kill("SIGTERM");
    setTimeout(() => pi?.kill("SIGKILL"), 3000).unref();
};

const receive = (message: ToSandbox) => {
    switch (message.type) {
        case "start":
            return void bridge.listen(0, "127.0.0.1", () =>
                start((bridge.address() as AddressInfo).port, message),
            );
        case "input":
            if (pi) pi.stdin!.write(message.text);
            else early.push(message.text);
            return;
        case "stop":
            return stop();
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
process.on("SIGTERM", stop);
