import {
    createModels,
    fauxAssistantMessage,
    fauxProvider,
    fauxText,
    fauxToolCall,
} from "@earendil-works/pi-ai";
import type { AgentEvent } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { describe, expect, it, vi } from "vitest";
import type { SqlResult } from "./answer";
import { answer, MOST_ROUNDS } from "./answer";

const ROWS = { columns: ["n"], rows: [[24]], hasMore: false };

async function ask(
    responses: Parameters<ReturnType<typeof fauxProvider>["setResponses"]>[0],
    runSql: (sql: string) => Promise<SqlResult> = () => Promise.resolve(ROWS),
) {
    const faux = fauxProvider({});
    faux.setResponses(responses);
    const models = createModels();
    models.setProvider(faux.provider);
    const log = vi.fn();
    const events: AgentEvent[] = [];
    for await (const event of answer({
        messages: [
            { role: "user", text: "Hi" },
            { role: "assistant", text: "Hello" },
            { role: "user", text: "How many Slams has Djokovic?" },
        ],
        models,
        model: faux.getModel(),
        runSql,
        signal: new AbortController().signal,
        log,
    })) {
        events.push(event);
    }
    const text = events
        .map((event) => (event.type === "text" ? event.text : ""))
        .join("");
    return { events, text, log, calls: faux.state.callCount };
}

const query = (sql: string) =>
    fauxAssistantMessage([fauxToolCall("run_sql", { sql })], {
        stopReason: "toolUse",
    });

describe("answer", () => {
    it("queries, then answers", async () => {
        const runSql = vi.fn(() => Promise.resolve(ROWS));
        const { events, text } = await ask(
            [query("SELECT 24 AS n"), fauxAssistantMessage([fauxText("24.")])],
            runSql,
        );
        expect(runSql).toHaveBeenCalledWith("SELECT 24 AS n");
        expect(events.slice(0, 2)).toMatchObject([
            { type: "query", sql: "SELECT 24 AS n" },
            { type: "rows", rows: [[24]] },
        ]);
        expect(text).toBe("24.");
    });

    it("gives a refusal back to the model, that tries again", async () => {
        const { events, text } = await ask(
            [
                query("DELETE FROM player"),
                query("SELECT 1 AS n"),
                fauxAssistantMessage([fauxText("One.")]),
            ],
            (sql) =>
                Promise.resolve(
                    sql.startsWith("DELETE")
                        ? { refused: "Only SELECT is allowed" }
                        : ROWS,
                ),
        );
        expect(events.map(({ type }) => type).slice(0, 4)).toEqual([
            "query",
            "refused",
            "query",
            "rows",
        ]);
        expect(text).toBe("One.");
    });

    it("doesn't run a tool that isn't there", async () => {
        const runSql = vi.fn();
        const { text } = await ask(
            [
                fauxAssistantMessage([fauxToolCall("shell", { sql: "id" })], {
                    stopReason: "toolUse",
                }),
                fauxAssistantMessage([fauxText("No.")]),
            ],
            runSql,
        );
        expect(runSql).not.toHaveBeenCalled();
        expect(text).toBe("No.");
    });

    it("stops one that queries for ever", async () => {
        const { events, calls } = await ask(
            Array.from({ length: 50 }, () => query("SELECT 1 AS n")),
        );
        expect(calls).toBe(MOST_ROUNDS + 1);
        expect(events.at(-1)?.type).toBe("error");
    });

    it("keeps what the provider says for the log", async () => {
        const { events, log } = await ask([
            fauxAssistantMessage([], {
                stopReason: "error",
                errorMessage: "429 RESOURCE_EXHAUSTED for key AIza123",
            }),
        ]);
        expect(log).toHaveBeenCalled();
        expect(JSON.stringify(events)).not.toContain("AIza");
        expect(JSON.stringify(events)).toContain("later");
    });
});
