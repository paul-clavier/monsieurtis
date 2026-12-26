import type { ConversationEvent } from "#shared/conversation";
import { emptyConversation, reduceConversation } from "#shared/conversation";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { claudeModels } from "./claude-account";
import { ClaudeEvents } from "./claude-events";
import { ClaudeRecord } from "./claude-process";

const stream = (event: object) => ({ type: "stream_event", event });
const start = stream({
    type: "message_start",
    message: { model: "claude-sonnet-4-6" },
});
const text = (value: string) => [
    stream({
        type: "content_block_start",
        index: 0,
        content_block: { type: "text" },
    }),
    stream({
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: value },
    }),
];
const stop = stream({ type: "message_stop" });
const done = { type: "result", is_error: false };

const follow = () => {
    const events: ConversationEvent[] = [];
    const claude = new ClaudeEvents((event) => events.push(event));
    return {
        claude,
        events,
        items: () =>
            events.reduce(reduceConversation, emptyConversation()).items,
    };
};

it("shows a tool call under Kuma's name for it, and its result", () => {
    const { claude, items } = follow();
    for (const message of [
        start,
        ...text("Let me look"),
        stream({
            type: "content_block_start",
            index: 1,
            content_block: {
                type: "tool_use",
                id: "t1",
                name: "mcp__kuma__read",
            },
        }),
        ...['{"path":', '"a.md"}'].map((partial_json) =>
            stream({
                type: "content_block_delta",
                index: 1,
                delta: { type: "input_json_delta", partial_json },
            }),
        ),
        stream({ type: "content_block_stop", index: 1 }),
        stop,
        {
            type: "user",
            message: {
                content: [
                    {
                        type: "tool_result",
                        tool_use_id: "t1",
                        content: "hello",
                    },
                ],
            },
        },
        done,
    ])
        claude.handle(message);
    claude.settle();
    expect(items()).toEqual([
        expect.objectContaining({
            blocks: [
                { type: "text", text: "Let me look" },
                {
                    type: "tool",
                    id: "t1",
                    name: "read",
                    args: { path: "a.md" },
                    status: "done",
                    output: "hello",
                },
            ],
            error: null,
        }),
    ]);
});

it("keeps a result that comes before the end of its message", () => {
    const { claude, items } = follow();
    for (const message of [
        start,
        stream({
            type: "content_block_start",
            index: 0,
            content_block: { type: "tool_use", id: "t1", name: "read" },
        }),
        stream({ type: "content_block_stop", index: 0 }),
        {
            type: "user",
            message: {
                content: [
                    {
                        type: "tool_result",
                        tool_use_id: "t1",
                        content: "hello",
                    },
                ],
            },
        },
        stop,
        done,
    ])
        claude.handle(message);
    expect(items()).toEqual([
        expect.objectContaining({
            blocks: [
                expect.objectContaining({ status: "done", output: "hello" }),
            ],
        }),
    ]);
});

it("keeps what was written before a stop, and says so once", () => {
    const { claude, items, events } = follow();
    for (const message of [start, ...text("One, two")]) claude.handle(message);
    claude.abort();
    claude.handle(stop);
    claude.handle({ type: "result", is_error: true, errors: ["aborted"] });
    claude.settle();
    expect(items()).toEqual([
        expect.objectContaining({
            blocks: [{ type: "text", text: "One, two" }],
            error: "Stopped",
        }),
    ]);
    expect(events.at(-1)).toEqual({ type: "agent_settled", aborted: true });
});

it("shows an error once", () => {
    const { claude, items } = follow();
    claude.handle({
        type: "assistant",
        error: "rate_limit",
        message: {
            model: "<synthetic>",
            content: [{ type: "text", text: "Limit reached" }],
        },
    });
    claude.handle({ type: "result", is_error: true, result: "Limit reached" });
    claude.settle();
    expect(items()).toEqual([
        expect.objectContaining({ blocks: [], error: "Limit reached" }),
    ]);
});

it("resumes a conversation only once something was answered", () => {
    const file = join(mkdtempSync(join(tmpdir(), "kuma-")), "a.claude.jsonl");
    const say = (record: ClaudeRecord, role: string, content: string) =>
        record.add({
            type: "message_end",
            message: { role, content: [{ type: "text", text: content }] },
        });

    const first = new ClaudeRecord(file);
    say(first, "user", "Hi");
    const second = new ClaudeRecord(file);
    expect(second.started).toBe(false);
    expect(second.id).not.toBe(first.id);

    say(second, "assistant", "Hello");
    const third = new ClaudeRecord(file);
    expect(third).toMatchObject({ started: true, id: second.id });
    expect(third.earlier()).toBe("User: Hi\n\nKuma: Hello");
});

it("lists each model once, under a name that lasts", () => {
    expect(
        claudeModels([
            {
                value: "default",
                displayName: "Default",
                resolvedModel: "claude-opus-5",
            },
            {
                value: "opus",
                displayName: "Opus 5",
                resolvedModel: "claude-opus-5",
            },
            { value: "claude-opus-5", displayName: "Opus 5" },
            { value: "claude-sonnet-4-6", displayName: "Sonnet 4.6" },
        ]),
    ).toEqual([
        { id: "claude-opus-5", name: "Opus 5" },
        { id: "claude-sonnet-4-6", name: "Sonnet 4.6" },
    ]);
});

it("counts the tokens of each message", () => {
    const { claude, events } = follow();
    for (const message of [
        stream({
            type: "message_start",
            message: {
                model: "claude-sonnet-4-6",
                usage: {
                    input_tokens: 3,
                    cache_read_input_tokens: 100,
                    cache_creation_input_tokens: 20,
                    output_tokens: 1,
                },
            },
        }),
        ...text("Hello"),
        stream({ type: "message_delta", usage: { output_tokens: 42 } }),
        stop,
        done,
    ])
        claude.handle(message);
    expect(events.find((event) => event.type === "message_end")).toMatchObject({
        message: {
            usage: { input: 3, output: 42, cacheRead: 100, cacheWrite: 20 },
        },
    });
});
