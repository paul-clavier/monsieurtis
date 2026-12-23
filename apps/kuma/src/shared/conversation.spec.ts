import { expect, it } from "vitest";
import type { ConversationEvent } from "./conversation";
import {
    conversationFromSession,
    emptyConversation,
    reduceConversation,
} from "./conversation";

const user = { role: "user", content: "Hi" };
const call = { type: "toolCall", id: "1", name: "bash", arguments: { a: 1 } };
const assistant = {
    role: "assistant",
    content: [{ type: "text", text: "Hello" }, call],
};
const result = {
    role: "toolResult",
    toolCallId: "1",
    content: [{ type: "text", text: "done" }],
};

it("shows a live run and the stored one the same way", () => {
    const events: ConversationEvent[] = [
        { type: "message_end", message: user },
        { type: "message_start", message: { role: "assistant" } },
        {
            type: "message_update",
            assistantMessageEvent: { type: "text_start", contentIndex: 0 },
        },
        {
            type: "message_update",
            assistantMessageEvent: {
                type: "text_delta",
                contentIndex: 0,
                delta: "Hel",
            },
        },
    ];
    let live = events.reduce(reduceConversation, emptyConversation());
    expect(live.streaming).toBe(true);
    expect(live.items.at(-1)).toMatchObject({
        blocks: [{ type: "text", text: "Hel" }],
    });
    live = reduceConversation(live, {
        type: "message_end",
        message: assistant,
    });
    live = reduceConversation(live, { type: "message_end", message: result });

    const line = (id: string, parentId: string | null, message: unknown) =>
        JSON.stringify({ type: "message", id, parentId, message });
    const stored = conversationFromSession(
        [
            line("a", null, user),
            line("b", "a", assistant),
            line("c", "b", result),
        ].join("\n"),
    );
    const blocks = (items: typeof live.items) =>
        items.map(({ id: _, ...item }) => item);
    expect(blocks(live.items)).toEqual(blocks(stored.items));
});

it("reads the last branch, and calls the app was closed on", () => {
    const stored = conversationFromSession(
        [
            { type: "message", id: "a", parentId: null, message: user },
            {
                type: "message",
                id: "old",
                parentId: "a",
                message: { role: "user", content: "Left behind" },
            },
            { type: "message", id: "b", parentId: "a", message: assistant },
        ]
            .map((entry) => JSON.stringify(entry))
            .join("\n") + '\n{"type":"mess',
    );
    expect(stored.items).toHaveLength(2);
    expect(stored.items[1]).toMatchObject({
        blocks: [{}, { status: "error", output: "Interrupted" }],
    });
});
