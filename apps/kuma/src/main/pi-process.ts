import type { AgentProcess, Prompt } from "./agent-process";
import type { JsonLine } from "./json-lines";
import { jsonLines } from "./json-lines";
import type { PiHandlers, PiLink } from "./place";

const COMMAND_TIMEOUT_MS = 60_000;

/** One `pi --mode rpc`: JSON lines in, JSON lines out. */
export class PiProcess implements AgentProcess {
    private readonly link: PiLink;
    private readonly waiting = new Map<
        string,
        { resolve: (data: any) => void; reject: (error: Error) => void }
    >();
    private nextId = 0;
    private errors = "";
    private exited = false;

    constructor(
        launch: (handlers: PiHandlers) => PiLink,
        handlers: {
            onEvent: (event: JsonLine) => void;
            onExit: (reason: string) => void;
        },
    ) {
        this.link = launch({
            onOutput: jsonLines((message) => {
                if (message.type === "response") this.settle(message);
                else handlers.onEvent(message);
            }),
            onErrors: (text) => {
                this.errors = (this.errors + text).slice(-4000);
            },
            onExit: (given) => {
                if (this.exited) return;
                this.exited = true;
                const reason =
                    given ??
                    (this.errors.trim().split("\n").slice(-5).join("\n") ||
                        "Pi stopped");
                for (const { reject } of this.waiting.values())
                    reject(new Error(reason));
                this.waiting.clear();
                handlers.onExit(reason);
            },
        });
    }

    request<T = unknown>(command: JsonLine): Promise<T> {
        if (this.exited) return Promise.reject(new Error("Pi stopped"));
        const id = `k${this.nextId++}`;
        return new Promise<T>((resolve, reject) => {
            const timer = setTimeout(() => {
                this.waiting.delete(id);
                reject(new Error("Pi didn't answer"));
            }, COMMAND_TIMEOUT_MS);
            this.waiting.set(id, {
                resolve: (data: T) => {
                    clearTimeout(timer);
                    resolve(data);
                },
                reject: (error) => {
                    clearTimeout(timer);
                    reject(error);
                },
            });
            this.link.write(`${JSON.stringify({ ...command, id })}\n`);
        });
    }

    get spent() {
        return this.exited;
    }

    async send({ text, images }: Prompt) {
        await this.request({
            type: "prompt",
            message: text,
            ...(images.length > 0 ? { images } : {}),
            streamingBehavior: "steer",
        });
    }

    async stop() {
        const queue = await this.request<{
            steering: string[];
            followUp: string[];
        }>({ type: "clear_queue" });
        await this.request({ type: "abort" });
        return [...queue.steering, ...queue.followUp];
    }

    kill() {
        this.link.kill();
    }

    private settle(message: JsonLine) {
        const waiting = this.waiting.get(String(message.id));
        if (!waiting) return;
        this.waiting.delete(String(message.id));
        if (message.success) waiting.resolve(message.data);
        else waiting.reject(new Error(String(message.error ?? "Pi refused")));
    }
}
