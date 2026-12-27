import type { SqlResult } from "@/domain/answer";
import { SqlRows } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";

/**
 * Its only way to the data: Hawkeye's API, that checks and runs each query. The
 * token is for one question, and ends with it.
 */
export const createRunSql =
    (apiUrl: string, token: string, signal: AbortSignal) =>
    async (sql: string): Promise<SqlResult> => {
        const response = await fetch(`${apiUrl}/agent/query`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Agent-Pass": token,
            },
            body: JSON.stringify({ sql }),
            redirect: "error",
            signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
        });
        const body = (await response.json()) as { message?: string };
        if (response.ok) return SqlRows.parse(body);
        // What is wrong with the query, that it can correct.
        if (response.status < 500) {
            return { refused: body.message ?? "This query was refused" };
        }
        throw new Error(`Hawkeye answered ${response.status}`);
    };
