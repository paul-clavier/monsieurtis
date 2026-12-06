import { accessToken, NotSignedInError, refresh } from "./auth";

/**
 * Calls one of linlin's MCP tools (`/api/mcp`, stateless Streamable HTTP
 * with JSON responses) as the signed-in user.
 */

export const LINLIN_URL = (
    process.env.LINLIN_URL ?? "https://linlin.monsieurtis.com"
).replace(/\/+$/, "");

interface ToolResult {
    isError?: boolean;
    content?: { type: string; text?: string }[];
    structuredContent?: unknown;
}

/** A tool's own error, e.g. a recipe page it could not read. */
export class ToolError extends Error {}

const post = (token: string, name: string, args: object) =>
    fetch(`${LINLIN_URL}/api/mcp`, {
        method: "POST",
        headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name, arguments: args },
        }),
    });

export const callTool = async <T>(name: string, args: object): Promise<T> => {
    let res = await post(await accessToken(), name, args);
    if (res.status === 401) res = await post(await refresh(), name, args);
    if (res.status === 401) throw new NotSignedInError("session rejected");
    const body = (await res.json().catch(() => null)) as {
        result?: ToolResult;
        error?: { message: string };
    } | null;
    if (!res.ok || !body) {
        throw new Error(`linlin answered ${res.status} to ${name}`);
    }
    if (body.error) throw new Error(`${name}: ${body.error.message}`);
    const result = body.result ?? {};
    const text = result.content?.find((block) => block.type === "text")?.text;
    if (result.isError) {
        let message = text ?? "unknown error";
        try {
            message =
                (JSON.parse(message) as { message?: string }).message ??
                message;
        } catch {
            // Plain text.
        }
        throw new ToolError(`${name}: ${message}`);
    }
    return (result.structuredContent ?? JSON.parse(text ?? "null")) as T;
};
