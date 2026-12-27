import type {
    Api,
    AssistantMessage,
    Context,
    Message,
    Model,
    Models,
    Tool,
    ToolCall,
} from "@earendil-works/pi-ai";
import { validateToolCall } from "@earendil-works/pi-ai";
import { obj, str } from "@earendil-works/pi-schema";
import type {
    AgentEvent,
    AgentMessage,
    SqlRows,
} from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { createPrompt } from "./prompt";

/** Times it may query before it has to answer. */
export const MOST_ROUNDS = 8;
/** For one answer, or one query. */
const MOST_TOKENS = 4_000;
/** Of the rows that the model reads. The page gets them all. */
const LONGEST_RESULT = 12_000;

const RUN_SQL: Tool = {
    name: "run_sql",
    description:
        "Runs one SELECT on Hawkeye's PostgreSQL database, and gives its rows.",
    parameters: obj({
        sql: str({ description: "The query. Nothing else than a SELECT." }),
    }),
};

export type SqlResult = SqlRows | { refused: string };

export interface AnswerOptions {
    messages: AgentMessage[];
    models: Models;
    model: Model<Api>;
    runSql: (sql: string) => Promise<SqlResult>;
    signal: AbortSignal;
    log?: (error: string) => void;
}

/** The model queries until it can answer. */
export async function* answer({
    messages,
    models,
    model,
    runSql,
    signal,
    log = console.error,
}: AnswerOptions): AsyncGenerator<AgentEvent> {
    const context: Context & { messages: Message[] } = {
        systemPrompt: createPrompt(new Date().toISOString().slice(0, 10)),
        messages: messages.map((message) => toMessage(message, model)),
        tools: [RUN_SQL],
    };
    let hasText = false;
    for (let round = 0; round <= MOST_ROUNDS; round++) {
        // The last time, it can only answer.
        if (round === MOST_ROUNDS) context.tools = [];
        const stream = models.streamSimple(model, context, {
            reasoning: "low",
            maxTokens: MOST_TOKENS,
            signal,
        });
        let isNewText = hasText;
        for await (const event of stream) {
            if (event.type !== "text_delta" || !event.delta) continue;
            // Apart from what it said before its queries.
            yield {
                type: "text",
                text: isNewText ? `\n\n${event.delta}` : event.delta,
            };
            isNewText = false;
            hasText = true;
        }
        const message = await stream.result();
        if (message.stopReason === "aborted") return;
        if (message.stopReason === "error") {
            log(message.errorMessage ?? "Unknown error of the model");
            yield { type: "error", message: explain(message.errorMessage) };
            return;
        }
        context.messages.push(message);

        const calls = message.content.filter(
            (part) => part.type === "toolCall",
        );
        if (calls.length === 0) break;
        for (const call of calls) {
            const { result, isError } = yield* run(call, runSql);
            context.messages.push({
                role: "toolResult",
                toolCallId: call.id,
                toolName: call.name,
                content: [{ type: "text", text: result }],
                isError,
                timestamp: Date.now(),
            });
        }
    }
    if (!hasText) {
        yield {
            type: "error",
            message: "The agent found no answer. Ask it another way.",
        };
    }
}

async function* run(
    call: ToolCall,
    runSql: AnswerOptions["runSql"],
): AsyncGenerator<AgentEvent, { result: string; isError: boolean }> {
    const { id } = call;
    let sql: string;
    try {
        ({ sql } = validateToolCall([RUN_SQL], call) as { sql: string });
    } catch (error) {
        return { result: (error as Error).message, isError: true };
    }
    yield { type: "query", id, sql };
    const answered = await runSql(sql);
    if ("refused" in answered) {
        const { refused: reason } = answered;
        yield { type: "refused", id, reason };
        return { result: reason, isError: true };
    }
    yield { type: "rows", id, ...answered };
    return { result: toText(answered), isError: false };
}

function toText({ columns, rows, hasMore }: SqlRows): string {
    const lines = [JSON.stringify(columns)];
    let length = 0;
    for (const row of rows) {
        const line = JSON.stringify(row);
        length += line.length;
        if (length > LONGEST_RESULT) break;
        lines.push(line);
    }
    const isCut = hasMore || lines.length <= rows.length;
    if (isCut) lines.push("(There are more rows: aggregate, or LIMIT.)");
    if (rows.length === 0) lines.push("(No row.)");
    return lines.join("\n");
}

const NOTHING = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

function toMessage({ role, text }: AgentMessage, model: Model<Api>): Message {
    const timestamp = Date.now();
    if (role === "user") return { role, content: text, timestamp };
    const message: AssistantMessage = {
        role,
        content: [{ type: "text", text: text || "(No answer.)" }],
        api: model.api,
        provider: model.provider,
        model: model.id,
        usage: { ...NOTHING, totalTokens: 0, cost: { ...NOTHING, total: 0 } },
        stopReason: "stop",
        timestamp,
    };
    return message;
}

/** Never what the provider says: it can name the account, or the key. */
const explain = (error = "") =>
    /429|RESOURCE_EXHAUSTED|quota/i.test(error)
        ? "The agent answered as much as it can for now. Try again later."
        : "The model didn't answer. Try again in a moment.";
