/**
 * Claude Code's messages as Pi's events: the window, the search and the stored
 * conversations only know those.
 */
import type { ConversationEvent } from "#shared/conversation";

type Json = Record<string, any>;

/** Claude Code names a server's tool `mcp__<server>__<tool>`. */
export const SERVER = "kuma";
const PREFIX = `mcp__${SERVER}__`;

const toolName = (name: string) =>
    name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name;

const parse = (json: string): Json => {
    try {
        return JSON.parse(json || "{}") as Json;
    } catch {
        return {};
    }
};

interface MessageUsage {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
}

export class ClaudeEvents {
    /** The message being written, as Pi has them. */
    private blocks: Json[] | null = null;
    private readonly inputs = new Map<number, string>();
    private readonly after: ConversationEvent[] = [];
    private model = "";
    /** Of the message being written, as Pi counts them. */
    private usage: MessageUsage | null = null;
    /** Its error was shown already. */
    private failed = false;
    private aborted = false;

    constructor(private readonly emit: (event: ConversationEvent) => void) {}

    /** An event that comes after the message being written, if there is one. */
    pass(event: ConversationEvent) {
        if (this.blocks && event.type === "message_end") this.after.push(event);
        else this.emit(event);
    }

    handle(message: Json) {
        // Of an agent of its own: only its answer counts.
        if (message.parent_tool_use_id) return;
        switch (message.type) {
            case "stream_event":
                return this.stream(message.event as Json);
            case "assistant":
                // The others were streamed.
                if (message.error || message.message.model === "<synthetic>")
                    this.fail(
                        ((message.message.content ?? []) as Json[])
                            .map((part) => String(part.text ?? ""))
                            .join("\n") || String(message.error),
                    );
                return;
            case "user":
                return this.results(message.message.content);
            case "system":
                if (message.subtype === "compact_boundary")
                    this.emit({ type: "compaction_end", result: {} });
                return;
            case "result":
                if (message.is_error)
                    this.fail(
                        String(
                            message.result ||
                                (message.errors as string[] | undefined)?.join(
                                    "\n",
                                ) ||
                                "Claude Code failed",
                        ),
                    );
        }
    }

    /** What comes until the next `settle` was cut short by the user. */
    abort() {
        this.aborted = true;
    }

    settle() {
        const { aborted } = this;
        // Stopped between two messages, or before one was complete.
        if (this.blocks || (aborted && !this.failed)) this.end(null);
        this.aborted = false;
        this.failed = false;
        this.emit({ type: "agent_settled", aborted });
    }

    private fail(error: string) {
        if (this.failed || this.aborted) return;
        this.end(error);
        this.failed = true;
    }

    private end(error: string | null) {
        const content = (this.blocks ?? []).filter(
            // Claude may keep its thinking to itself.
            (part: Json | undefined) =>
                part && !(part.type === "thinking" && !part.thinking),
        );
        const { usage } = this;
        this.blocks = null;
        this.usage = null;
        this.inputs.clear();
        this.emit({
            type: "message_end",
            message: {
                role: "assistant",
                provider: "claude",
                model: this.model,
                content,
                stopReason: error
                    ? "error"
                    : this.aborted
                      ? "aborted"
                      : content.some((part) => part.type === "toolCall")
                        ? "toolUse"
                        : "stop",
                ...(usage ? { usage } : {}),
                ...(error ? { errorMessage: error } : {}),
            },
        });
        // It was told: once is enough.
        if (this.aborted) this.failed = true;
        for (const part of content)
            if (part.type === "toolCall")
                this.emit({
                    type: "tool_execution_start",
                    toolCallId: part.id,
                });
        for (const event of this.after.splice(0)) this.emit(event);
    }

    private update(event: Json) {
        this.emit({ type: "message_update", assistantMessageEvent: event });
    }

    private stream(event: Json) {
        if (event.type === "message_start") {
            // The one before was given up, and is tried again.
            if (this.blocks) this.end("Interrupted");
            this.failed = false;
            this.blocks = [];
            this.inputs.clear();
            this.model = String(event.message.model);
            const { usage } = event.message as { usage?: Json };
            this.usage = {
                input: usage?.input_tokens ?? 0,
                output: usage?.output_tokens ?? 0,
                cacheRead: usage?.cache_read_input_tokens ?? 0,
                cacheWrite: usage?.cache_creation_input_tokens ?? 0,
            };
            this.emit({
                type: "message_start",
                message: { role: "assistant" },
            });
            return;
        }
        if (!this.blocks) return;
        const contentIndex = Number(event.index);
        const block = this.blocks[contentIndex];
        switch (event.type) {
            case "content_block_start": {
                const { type, id, name } = event.content_block as Json;
                if (type === "text") {
                    this.blocks[contentIndex] = { type: "text", text: "" };
                    this.update({ type: "text_start", contentIndex });
                } else if (type === "thinking") {
                    this.blocks[contentIndex] = {
                        type: "thinking",
                        thinking: "",
                    };
                    this.update({ type: "thinking_start", contentIndex });
                } else if (type === "tool_use") {
                    this.blocks[contentIndex] = {
                        type: "toolCall",
                        id,
                        name: toolName(String(name)),
                        arguments: {},
                    };
                    this.inputs.set(contentIndex, "");
                    this.update({
                        type: "toolcall_start",
                        contentIndex,
                        id,
                        toolName: toolName(String(name)),
                    });
                }
                return;
            }
            case "content_block_delta": {
                const delta = event.delta as Json;
                if (delta.type === "text_delta" && block?.type === "text") {
                    block.text += delta.text;
                    this.update({
                        type: "text_delta",
                        contentIndex,
                        delta: delta.text,
                    });
                }
                if (
                    delta.type === "thinking_delta" &&
                    block?.type === "thinking"
                ) {
                    block.thinking += delta.thinking;
                    this.update({
                        type: "thinking_delta",
                        contentIndex,
                        delta: delta.thinking,
                    });
                }
                if (delta.type === "input_json_delta")
                    this.inputs.set(
                        contentIndex,
                        (this.inputs.get(contentIndex) ?? "") +
                            String(delta.partial_json),
                    );
                return;
            }
            case "content_block_stop":
                if (block?.type !== "toolCall") return;
                block.arguments = parse(this.inputs.get(contentIndex) ?? "");
                this.update({
                    type: "toolcall_end",
                    contentIndex,
                    toolCall: block,
                });
                return;
            case "message_delta":
                // The count so far, not what is added.
                if (this.usage && event.usage?.output_tokens)
                    this.usage.output = event.usage.output_tokens;
                return;
            case "message_stop":
                this.end(null);
        }
    }

    private results(content: unknown) {
        if (!Array.isArray(content)) return;
        for (const part of content as Json[])
            if (part.type === "tool_result")
                // A quick one ends while the message is still being written.
                this.pass({
                    type: "message_end",
                    message: {
                        role: "toolResult",
                        toolCallId: part.tool_use_id,
                        content: part.content,
                        isError: part.is_error === true,
                    },
                });
    }
}
