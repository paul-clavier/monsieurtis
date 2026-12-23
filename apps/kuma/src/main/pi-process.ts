import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import { StringDecoder } from "node:string_decoder";

type Json = Record<string, any> & { type: string };

const COMMAND_TIMEOUT_MS = 60_000;

/** One `pi --mode rpc`: JSON lines in, JSON lines out. */
export class PiProcess {
    private readonly child: ChildProcess;
    private readonly waiting = new Map<
        string,
        { resolve: (data: any) => void; reject: (error: Error) => void }
    >();
    private nextId = 0;
    private errors = "";
    private exited = false;

    constructor(
        options: {
            cli: string;
            args: string[];
            cwd: string;
            env: Record<string, string>;
        },
        handlers: {
            onEvent: (event: Json) => void;
            onExit: (reason: string) => void;
        },
    ) {
        // Electron's own binary is a Node, so none has to be installed.
        this.child = spawn(process.execPath, [options.cli, ...options.args], {
            cwd: options.cwd,
            env: { ...options.env, ELECTRON_RUN_AS_NODE: "1" },
            stdio: ["pipe", "pipe", "pipe"],
        });

        const decoder = new StringDecoder("utf8");
        let buffer = "";
        this.child.stdout!.on("data", (chunk: Buffer) => {
            // Only "\n" ends a record: `readline` also splits on characters
            // that are legal inside one.
            buffer += decoder.write(chunk);
            const lines = buffer.split("\n");
            buffer = lines.pop()!;
            for (const line of lines) {
                if (!line.trim()) continue;
                let message: Json;
                try {
                    message = JSON.parse(line) as Json;
                } catch {
                    continue;
                }
                if (message.type === "response") this.settle(message);
                else handlers.onEvent(message);
            }
        });
        this.child.stderr!.on("data", (chunk: Buffer) => {
            this.errors = (this.errors + chunk.toString()).slice(-4000);
        });
        this.child.stdin!.on("error", () => undefined);

        const exit = (reason: string) => {
            if (this.exited) return;
            this.exited = true;
            for (const { reject } of this.waiting.values())
                reject(new Error(reason));
            this.waiting.clear();
            handlers.onExit(reason);
        };
        this.child.on("error", (error) => exit(error.message));
        this.child.on("close", (code) =>
            exit(
                this.errors.trim().split("\n").slice(-5).join("\n") ||
                    `Pi stopped (code ${code})`,
            ),
        );
    }

    request<T = unknown>(command: Json): Promise<T> {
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
            this.child.stdin!.write(`${JSON.stringify({ ...command, id })}\n`);
        });
    }

    kill() {
        this.child.kill("SIGTERM");
        setTimeout(() => {
            if (!this.exited) this.child.kill("SIGKILL");
        }, 3000).unref();
    }

    private settle(message: Json) {
        const waiting = this.waiting.get(String(message.id));
        if (!waiting) return;
        this.waiting.delete(String(message.id));
        if (message.success) waiting.resolve(message.data);
        else waiting.reject(new Error(String(message.error ?? "Pi refused")));
    }
}
