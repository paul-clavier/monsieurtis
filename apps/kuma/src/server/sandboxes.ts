/**
 * The server's end of the sandboxes: one for each running session. A sandbox
 * calls back with a pass that works once, and only its own session's requests
 * are answered on that connection.
 */
import type { FromSandbox, ToSandbox } from "#shared/sandbox-protocol";
import {
    assemble,
    BRIDGE_TOKEN,
    pieces,
    SANDBOX,
} from "#shared/sandbox-protocol";
import { randomBytes } from "node:crypto";
import {
    closeSync,
    existsSync,
    ftruncateSync,
    mkdirSync,
    openSync,
    readFileSync,
    writeSync,
} from "node:fs";
import type { IncomingMessage } from "node:http";
import { request } from "node:http";
import { basename, join } from "node:path";
import type { WebSocket } from "ws";
import type { PiHandlers, PiLink } from "../main/place";

const CONNECT_MS = 60_000;
const SESSION_FILE = /^[\w.-]+\.jsonl$/;
const PATHS = new Set([
    "/openrouter/chat/completions",
    "/session/tools",
    "/session/call",
    "/session/authorize",
]);

/** Starts and ends the machines themselves. */
export interface Machines {
    start: (input: {
        sessionId: string;
        env: { KUMA_SERVER: string; KUMA_PASS: string };
    }) => Promise<string>;
    stop: (machine: string) => Promise<void>;
}

interface Waiting {
    connected: (socket: WebSocket) => void;
}

export class Sandboxes {
    private readonly waiting = new Map<string, Waiting>();
    /** A session's next sandbox needs what the previous one had to say. */
    private readonly ending = new Map<string, Promise<void>>();

    constructor(
        private readonly options: {
            machines: Machines;
            /** Where sandboxes call, `wss://…`. */
            url: string;
            /** The bridge of this process. */
            bridge: () => string;
            /** Where the conversations are kept. */
            sessions: string;
        },
    ) {}

    expects(pass: string | undefined): boolean {
        return pass !== undefined && this.waiting.has(pass);
    }

    /** False: this pass isn't one, or was used. */
    connect(pass: string | undefined, socket: WebSocket): boolean {
        const waiting = pass && this.waiting.get(pass);
        if (!waiting) return false;
        this.waiting.delete(pass);
        waiting.connected(socket);
        return true;
    }

    launch(
        session: { id: string; piFile: string | null },
        input: {
            args: string[];
            env: Record<string, string>;
            /** Pi's configuration, by name. */
            files: Record<string, string>;
            /** What this session's requests are known by at the bridge. */
            token: string;
        },
        handlers: PiHandlers,
    ): PiLink {
        const pass = randomBytes(32).toString("base64url");
        const early: ToSandbox[] = [];
        const asks = new Map<number, AbortController>();
        let socket: WebSocket | null = null;
        let machine: string | null = null;
        let over = false;
        const isOver = () => over;
        let finished: () => void;
        const before = this.ending.get(session.id);
        const done = new Promise<void>((resolve) => (finished = resolve));
        this.ending.set(session.id, done);
        void done.then(() => {
            if (this.ending.get(session.id) === done)
                this.ending.delete(session.id);
        });

        const say = (message: ToSandbox) => {
            if (!socket) early.push(message);
            else if (socket.readyState === socket.OPEN)
                for (const piece of pieces(message)) socket.send(piece);
        };
        const finish = (reason: string | null) => {
            if (over) return;
            over = true;
            clearTimeout(timer);
            this.waiting.delete(pass);
            for (const ask of asks.values()) ask.abort();
            socket?.close();
            void (machine ? this.options.machines.stop(machine) : before)
                ?.catch(noop)
                .then(finished);
            if (!machine && !before) finished();
            handlers.onExit(reason);
        };
        const timer = setTimeout(
            () => finish("The sandbox didn't start"),
            CONNECT_MS,
        );

        const receive = (message: FromSandbox) => {
            switch (message.type) {
                case "output":
                    return handlers.onOutput(
                        Buffer.from(message.data, "base64"),
                    );
                case "errors":
                    return message.text
                        ? handlers.onErrors(message.text)
                        : undefined;
                case "session":
                    return this.save(session.id, message);
                case "ask":
                    return void this.answer(message, input.token, asks, say);
                case "ask-cancel":
                    return asks.get(message.id)?.abort();
                case "exit":
                    return finish(message.reason);
            }
        };

        this.waiting.set(pass, {
            connected: (connected) => {
                clearTimeout(timer);
                socket = connected;
                const put = assemble<FromSandbox>(receive);
                connected.on("message", (data) => {
                    try {
                        put(String(data));
                    } catch (error) {
                        finish((error as Error).message);
                    }
                });
                connected.on("close", () => finish("The sandbox stopped"));
                connected.on("error", noop);
                say({
                    type: "start",
                    args: input.args,
                    // The token stays here: the runner makes up its own.
                    env: Object.fromEntries(
                        Object.entries(input.env).map(([name, value]) => [
                            name,
                            value.replaceAll(input.token, BRIDGE_TOKEN),
                        ]),
                    ),
                    files: {
                        ...Object.fromEntries(
                            Object.entries(input.files).map(([name, text]) => [
                                join(SANDBOX.pi, name),
                                Buffer.from(text).toString("base64"),
                            ]),
                        ),
                        ...this.conversation(session),
                    },
                });
                for (const message of early.splice(0)) say(message);
            },
        });

        void (async () => {
            await before;
            if (isOver()) return;
            const started = await this.options.machines.start({
                sessionId: session.id,
                env: { KUMA_SERVER: this.options.url, KUMA_PASS: pass },
            });
            // Stopped in the meantime.
            if (isOver()) await this.options.machines.stop(started);
            else machine = started;
        })().catch((error: Error) => finish(error.message));

        return {
            write: (text: string) => say({ type: "input", text }),
            kill: () => {
                if (!socket) return finish(null);
                say({ type: "stop" });
                setTimeout(() => finish(null), 8000).unref();
            },
        };
    }

    /** Resolves once no sandbox of this session is left. */
    async ended(sessionId: string) {
        await this.ending.get(sessionId);
    }

    /** Pi's file of this session, as kept here. */
    private conversation(session: { piFile: string | null }) {
        const file = session.piFile;
        if (!file || !existsSync(file)) return {};
        return {
            [join(SANDBOX.sessions, basename(file))]:
                readFileSync(file).toString("base64"),
        };
    }

    private save(
        sessionId: string,
        { name, at, data }: Extract<FromSandbox, { type: "session" }>,
    ) {
        // It names its own file, never another session's.
        if (!SESSION_FILE.test(name) || !name.includes(sessionId))
            throw new Error("Unexpected file from the sandbox");
        mkdirSync(this.options.sessions, { recursive: true });
        const file = join(this.options.sessions, name);
        const fd = openSync(file, existsSync(file) ? "r+" : "w");
        try {
            if (at === 0) ftruncateSync(fd, 0);
            writeSync(fd, Buffer.from(data, "base64"), 0, undefined, at);
        } finally {
            closeSync(fd);
        }
    }

    private async answer(
        { id, path, body }: Extract<FromSandbox, { type: "ask" }>,
        token: string,
        asks: Map<number, AbortController>,
        say: (message: ToSandbox) => void,
    ) {
        if (!PATHS.has(path)) {
            say({ type: "answer", id, status: 404, headers: {} });
            return say({ type: "answer-end", id });
        }
        const abort = new AbortController();
        asks.set(id, abort);
        try {
            const reply = await post(
                `${this.options.bridge()}${path}`,
                token,
                Buffer.from(body, "base64"),
                abort.signal,
            );
            say({
                type: "answer",
                id,
                status: reply.statusCode ?? 500,
                headers: {
                    "content-type":
                        reply.headers["content-type"] ?? "application/json",
                    ...(reply.headers["retry-after"]
                        ? { "retry-after": reply.headers["retry-after"] }
                        : {}),
                },
            });
            for await (const chunk of reply)
                say({
                    type: "answer-data",
                    id,
                    data: (chunk as Buffer).toString("base64"),
                });
            say({ type: "answer-end", id });
        } catch {
            if (!abort.signal.aborted)
                say({ type: "answer-end", id, failed: true });
        } finally {
            asks.delete(id);
        }
    }
}

const noop = () => undefined;

/** `fetch` gives up after five minutes; an approval can take longer. */
const post = (
    url: string,
    token: string,
    body: Buffer,
    signal: AbortSignal,
): Promise<IncomingMessage> =>
    new Promise((resolve, reject) => {
        const call = request(
            url,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                    "Content-Length": body.length,
                },
                signal,
            },
            resolve,
        );
        call.on("error", reject);
        call.end(body);
    });
