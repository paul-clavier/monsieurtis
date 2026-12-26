/**
 * A session whose process was stopped while it waited for the user. The calls
 * that hadn't run are taken back from Pi's file, then given again to the next
 * process, as if the model had just made them: the user's answer is for these
 * calls, and no model is asked to repeat them.
 */
import type { Conversation } from "#shared/conversation";
import { conversationFromSession, textOf } from "#shared/conversation";
import type { Approval } from "#shared/types";
import { createHash, randomBytes } from "node:crypto";

/** What the user said to a question that has this mark. */
export interface Answer {
    mark: string;
    allowed: boolean;
    /** To something the agent asked. */
    text?: string;
}

export interface Parked {
    approvals: (Omit<Approval, "sessionId"> & { key: string; mark: string })[];
    /** Already answered, by mark. */
    answers: Answer[];
    /** Calls made with the waiting ones that were over, by ID. */
    finished: Record<string, { content: unknown; isError: boolean }>;
    /** One of the calls that wait. */
    call: string;
    /** Sent meanwhile. */
    messages: string[];
}

export type Json = Record<string, any>;

/** Stands for a question and all it showed, however long. */
export const markOf = (
    kind: "approval" | "question",
    title: string,
    detail: string,
) =>
    createHash("sha256")
        .update(JSON.stringify([kind, title, detail]))
        .digest("hex");

const callsOf = (entry: Json): Json[] =>
    entry.type === "message" && entry.message?.role === "assistant"
        ? ((entry.message.content ?? []) as Json[]).filter(
              (part) => part.type === "toolCall",
          )
        : [];

/** Pi's file up to the message that made this call, included. */
const upTo = (jsonl: string, call: string) => {
    const lines = jsonl.split("\n");
    for (const [index, line] of lines.entries()) {
        if (!line.includes('"toolCall"')) continue;
        let entry: Json;
        try {
            entry = JSON.parse(line) as Json;
        } catch {
            continue;
        }
        if (callsOf(entry).some((part) => part.id === call))
            return { entry, text: lines.slice(0, index + 1).join("\n") };
    }
    throw new Error("The waiting call isn't in the conversation");
};

/** What the user sees of it, for a Kuma that has just started. */
export const parkedConversation = (
    jsonl: string,
    sessionId: string,
    { approvals, call, finished, messages }: Parked,
): Conversation => {
    const { entry, text } = upTo(jsonl, call);
    const own = new Set(callsOf(entry).map((part) => part.id as string));
    const state = conversationFromSession(text);
    return {
        ...state,
        status: "waiting",
        queued: messages,
        approvals: approvals.map(({ key: _, mark: __, ...approval }) => ({
            ...approval,
            sessionId,
        })),
        items: state.items.map((item) =>
            item.type !== "assistant"
                ? item
                : {
                      ...item,
                      blocks: item.blocks.map((block) => {
                          if (block.type !== "tool" || !own.has(block.id))
                              return block;
                          const result = finished[block.id];
                          return {
                              ...block,
                              status: !result
                                  ? "running"
                                  : result.isError
                                    ? "error"
                                    : "done",
                              output: result ? textOf(result.content) : "",
                          };
                      }),
                  },
        ),
    };
};

/**
 * `lines` go at the end of Pi's file: they start another branch, without the
 * calls that hadn't run. `calls` are those.
 */
export const takeBack = (
    jsonl: string,
    { call, finished }: Pick<Parked, "call" | "finished">,
): { lines: string; calls: Json[] } => {
    const { entry } = upTo(jsonl, call);
    const timestamp = new Date();
    let parentId = entry.parentId as string | null;
    const added: Json[] = [];
    const add = (rest: Json) => {
        const id = randomBytes(4).toString("hex");
        added.push({
            id,
            parentId,
            timestamp: timestamp.toISOString(),
            ...rest,
        });
        parentId = id;
    };

    const over = callsOf(entry).filter((part) => finished[part.id as string]);
    const content = (entry.message.content as Json[]).filter(
        (part) => part.type !== "toolCall" || over.includes(part),
    );
    if (content.some((part) => part.type !== "thinking"))
        add({
            type: "message",
            message: {
                ...entry.message,
                content,
                stopReason: over.length > 0 ? "toolUse" : "stop",
            },
        });
    // The last entry is where Pi goes on from.
    else add({ type: "custom", customType: "kuma-resume" });
    for (const { id, name } of over)
        add({
            type: "message",
            message: {
                role: "toolResult",
                toolCallId: id,
                toolName: name,
                ...finished[id as string],
                timestamp: timestamp.getTime(),
            },
        });
    return {
        lines:
            (jsonl.endsWith("\n") ? "" : "\n") +
            added.map((line) => `${JSON.stringify(line)}\n`).join(""),
        calls: callsOf(entry).filter((part) => !over.includes(part)),
    };
};

/** How the providers send an answer: OpenRouter and Groq, ChatGPT, Gemini. */
export type AnswerFormat = "completions" | "responses" | "gemini";

const event = (data: Json) => `data: ${JSON.stringify(data)}\n\n`;

/**
 * Google refuses a call without the signature its model gave it. This one is
 * Google's own, for calls that have none.
 */
const NO_SIGNATURE = "skip_thought_signature_validator";

const ANSWERS: Record<AnswerFormat, (calls: Json[]) => string> = {
    completions: (calls) => {
        const chunk = (choice: Json) =>
            event({
                id: "kuma-resume",
                object: "chat.completion.chunk",
                created: 0,
                model: "kuma",
                choices: [{ index: 0, finish_reason: null, ...choice }],
            });
        return [
            chunk({
                delta: {
                    role: "assistant",
                    tool_calls: calls.map((call, index) => ({
                        index,
                        id: call.id as string,
                        type: "function",
                        function: {
                            name: call.name as string,
                            arguments: JSON.stringify(call.arguments ?? {}),
                        },
                    })),
                },
            }),
            chunk({ delta: {}, finish_reason: "tool_calls" }),
            "data: [DONE]\n\n",
        ].join("");
    },
    responses: (calls) => {
        const response = { id: "kuma-resume", object: "response", output: [] };
        return [
            event({
                type: "response.created",
                response: { ...response, status: "in_progress" },
            }),
            ...calls.flatMap((call, index) => {
                const item = {
                    type: "function_call",
                    // Not OpenAI's `fc_`, which goes with the reasoning before
                    // it: that isn't there any more. Pi then leaves it out.
                    id: "kuma",
                    call_id: (call.id as string).split("|")[0],
                    name: call.name as string,
                    ...(call.namespace && { namespace: call.namespace }),
                    arguments: JSON.stringify(call.arguments ?? {}),
                    status: "completed",
                };
                return ["added", "done"].map((step) =>
                    event({
                        type: `response.output_item.${step}`,
                        output_index: index,
                        item,
                    }),
                );
            }),
            event({
                type: "response.completed",
                response: { ...response, status: "completed" },
            }),
        ].join("");
    },
    gemini: (calls) =>
        event({
            candidates: [
                {
                    index: 0,
                    finishReason: "STOP",
                    content: {
                        role: "model",
                        parts: calls.map((call, index) => ({
                            functionCall: {
                                id: call.id as string,
                                name: call.name as string,
                                args: call.arguments ?? {},
                            },
                            // Of calls made together, the first has it.
                            ...((call.thoughtSignature || index === 0) && {
                                thoughtSignature:
                                    call.thoughtSignature ?? NO_SIGNATURE,
                            }),
                        })),
                    },
                },
            ],
        }),
};

/** An answer of a model that makes these calls, as its provider sends it. */
export const answerWith = (calls: Json[], format: AnswerFormat): string =>
    ANSWERS[format](calls);
