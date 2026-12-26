import { conversationFromSession } from "#shared/conversation";
import { describe, expect, it } from "vitest";
import type { Parked } from "./parked";
import { answerWith, parkedConversation, takeBack } from "./parked";

const call = (id: string, command: string) => ({
    type: "toolCall",
    id,
    name: "bash",
    arguments: { command },
});
const file = (content: object[]) =>
    [
        { type: "session", id: "s" },
        {
            type: "message",
            id: "u1",
            parentId: null,
            message: { role: "user", content: "Go" },
        },
        {
            type: "message",
            id: "a1",
            parentId: "u1",
            message: { role: "assistant", content, stopReason: "toolUse" },
        },
    ]
        .map((line) => `${JSON.stringify(line)}\n`)
        .join("");
const parked = (change: Partial<Parked>): Parked => ({
    approvals: [
        { id: "q", title: "Run a command", detail: "two", key: "k", mark: "m" },
    ],
    answers: [],
    finished: {},
    call: "c2",
    messages: [],
    ...change,
});
const over = { c1: { content: [{ type: "text", text: "1" }], isError: false } };

describe("a session that waits without a process", () => {
    it("shows its question, after a restart too", () => {
        const jsonl = file([call("c1", "one"), call("c2", "two")]);
        const shown = parkedConversation(
            jsonl,
            "s",
            parked({ finished: over }),
        );
        expect(shown.status).toBe("waiting");
        expect(shown.approvals).toMatchObject([{ id: "q", detail: "two" }]);
        expect(shown.items.at(-1)).toMatchObject({
            blocks: [
                { id: "c1", status: "done", output: "1" },
                { id: "c2", status: "running" },
            ],
        });
    });

    it("keeps what was over, and gives the rest again", () => {
        const jsonl = file([
            { type: "text", text: "Sure" },
            call("c1", "one"),
            call("c2", "two"),
        ]);
        const { lines, calls } = takeBack(jsonl, parked({ finished: over }));
        expect(calls.map((c) => c.id)).toEqual(["c2"]);
        const { items } = conversationFromSession(jsonl + lines);
        expect(items).toHaveLength(2);
        expect(items[1]).toMatchObject({
            blocks: [
                { type: "text", text: "Sure" },
                { id: "c1", status: "done" },
            ],
        });
    });

    it("leaves nothing of a message that was only the call", () => {
        const jsonl = file([call("c2", "two")]).trimEnd();
        const { lines, calls } = takeBack(jsonl, parked({}));
        expect(conversationFromSession(jsonl + lines).items).toHaveLength(1);
        expect(answerWith(calls)).toContain(
            JSON.stringify(JSON.stringify({ command: "two" })),
        );
    });
});
