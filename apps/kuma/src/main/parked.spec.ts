import { conversationFromSession } from "#shared/conversation";
import { stream as gemini } from "@earendil-works/pi-ai/api/google-generative-ai";
import { stream as completions } from "@earendil-works/pi-ai/api/openai-completions";
import { stream as responses } from "@earendil-works/pi-ai/api/openai-responses";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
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
        expect(answerWith(calls, "completions")).toContain(
            JSON.stringify(JSON.stringify({ command: "two" })),
        );
    });
});

describe("the calls given again", () => {
    /** What Pi makes of an answer, whatever it asked. */
    const read = async (
        format: keyof typeof APIS,
        calls: Record<string, unknown>[],
    ) => {
        const server = createServer((_, response) => {
            response.writeHead(200, { "Content-Type": "text/event-stream" });
            response.end(answerWith(calls, format));
        });
        await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
        const { port } = server.address() as AddressInfo;
        const [api, stream] = APIS[format];
        const answer = await stream(
            {
                id: "a-model",
                name: "A model",
                api,
                provider: "kuma",
                baseUrl: `http://127.0.0.1:${port}`,
                reasoning: false,
                input: ["text"],
                cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
                contextWindow: 1000,
                maxTokens: 100,
            } as never,
            {
                messages: [{ role: "user", content: "Go", timestamp: 0 }],
            } as never,
            { apiKey: "key" },
        ).result();
        server.close();
        return answer;
    };
    const APIS = {
        completions: ["openai-completions", completions],
        responses: ["openai-responses", responses],
        gemini: ["google-generative-ai", gemini],
    } as const;

    it.each(["completions", "responses", "gemini"] as const)(
        "are read by Pi as %s",
        async (format) => {
            const answer = await read(format, [
                { ...call("c1|fc_1", "one"), thoughtSignature: "c2ln" },
                call("c2|fc_2", "two"),
            ]);
            expect(answer.errorMessage).toBeUndefined();
            expect(answer.stopReason).toBe("toolUse");
            expect(answer.content).toMatchObject([
                {
                    type: "toolCall",
                    name: "bash",
                    arguments: { command: "one" },
                },
                {
                    type: "toolCall",
                    name: "bash",
                    arguments: { command: "two" },
                },
            ]);
        },
    );

    it("keep Google's signature, or have the one it takes without", async () => {
        const signed = await read("gemini", [
            { ...call("c1", "one"), thoughtSignature: "c2ln" },
        ]);
        expect(signed.content[0]).toMatchObject({ thoughtSignature: "c2ln" });
        const without = await read("gemini", [call("c1", "one")]);
        expect(without.content[0]).toMatchObject({
            thoughtSignature: "skip_thought_signature_validator",
        });
    });

    it("don't name the reasoning that is gone, to OpenAI", async () => {
        const answer = await read("responses", [call("c1|fc_1", "one")]);
        expect(answer.content[0]).toMatchObject({ id: "c1|kuma" });
    });
});
