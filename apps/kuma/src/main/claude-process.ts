/** A session that Claude Code runs, with Kuma's tools instead of its own. */
import type { ConversationEvent } from "#shared/conversation";
import { conversationFromSession, transcriptOf } from "#shared/conversation";
import { randomUUID } from "node:crypto";
import {
    appendFileSync,
    existsSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { AgentProcess, Prompt } from "./agent-process";
import { ClaudeEvents, SERVER } from "./claude-events";
import { claudeEnv, ClaudeProgram } from "./claude-program";
import type { JsonLine } from "./json-lines";
import { passingFolder } from "./paths";

const STOP_MS = 3000;
/** Of a conversation Claude Code no longer has. */
const MAX_EARLIER = 100_000;
/** An approval can wait for the user a whole day. */
const TOOL_TIMEOUT_MS = 24 * 60 * 60_000;

const GONE = /No conversation found/;

/**
 * Kuma's own copy of the conversation, in the format of Pi's: what the window
 * shows doesn't depend on Claude Code's files, which it deletes in time.
 */
export class ClaudeRecord {
    /** Claude Code's name for the conversation. */
    id: string;
    /** Something was answered: Claude Code has it too. */
    started = false;
    private last: string | null = null;

    get empty() {
        return this.last === null;
    }

    constructor(private readonly file: string) {
        let id: string | null = null;
        if (existsSync(file))
            for (const line of readFileSync(file, "utf8").split("\n")) {
                if (!line.trim()) continue;
                try {
                    const entry = JSON.parse(line) as JsonLine;
                    if (entry.type === "session") {
                        id = String(entry.claudeSession);
                        this.started = false;
                    } else {
                        this.last = String(entry.id);
                        if (
                            entry.message?.role === "assistant" &&
                            entry.message.stopReason !== "error"
                        )
                            this.started = true;
                    }
                } catch {
                    // The last line, cut short by a crash.
                }
            }
        this.id = id ?? "";
        if (!id || !this.started) this.renew();
    }

    /** Claude Code starts over, under another name. */
    renew() {
        this.id = randomUUID();
        this.started = false;
        this.write({ type: "session", claudeSession: this.id });
    }

    add(event: ConversationEvent) {
        const entry =
            event.type === "message_end"
                ? { type: "message", message: (event as JsonLine).message }
                : event.type === "compaction_end"
                  ? { type: "compaction" }
                  : null;
        if (!entry) return;
        const id = randomUUID();
        this.write({ ...entry, id, parentId: this.last });
        this.last = id;
    }

    /** What was said, for a Claude Code that doesn't know it. */
    earlier(): string {
        return transcriptOf(
            conversationFromSession(readFileSync(this.file, "utf8")),
            { max: MAX_EARLIER, results: false },
        );
    }

    private write(entry: object) {
        appendFileSync(this.file, `${JSON.stringify(entry)}\n`, {
            mode: 0o600,
        });
    }
}

export interface ClaudeOptions {
    program: string;
    cwd: string;
    record: ClaudeRecord;
    model: string;
    systemPrompt: string;
    /** Where Kuma's tools are, and the token of this session for them. */
    toolsUrl: string;
    token: string;
}

interface Handlers {
    onEvent: (event: ConversationEvent) => void;
    onExit: (reason: string) => void;
}

export class ClaudeProcess implements AgentProcess {
    private readonly program: ClaudeProgram;
    private readonly events: ClaudeEvents;
    private readonly record: ClaudeRecord;
    private busy = false;
    private stopping: (() => void) | null = null;
    private ending = false;
    private queued: { uuid: string; prompt: Prompt }[] = [];
    /** Goes with the next message only, and isn't shown. */
    private earlier = "";

    private constructor(options: ClaudeOptions, handlers: Handlers) {
        const { record } = options;
        this.record = record;
        this.events = new ClaudeEvents((event) => {
            record.add(event);
            handlers.onEvent(event);
        });
        // In a file: any program can read the arguments and the environment.
        const passing = passingFolder();
        const tools = join(passing, "tools.json");
        writeFileSync(
            tools,
            JSON.stringify({
                mcpServers: {
                    [SERVER]: {
                        type: "http",
                        url: options.toolsUrl,
                        headers: { Authorization: `Bearer ${options.token}` },
                    },
                },
            }),
            { mode: 0o600 },
        );
        this.program = new ClaudeProgram(
            {
                program: options.program,
                cwd: options.cwd,
                env: {
                    ...claudeEnv(),
                    MCP_TOOL_TIMEOUT: String(TOOL_TIMEOUT_MS),
                    CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
                },
                args: [
                    record.started ? "--resume" : "--session-id",
                    record.id,
                    "--model",
                    options.model,
                    "--system-prompt",
                    options.systemPrompt,
                    // The profile may change during a conversation.
                    "--system-prompt-snapshot",
                    "off",
                    "--mcp-config",
                    tools,
                    // Kuma itself decides on each call: see `connectors/hub.ts`.
                    "--allowed-tools",
                    `mcp__${SERVER}`,
                ],
            },
            {
                onMessage: (message) => this.onMessage(message),
                onExit: (reason) => {
                    rmSync(passing, { recursive: true, force: true });
                    if (this.stopping) this.settle();
                    handlers.onExit(reason);
                },
            },
        );
    }

    /** Resolves once it is ready for a message. */
    static async start(
        options: ClaudeOptions,
        handlers: Handlers,
    ): Promise<ClaudeProcess> {
        const { record } = options;
        const open = async () => {
            let ready = false;
            const claude = new ClaudeProcess(options, {
                onEvent: handlers.onEvent,
                // Until then, the error is thrown instead.
                onExit: (reason) => ready && handlers.onExit(reason),
            });
            try {
                await claude.program.request({ subtype: "initialize" });
            } catch (error) {
                claude.kill();
                throw error;
            }
            ready = true;
            return claude;
        };
        try {
            const claude = await open();
            // It failed before any answer: that isn't resumed.
            if (!record.started && !record.empty)
                claude.earlier = record.earlier();
            return claude;
        } catch (error) {
            if (!record.started || !GONE.test((error as Error).message))
                throw error;
            const earlier = record.earlier();
            record.renew();
            const claude = await open();
            claude.earlier = earlier;
            return claude;
        }
    }

    get spent() {
        return this.ending || this.program.exited;
    }

    async send(prompt: Prompt) {
        if (this.spent) throw new Error("Claude Code stopped");
        const uuid = randomUUID();
        if (this.busy) {
            this.queued.push({ uuid, prompt });
            this.showQueue();
        } else {
            this.busy = true;
            this.said(prompt);
        }
        const text = this.earlier
            ? `<earlier_conversation>\n${this.earlier}\n</earlier_conversation>\n\n${prompt.text}`
            : prompt.text;
        this.earlier = "";
        this.program.write({
            type: "user",
            uuid,
            session_id: this.record.id,
            parent_tool_use_id: null,
            message: {
                role: "user",
                content: [
                    { type: "text", text },
                    ...prompt.images.map(({ mimeType, data }) => ({
                        type: "image",
                        source: {
                            type: "base64",
                            media_type: mimeType,
                            data,
                        },
                    })),
                ],
            },
        });
    }

    /**
     * Ends the program too: it would go on with the messages that waited. The
     * next one resumes the conversation.
     */
    async stop() {
        const waiting = this.queued.map((q) => q.prompt.text);
        if (!this.busy || this.spent) return waiting;
        this.queued = [];
        this.showQueue();
        this.ending = true;
        this.events.abort();
        await new Promise<void>((resolve) => {
            this.stopping = resolve;
            const timer = setTimeout(() => this.kill(), STOP_MS);
            timer.unref();
            this.program
                .request({ subtype: "interrupt" })
                .catch(() => this.kill());
        });
        return waiting;
    }

    kill() {
        this.ending = true;
        this.program.kill();
    }

    private onMessage(message: JsonLine) {
        // Before a first message, or about messages that were taken back.
        if (!this.busy) return;
        if (message.type === "user" && message.isReplay) {
            const index = this.queued.findIndex((q) => q.uuid === message.uuid);
            if (index < 0) return;
            const [taken] = this.queued.splice(index, 1);
            this.showQueue();
            this.said(taken!.prompt);
            return;
        }
        this.events.handle(message);
        if (message.type !== "result") return;
        if (this.ending) {
            this.busy = false;
            this.kill();
        } else if (this.queued.length === 0) this.settle();
    }

    private settle() {
        this.busy = false;
        this.events.settle();
        this.stopping?.();
        this.stopping = null;
    }

    private said({ text, images }: Prompt) {
        const event = {
            type: "message_end",
            message: {
                role: "user",
                content: [{ type: "text", text }, ...images],
            },
        };
        this.events.pass(event);
    }

    private showQueue() {
        this.events.pass({
            type: "queue_update",
            steering: this.queued.map((q) => q.prompt.text),
            followUp: [],
        });
    }
}
