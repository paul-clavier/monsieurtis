/**
 * The server's end of the sandboxes: one for each running session. A sandbox
 * calls back with a pass that works once, and only its own session's requests
 * are answered on that connection.
 */
import type { FromSandbox, Task, ToSandbox } from "#shared/sandbox-protocol";
import {
    assemble,
    BRIDGE_TOKEN,
    MAX_FROM_SANDBOX,
    pieces,
    SANDBOX,
} from "#shared/sandbox-protocol";
import { randomBytes } from "node:crypto";
import {
    closeSync,
    existsSync,
    fstatSync,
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
import { GEMINI_PATH } from "../main/bridge";
import type { PiHandlers, PiLink } from "../main/place";
import type { StoredSession } from "../main/store";

const CONNECT_MS = 60_000;
const SESSION_FILE = /^[\w.-]+\.jsonl$/;
export const isSessionFile = (name: string, sessionId: string) =>
    SESSION_FILE.test(name) && name.includes(sessionId);
const PATHS = new Set([
    "/openrouter/chat/completions",
    "/chatgpt/responses",
    "/groq/chat/completions",
    "/session/tools",
    "/session/call",
    "/session/authorize",
]);

/** Gemini's name the model, and end with what the bridge adds by itself. */
export const isOpenPath = (path: string) =>
    PATHS.has(path) || GEMINI_PATH.test(path.replace(/\?alt=sse$/, ""));

/** Starts and ends the machines themselves. */
export interface Machines {
    start: (input: {
        sessionId: string;
        env: { KUMA_SERVER: string; KUMA_PASS: string };
    }) => Promise<string>;
    stop: (machine: string) => Promise<void>;
}

/** What is needed of a session. */
type Kept = Pick<StoredSession, "id" | "piFile" | "parentId">;

/** Pi in a sandbox. */
interface Agent {
    token: string;
    handlers: PiHandlers;
    asks: Map<number, AbortController>;
}

/** One sandbox, from when it is asked for to when it is gone. */
interface Box {
    sessionId: string;
    socket: WebSocket | null;
    /** Made up once connected: they may need what an earlier one saved. */
    early: { agent: Agent | null; message: () => ToSandbox }[];
    agent: Agent | null;
    terminal: { kept: string; idle: NodeJS.Timeout; typedAt: number } | null;
    tasks: Map<
        number,
        { resolve: (result: unknown) => void; reject: (error: Error) => void }
    >;
    linger: NodeJS.Timeout | null;
    finish: (reason: string | null) => void;
    over: boolean;
}

/** After a look at its files, before a sandbox that does nothing else ends. */
const LINGER_MS = 30_000;
/** Sandboxes are paid for by the second: a forgotten terminal ends. */
const TERMINAL_IDLE_MS = 15 * 60_000;
/** How long what it prints counts as use, after the last key. */
const TERMINAL_ALONE_MS = 60 * 60_000;
const TASK_MS = 60_000;
/** What a terminal shows again when its panel is opened again. */
const MAX_KEPT = 200_000;

export class Sandboxes {
    private readonly waiting = new Map<string, (socket: WebSocket) => void>();
    private readonly boxes = new Map<string, Box>();
    /** A session's next sandbox needs what the previous one had to say. */
    private readonly ending = new Map<string, Promise<void>>();
    /** So does its next Pi. */
    private readonly agents = new Map<string, Promise<void>>();
    private nextTask = 0;

    constructor(
        private readonly options: {
            machines: Machines;
            /** Where sandboxes call, `wss://…`. */
            url: string;
            /** The bridge of this process. */
            bridge: () => string;
            /** Where the conversations are kept. */
            sessions: string;
            /** What the user gave a session; read, it is in base64, by name. */
            attachments: {
                names: (sessionId: string) => string[];
                read: (
                    sessionId: string,
                    names: string[],
                ) => Record<string, string>;
            };
            /** `data` is null once the shell has ended. */
            onTerminal: (sessionId: string, data: string | null) => void;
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
        waiting(socket);
        return true;
    }

    /** Whether something can be asked of it without starting one. */
    isUp(sessionId: string): boolean {
        return Boolean(this.boxes.get(sessionId)?.socket);
    }

    // ---- Pi --------------------------------------------------------------------

    launch(
        session: Kept,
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
        let box: Box | null = null;
        let over = false;
        const early: string[] = [];
        const before = this.agents.get(session.id);
        let finished: () => void;
        const done = new Promise<void>((resolve) => (finished = resolve));
        this.agents.set(session.id, done);
        const end = (reason: string | null) => {
            if (over) return;
            over = true;
            for (const ask of agent.asks.values()) ask.abort();
            if (box?.agent === agent) box.agent = null;
            if (this.agents.get(session.id) === done)
                this.agents.delete(session.id);
            finished();
            if (box) this.release(box);
            handlers.onExit(reason);
        };
        const agent: Agent = {
            token: input.token,
            handlers: { ...handlers, onExit: end },
            asks: new Map(),
        };
        const start = () => {
            if (over) return;
            box = this.box(session);
            box.agent = agent;
            this.say(
                box,
                () => ({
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
                }),
                agent,
            );
            for (const text of early.splice(0))
                this.say(box, () => ({ type: "input", text }), agent);
        };
        if (before) void before.then(start);
        else start();

        return {
            write: (text) => {
                if (box) this.say(box, () => ({ type: "input", text }), agent);
                else early.push(text);
            },
            kill: () => {
                // Not there yet: nobody waits for what it would say.
                if (!box?.socket) return end(null);
                this.say(box, () => ({ type: "stop" }));
                const running = box;
                // It doesn't answer: nothing of it can be trusted any more.
                setTimeout(() => !over && running.finish(null), 8000).unref();
            },
        };
    }

    /** Resolves once no Pi of this session is left. */
    async ended(sessionId: string) {
        await this.agents.get(sessionId);
    }

    /** Resolves once its sandbox is gone. */
    async close(sessionId: string) {
        this.boxes.get(sessionId)?.finish(null);
        await this.ending.get(sessionId);
    }

    /** Gives a running sandbox the files that came since it started. */
    deliver(sessionId: string) {
        const box = this.boxes.get(sessionId);
        if (box?.socket) this.offer(box);
    }

    /** It asks for those that it doesn't have. */
    private offer(box: Box) {
        const names = this.options.attachments.names(box.sessionId);
        if (names.length > 0)
            this.say(box, () => ({ type: "attachments", names }));
    }

    // ---- the user's panels -------------------------------------------------------

    /** Asks about the session's folder, in a sandbox started for it if needed. */
    async ask<T>(session: Kept, task: Task): Promise<T> {
        const box = this.box(session);
        const id = this.nextTask++;
        try {
            return await new Promise<T>((resolve, reject) => {
                const timer = setTimeout(
                    () => reject(new Error("The sandbox didn't answer")),
                    CONNECT_MS + TASK_MS,
                );
                box.tasks.set(id, {
                    resolve: (result) => {
                        clearTimeout(timer);
                        resolve(result as T);
                    },
                    reject: (error) => {
                        clearTimeout(timer);
                        reject(error);
                    },
                });
                this.say(box, () => ({ type: "task", id, task }));
            });
        } finally {
            box.tasks.delete(id);
            this.release(box);
        }
    }

    /** Starts the user's shell, or finds it again, and returns what it printed. */
    openTerminal(session: Kept, columns: number, rows: number): string {
        const box = this.box(session);
        if (box.terminal) {
            this.say(box, () => ({ type: "terminal-size", columns, rows }));
            return box.terminal.kept;
        }
        box.terminal = {
            kept: "",
            typedAt: Date.now(),
            idle: setTimeout(
                () => this.closeTerminal(session.id),
                TERMINAL_IDLE_MS,
            ),
        };
        this.say(box, () => ({ type: "terminal", columns, rows }));
        return "";
    }

    writeTerminal(sessionId: string, data: string) {
        const box = this.boxes.get(sessionId);
        if (!box?.terminal) return;
        box.terminal.typedAt = Date.now();
        box.terminal.idle.refresh();
        this.say(box, () => ({ type: "terminal-input", data }));
    }

    resizeTerminal(sessionId: string, columns: number, rows: number) {
        const box = this.boxes.get(sessionId);
        if (box?.terminal)
            this.say(box, () => ({ type: "terminal-size", columns, rows }));
    }

    closeTerminal(sessionId: string) {
        const box = this.boxes.get(sessionId);
        if (!box?.terminal) return;
        this.say(box, () => ({ type: "terminal-end" }));
        this.terminalOver(box);
    }

    private terminalOver(box: Box) {
        if (!box.terminal) return;
        clearTimeout(box.terminal.idle);
        box.terminal = null;
        this.options.onTerminal(box.sessionId, null);
        this.release(box);
    }

    // ---- sandboxes ---------------------------------------------------------------

    private say(
        box: Box,
        message: () => ToSandbox,
        /** Whose it is: dropped if that one has ended before it is sent. */
        agent: Agent | null = null,
    ) {
        const { socket } = box;
        if (!socket) box.early.push({ agent, message });
        else if (socket.readyState === socket.OPEN)
            for (const piece of pieces(message())) socket.send(piece);
    }

    private isKept = (box: Box) => this.boxes.get(box.sessionId) === box;

    /** Ends a sandbox that has nothing left to do. */
    private release(box: Box) {
        if (box.over || box.agent || box.terminal || box.tasks.size > 0) return;
        if (box.linger) clearTimeout(box.linger);
        box.linger = setTimeout(() => {
            if (!box.agent && !box.terminal && box.tasks.size === 0)
                box.finish(null);
        }, LINGER_MS);
    }

    /** The session's sandbox. A new one is started when there is none. */
    private box(session: Kept): Box {
        const known = this.boxes.get(session.id);
        if (known) {
            if (known.linger) clearTimeout(known.linger);
            known.linger = null;
            return known;
        }
        const pass = randomBytes(32).toString("base64url");
        let machine: string | null = null;
        let finished: () => void;
        const before = this.ending.get(session.id);
        const done = new Promise<void>((resolve) => (finished = resolve));
        this.ending.set(session.id, done);
        void done.then(() => {
            if (this.ending.get(session.id) === done)
                this.ending.delete(session.id);
        });

        const box: Box = {
            sessionId: session.id,
            socket: null,
            early: [],
            agent: null,
            terminal: null,
            tasks: new Map(),
            linger: null,
            over: false,
            finish: (reason) => {
                if (box.over) return;
                box.over = true;
                clearTimeout(timer);
                if (box.linger) clearTimeout(box.linger);
                this.waiting.delete(pass);
                this.boxes.delete(session.id);
                box.socket?.close();
                void (machine ? this.options.machines.stop(machine) : before)
                    ?.catch(noop)
                    .then(finished);
                if (!machine && !before) finished();
                const why = reason ?? "The sandbox stopped";
                for (const { reject } of box.tasks.values())
                    reject(new Error(why));
                this.terminalOver(box);
                box.agent?.handlers.onExit(reason);
            },
        };
        const timer = setTimeout(
            () => box.finish("The sandbox didn't start"),
            CONNECT_MS,
        );
        this.boxes.set(session.id, box);

        this.waiting.set(pass, (connected) => {
            clearTimeout(timer);
            box.socket = connected;
            const put = assemble<FromSandbox>(
                (m) => this.receive(box, m),
                MAX_FROM_SANDBOX,
            );
            connected.on("message", (data) => {
                // What was on its way when it ended: its files may be deleted.
                if (box.over) return;
                try {
                    put(String(data));
                } catch (error) {
                    box.finish((error as Error).message);
                }
            });
            connected.on("close", () => box.finish("The sandbox stopped"));
            connected.on("error", noop);
            // It runs in the server's own handler: nothing may come out of it.
            try {
                this.offer(box);
                for (const { agent, message } of box.early.splice(0))
                    if (!agent || agent === box.agent) this.say(box, message);
            } catch (error) {
                box.finish((error as Error).message);
            }
        });

        void (async () => {
            await before;
            if (!this.isKept(box)) return;
            const started = await this.options.machines.start({
                // A side chat looks in the folder of its session.
                sessionId: session.parentId ?? session.id,
                env: { KUMA_SERVER: this.options.url, KUMA_PASS: pass },
            });
            machine = started;
            // Stopped in the meantime.
            if (!this.isKept(box)) await this.options.machines.stop(started);
        })().catch((error: Error) => box.finish(error.message));
        return box;
    }

    private receive(box: Box, message: FromSandbox) {
        const { agent } = box;
        switch (message.type) {
            case "output":
                return agent?.handlers.onOutput(
                    Buffer.from(message.data, "base64"),
                );
            case "errors":
                return message.text
                    ? agent?.handlers.onErrors(message.text)
                    : undefined;
            case "session":
                return this.save(box.sessionId, message);
            case "ask":
                return agent
                    ? void this.answer(message, agent.token, agent.asks, (m) =>
                          this.say(box, () => m),
                      )
                    : undefined;
            case "want": {
                const names = this.options.attachments
                    .names(box.sessionId)
                    .filter((name) => message.names.includes(name));
                return this.say(box, () => ({
                    type: "attach",
                    files: this.options.attachments.read(box.sessionId, names),
                }));
            }
            case "ask-cancel":
                return agent?.asks.get(message.id)?.abort();
            case "exit":
                return agent?.handlers.onExit(message.reason);
            case "terminal":
                if (!box.terminal) return;
                if (message.data === null) return this.terminalOver(box);
                // A long build goes on; what prints for ever doesn't.
                if (Date.now() - box.terminal.typedAt < TERMINAL_ALONE_MS)
                    box.terminal.idle.refresh();
                box.terminal.kept = (box.terminal.kept + message.data).slice(
                    -MAX_KEPT,
                );
                return this.options.onTerminal(box.sessionId, message.data);
            case "task-end": {
                const task = box.tasks.get(message.id);
                return message.error === undefined
                    ? task?.resolve(message.result)
                    : task?.reject(new Error(message.error));
            }
        }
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
        if (!isSessionFile(name, sessionId))
            throw new Error("Unexpected file from the sandbox");
        mkdirSync(this.options.sessions, { recursive: true });
        const file = join(this.options.sessions, name);
        const fd = openSync(file, existsSync(file) ? "r+" : "w");
        try {
            if (!(at >= 0 && at <= fstatSync(fd).size))
                throw new Error("Unexpected file from the sandbox");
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
        if (!isOpenPath(path)) {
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
