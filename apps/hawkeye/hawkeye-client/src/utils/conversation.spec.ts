import { AskAgent } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { describe, expect, it } from "vitest";
import { addEvent, asLeft, startTurn, toMessages } from "./conversation";

describe("conversation", () => {
    it("puts the rows with their query", () => {
        const turn = [
            { type: "query", id: "1", sql: "SELECT 1" },
            { type: "query", id: "2", sql: "DELETE" },
            { type: "refused", id: "2", reason: "Only SELECT" },
            {
                type: "rows",
                id: "1",
                columns: ["n"],
                rows: [[1]],
                hasMore: false,
            },
            { type: "text", text: "On" },
            { type: "text", text: "e" },
        ].reduce(
            (current, event) =>
                addEvent(current, event as Parameters<typeof addEvent>[1]),
            startTurn("?"),
        );
        expect(turn.text).toBe("One");
        expect(turn.queries).toMatchObject([
            { id: "1", rows: { rows: [[1]] }, reason: null },
            { id: "2", rows: null, reason: "Only SELECT" },
        ]);
    });

    it("doesn't wait for an answer that the page was closed on", () => {
        const done = { ...startTurn("Who?"), text: "Him", isDone: true };
        const [first, second] = asLeft([done, startTurn("When?")]);
        expect(first).toEqual(done);
        expect(second).toMatchObject({ error: "Stopped.", isDone: true });
    });

    it("sends what the API takes, however long the conversation", () => {
        const turns = Array.from({ length: 40 }, (_, i) => ({
            ...startTurn(`Question ${i}`),
            // One in four had no answer.
            text: i % 4 ? "x".repeat(20_000) : "",
        }));
        const messages = toMessages(turns, "And then?");
        expect(AskAgent.safeParse({ messages }).success).toBe(true);
        expect(messages[0]?.role).toBe("user");
        expect(messages.at(-1)?.text).toBe("And then?");
    });
});
