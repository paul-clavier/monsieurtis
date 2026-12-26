/**
 * A conversation as the window shows it, built from Pi's messages. The same
 * functions read a stored session and follow a live one, in both processes.
 */
import { splitFiles } from "./attachments";
import type { Approval, RunStatus } from "./types";

export interface ToolBlock {
    type: "tool";
    id: string;
    name: string;
    args: Record<string, unknown>;
    status: "pending" | "running" | "done" | "error";
    output: string;
}

export type Block =
    | { type: "text"; text: string }
    | { type: "thinking"; text: string }
    | ToolBlock;

export type Item =
    | {
          type: "user";
          id: string;
          text: string;
          /** Where the files that came with it are. */
          files?: string[];
          /** As `data:` URLs. */
          images?: string[];
      }
    | {
          type: "assistant";
          id: string;
          blocks: Block[];
          error: string | null;
          /** The model that answered, when it isn't the one asked. */
          model?: string;
      }
    | { type: "notice"; id: string; text: string };

export interface Conversation {
    items: Item[];
    /** The last item is an assistant message still being written. */
    streaming: boolean;
    status: RunStatus;
    queued: string[];
    approvals: Approval[];
    error: string | null;
}

export const STOPPED = "Stopped";

const MAX_RESULT_SHOWN = 600;

/** What was said, as text for a model: its end, when it is long. */
export const transcriptOf = (
    { items }: Conversation,
    options: { max: number; results: boolean },
): string =>
    items
        .map((item) => {
            if (item.type === "user")
                return [
                    `User: ${item.text}`,
                    ...(item.files ?? []).map((path) => `[file: ${path}]`),
                ].join("\n");
            if (item.type !== "assistant") return "";
            const said = item.blocks
                .map((block) => {
                    if (block.type === "text") return block.text;
                    if (block.type !== "tool") return "";
                    return options.results
                        ? `[${block.name} ${JSON.stringify(block.args).slice(0, MAX_RESULT_SHOWN)}: ${block.output.slice(0, MAX_RESULT_SHOWN)}]`
                        : `[${block.name}]`;
                })
                .filter(Boolean)
                .join("\n");
            return said && `Kuma: ${said}`;
        })
        .filter(Boolean)
        .join("\n\n")
        .slice(-options.max);

export const emptyConversation = (): Conversation => ({
    items: [],
    streaming: false,
    status: "idle",
    queued: [],
    approvals: [],
    error: null,
});

type Json = Record<string, any>;

/** Pi's events, plus the few Kuma adds itself. */
export type ConversationEvent =
    | (Json & { type: string })
    | { type: "kuma_status"; status: RunStatus; error?: string | null }
    | { type: "kuma_approvals"; approvals: Approval[] }
    /** It was read again from its file. */
    | { type: "kuma_conversation"; conversation: Conversation };

export const textOf = (content: unknown): string => {
    if (typeof content === "string") return content;
    if (!Array.isArray(content)) return "";
    return (content as Json[])
        .map((part) =>
            part.type === "text"
                ? String(part.text)
                : part.type === "image"
                  ? "[image]"
                  : "",
        )
        .filter(Boolean)
        .join("\n");
};

const toBlock = (part: Json): Block | null => {
    if (part.type === "text") return { type: "text", text: String(part.text) };
    if (part.type === "thinking")
        return { type: "thinking", text: String(part.thinking ?? "") };
    if (part.type === "toolCall")
        return {
            type: "tool",
            id: String(part.id),
            name: String(part.name),
            args: (part.arguments ?? {}) as Record<string, unknown>,
            status: "pending",
            output: "",
        };
    return null;
};

const updateTool = (
    items: Item[],
    id: string,
    change: (tool: ToolBlock) => ToolBlock,
): Item[] => {
    for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i]!;
        if (item.type !== "assistant") continue;
        if (!item.blocks.some((b) => b.type === "tool" && b.id === id))
            continue;
        const next = [...items];
        next[i] = {
            ...item,
            blocks: item.blocks.map((b) =>
                b.type === "tool" && b.id === id ? change(b) : b,
            ),
        };
        return next;
    }
    return items;
};

/** Without a try that failed before anything came: another one follows it. */
const beforeRetry = (items: Item[]): Item[] => {
    const last = items.at(-1);
    return last?.type === "assistant" &&
        last.error &&
        last.error !== STOPPED &&
        last.blocks.length === 0
        ? items.slice(0, -1)
        : items;
};

/** OpenRouter names what answered, with or without ":free" or a date. */
const otherModel = (message: Json): string | undefined => {
    const used = message.responseModel as string | undefined;
    const base = (id: string) => id.replace(/:free$/, "");
    return used &&
        message.provider === "openrouter" &&
        !base(used).startsWith(base(String(message.model)))
        ? base(used).replace(/^[^/]+\//, "")
        : undefined;
};

const userItem = (id: string, content: unknown): Item => {
    const parts = Array.isArray(content) ? (content as Json[]) : [];
    const { text, files } = splitFiles(
        textOf(
            parts.length > 0
                ? parts.filter((p) => p.type !== "image")
                : content,
        ),
    );
    const images = parts
        .filter((p) => p.type === "image" && p.data)
        .map((p) => `data:${p.mimeType};base64,${p.data}`);
    return {
        type: "user",
        id,
        text,
        ...(files.length > 0 ? { files } : {}),
        ...(images.length > 0 ? { images } : {}),
    };
};

/** Adds a completed message, or replaces the one that was being written. */
const applyMessage = (
    state: Conversation,
    message: Json,
    id: string,
): Conversation => {
    switch (message.role) {
        case "user":
            return {
                ...state,
                items: [...state.items, userItem(id, message.content)],
            };
        case "assistant": {
            const aborted = message.stopReason === "aborted";
            const failed = message.stopReason === "error";
            const item: Item = {
                type: "assistant",
                id,
                blocks: ((message.content ?? []) as Json[])
                    .map(toBlock)
                    .filter((b): b is Block => b !== null),
                error: aborted
                    ? STOPPED
                    : failed
                      ? String(message.errorMessage ?? "The model failed")
                      : null,
            };
            const model = otherModel(message);
            if (model) item.model = model;
            const items = state.streaming
                ? state.items.slice(0, -1)
                : beforeRetry(state.items);
            return { ...state, streaming: false, items: [...items, item] };
        }
        case "toolResult":
            return {
                ...state,
                items: updateTool(
                    state.items,
                    String(message.toolCallId),
                    (tool) => ({
                        ...tool,
                        status: message.isError ? "error" : "done",
                        output: textOf(message.content),
                    }),
                ),
            };
        default:
            return state;
    }
};

const applyDelta = (state: Conversation, event: Json): Conversation => {
    const last = state.items.at(-1);
    if (!state.streaming || last?.type !== "assistant") return state;
    const index = Number(event.contentIndex);
    const blocks = [...last.blocks];
    const current = blocks[index];
    switch (event.type) {
        case "text_start":
            blocks[index] = { type: "text", text: "" };
            break;
        case "text_delta":
            blocks[index] = {
                type: "text",
                text:
                    (current?.type === "text" ? current.text : "") +
                    String(event.delta),
            };
            break;
        case "thinking_start":
            blocks[index] = { type: "thinking", text: "" };
            break;
        case "thinking_delta":
            blocks[index] = {
                type: "thinking",
                text:
                    (current?.type === "thinking" ? current.text : "") +
                    String(event.delta),
            };
            break;
        case "toolcall_start":
            blocks[index] = {
                type: "tool",
                id: String(event.id),
                name: String(event.toolName),
                args: {},
                status: "pending",
                output: "",
            };
            break;
        case "toolcall_end": {
            const block = toBlock(event.toolCall as Json);
            if (block) blocks[index] = block;
            break;
        }
        default:
            return state;
    }
    // A provider may skip an index: never leave a hole in the list.
    for (let i = 0; i < blocks.length; i++)
        blocks[i] ??= { type: "text", text: "" };
    return {
        ...state,
        items: [...state.items.slice(0, -1), { ...last, blocks }],
    };
};

export const reduceConversation = (
    state: Conversation,
    event: ConversationEvent,
): Conversation => {
    const e = event as Json;
    switch (e.type) {
        case "kuma_status":
            return {
                ...state,
                status: e.status as RunStatus,
                error: e.error === undefined ? state.error : e.error,
            };
        case "kuma_approvals":
            return { ...state, approvals: e.approvals as Approval[] };
        case "kuma_conversation":
            return e.conversation as Conversation;
        case "message_start":
            if (e.message.role !== "assistant") return state;
            return {
                ...state,
                streaming: true,
                items: [
                    ...beforeRetry(state.items),
                    {
                        type: "assistant",
                        id: `live-${beforeRetry(state.items).length}`,
                        blocks: [],
                        error: null,
                    },
                ],
            };
        case "message_update":
            return applyDelta(state, e.assistantMessageEvent as Json);
        case "message_end":
            return applyMessage(
                state,
                e.message as Json,
                `live-${state.items.length - (state.streaming ? 1 : 0)}`,
            );
        case "tool_execution_start":
            return {
                ...state,
                items: updateTool(state.items, String(e.toolCallId), (t) => ({
                    ...t,
                    status: "running",
                })),
            };
        case "tool_execution_update":
            return {
                ...state,
                items: updateTool(state.items, String(e.toolCallId), (t) => ({
                    ...t,
                    output: textOf(e.partialResult?.content),
                })),
            };
        case "tool_execution_end":
            return {
                ...state,
                items: updateTool(state.items, String(e.toolCallId), (t) => ({
                    ...t,
                    status: e.isError ? "error" : "done",
                    output: textOf(e.result?.content),
                })),
            };
        case "queue_update":
            return {
                ...state,
                queued: [
                    ...(e.steering as string[]),
                    ...(e.followUp as string[]),
                ],
            };
        case "compaction_end":
            if (!e.result) return state;
            return {
                ...state,
                items: [
                    ...state.items,
                    {
                        type: "notice",
                        id: `live-${state.items.length}`,
                        text: "Earlier messages summarized",
                    },
                ],
            };
        default:
            return state;
    }
};

/** Reads a stored Pi session: the branch that ends at its last entry. */
export const conversationFromSession = (jsonl: string): Conversation => {
    const entries: Json[] = [];
    for (const line of jsonl.split("\n")) {
        if (!line.trim()) continue;
        try {
            entries.push(JSON.parse(line) as Json);
        } catch {
            // The last line of a session cut short by a crash.
        }
    }
    const byId = new Map(
        entries
            .filter((e) => e.id && e.type !== "session")
            .map((e) => [e.id, e]),
    );
    const branch: Json[] = [];
    let cursor = [...byId.values()].at(-1);
    while (cursor && !branch.includes(cursor)) {
        branch.push(cursor);
        cursor = byId.get(cursor.parentId);
    }

    let state = emptyConversation();
    for (const entry of branch.reverse()) {
        if (entry.type === "message")
            state = applyMessage(
                state,
                entry.message as Json,
                String(entry.id),
            );
        if (entry.type === "compaction")
            state = {
                ...state,
                items: [
                    ...state.items,
                    {
                        type: "notice",
                        id: String(entry.id),
                        text: "Earlier messages summarized",
                    },
                ],
            };
    }
    // Calls that never got a result: the app closed while they ran.
    state.items = state.items.map((item) =>
        item.type !== "assistant"
            ? item
            : {
                  ...item,
                  blocks: item.blocks.map((b) =>
                      b.type === "tool" && b.status === "pending"
                          ? { ...b, status: "error", output: "Interrupted" }
                          : b,
                  ),
              },
    );
    return state;
};
