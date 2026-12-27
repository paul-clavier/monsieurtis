import type {
    AgentEvent,
    AgentMessage,
    SqlRows,
} from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { MOST_MESSAGES } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";

export interface Query {
    id: string;
    sql: string;
    rows: SqlRows | null;
    /** Why it wasn't run. */
    reason: string | null;
}

export interface Turn {
    question: string;
    text: string;
    queries: Query[];
    error: string | null;
    isDone: boolean;
}

export const startTurn = (question: string): Turn => ({
    question,
    text: "",
    queries: [],
    error: null,
    isDone: false,
});

/** As it was left: the page may have been closed before the end of an answer. */
export const asLeft = (turns: Turn[]): Turn[] =>
    turns.map((turn) =>
        turn.isDone ? turn : { ...turn, error: "Stopped.", isDone: true },
    );

export function addEvent(turn: Turn, event: AgentEvent): Turn {
    const change = (id: string, changes: Partial<Query>): Turn => ({
        ...turn,
        queries: turn.queries.map((query) =>
            query.id === id ? { ...query, ...changes } : query,
        ),
    });
    switch (event.type) {
        case "text":
            return { ...turn, text: turn.text + event.text };
        case "query": {
            const { id, sql } = event;
            const query = { id, sql, rows: null, reason: null };
            return { ...turn, queries: [...turn.queries, query] };
        }
        case "rows":
            return change(event.id, { rows: event });
        case "refused":
            return change(event.id, { reason: event.reason });
        case "error":
            return { ...turn, error: event.message };
    }
}

/** The last turns, those with an answer, then the new question. */
export function toMessages(turns: Turn[], question: string): AgentMessage[] {
    const before = turns
        .filter(({ text }) => text.trim())
        .flatMap(({ question: asked, text }): AgentMessage[] => [
            { role: "user", text: asked },
            { role: "assistant", text: text.slice(0, 12_000) },
        ]);
    return [
        ...before.slice(-(MOST_MESSAGES - 1)),
        { role: "user", text: question },
    ];
}
