import { z } from "zod";

export const LONGEST_QUESTION = 1_000;
const LONGEST_ANSWER = 12_000;
/** With the answers between them. */
export const MOST_MESSAGES = 13;
export const LONGEST_SQL = 4_000;
/** Rows of a query that are given back. */
export const MOST_ROWS = 200;

/** The conversation as text only: what was queried before isn't believed. */
export const AskAgent = z.object({
    messages: z
        .array(
            z.discriminatedUnion("role", [
                z.object({
                    role: z.literal("user"),
                    text: z.string().trim().min(1).max(LONGEST_QUESTION),
                }),
                z.object({
                    role: z.literal("assistant"),
                    text: z.string().max(LONGEST_ANSWER),
                }),
            ]),
        )
        .min(1)
        .max(MOST_MESSAGES)
        .refine((messages) => messages.at(-1)?.role === "user", {
            message: "The last message must be a question",
        }),
});
export type AskAgent = z.infer<typeof AskAgent>;
export type AgentMessage = AskAgent["messages"][number];

/** What the API gives the agent: a pass for the queries of one question. */
export const AgentTask = AskAgent.extend({ token: z.string().max(100) });
export type AgentTask = z.infer<typeof AgentTask>;

export const SqlQuery = z.object({ sql: z.string().min(1).max(LONGEST_SQL) });
export type SqlQuery = z.infer<typeof SqlQuery>;

export const SqlRows = z.object({
    columns: z.array(z.string()),
    rows: z.array(
        z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])),
    ),
    hasMore: z.boolean(),
});
export type SqlRows = z.infer<typeof SqlRows>;

/** One per line of the answer. */
export const AgentEvent = z.discriminatedUnion("type", [
    z.object({ type: z.literal("text"), text: z.string() }),
    z.object({ type: z.literal("query"), id: z.string(), sql: z.string() }),
    SqlRows.extend({ type: z.literal("rows"), id: z.string() }),
    z.object({
        type: z.literal("refused"),
        id: z.string(),
        reason: z.string(),
    }),
    /** The last one, if it went wrong. */
    z.object({ type: z.literal("error"), message: z.string() }),
]);
export type AgentEvent = z.infer<typeof AgentEvent>;
