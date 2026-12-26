/**
 * Claude Code, as the user installed it. It signs in by itself, on Anthropic's
 * page, and keeps its login: Kuma starts the program and never sees that login.
 */
import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import type { JsonLine } from "./json-lines";
import { readJsonLines } from "./json-lines";

const ANSWER_MS = 30_000;

export const findClaude = (): string | null => {
    const folders = [
        ...(process.env.PATH ?? "").split(delimiter).filter(Boolean),
        join(homedir(), ".local", "bin"),
    ];
    for (const folder of folders)
        try {
            const file = join(folder, "claude");
            accessSync(file, constants.X_OK);
            return file;
        } catch {
            // Not there.
        }
    return null;
};

/** What it needs to find its login and Anthropic, and nothing else. */
export const claudeEnv = (): Record<string, string> => {
    const env: Record<string, string> = {
        // It says who starts it.
        CLAUDE_AGENT_SDK_CLIENT_APP: "kuma",
    };
    for (const name of [
        "HOME",
        "PATH",
        "USER",
        "SHELL",
        "LANG",
        "TMPDIR",
        "CLAUDE_CONFIG_DIR",
        "HTTPS_PROXY",
        "HTTP_PROXY",
        "NO_PROXY",
        "NODE_EXTRA_CA_CERTS",
    ])
        if (process.env[name]) env[name] = process.env[name];
    return env;
};

/** Without its own tools or the user's setup: Kuma gives it everything. */
const ARGS = [
    "--print",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--replay-user-messages",
    "--tools",
    "",
    "--setting-sources",
    "",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--permission-prompts",
    "none",
];

/** One `claude --print`: JSON lines in, JSON lines out. */
export class ClaudeProgram {
    private readonly child: ChildProcess;
    private readonly waiting = new Map<
        string,
        { resolve: (data: any) => void; reject: (error: Error) => void }
    >();
    private nextId = 0;
    private errors = "";
    exited = false;

    constructor(
        options: {
            program: string;
            args: string[];
            cwd: string;
            env: Record<string, string>;
        },
        handlers: {
            onMessage: (message: JsonLine) => void;
            onExit: (reason: string) => void;
        },
    ) {
        this.child = spawn(options.program, [...ARGS, ...options.args], {
            cwd: options.cwd,
            env: options.env,
            stdio: ["pipe", "pipe", "pipe"],
        });
        readJsonLines(this.child.stdout!, (message) => {
            if (message.type === "control_response")
                this.settle(message.response as Record<string, any>);
            else handlers.onMessage(message);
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
                    `Claude Code stopped (code ${code})`,
            ),
        );
    }

    write(message: JsonLine) {
        this.child.stdin!.write(`${JSON.stringify(message)}\n`);
    }

    request<T = unknown>(request: { subtype: string }): Promise<T> {
        if (this.exited)
            return Promise.reject(new Error("Claude Code stopped"));
        const id = `kuma-${this.nextId++}`;
        return new Promise<T>((resolve, reject) => {
            const timer = setTimeout(() => {
                this.waiting.delete(id);
                reject(new Error("Claude Code didn't answer"));
            }, ANSWER_MS);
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
            this.write({ type: "control_request", request_id: id, request });
        });
    }

    kill() {
        this.child.kill("SIGTERM");
        setTimeout(() => {
            if (!this.exited) this.child.kill("SIGKILL");
        }, 3000).unref();
    }

    private settle(response: Record<string, any>) {
        const waiting = this.waiting.get(String(response.request_id));
        if (!waiting) return;
        this.waiting.delete(String(response.request_id));
        if (response.subtype === "success") waiting.resolve(response.response);
        else
            waiting.reject(
                new Error(String(response.error ?? "Claude Code refused")),
            );
    }
}
