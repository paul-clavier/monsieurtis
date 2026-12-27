import type { AskAgent } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { AgentEvent } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { queryOptions } from "@tanstack/react-query";
import { oidc } from "./auth";
import { ApiError, get, send } from "./http";

export const agentQuery = queryOptions({
    queryKey: ["agent"],
    queryFn: ({ signal }) => get<{ isAvailable: boolean }>("/agent", signal),
    staleTime: 60_000,
});

/** Refreshes the token once when the API refuses it. */
async function sendSignedIn(path: string, init: RequestInit) {
    const sendWith = (token: string | null) => {
        if (!token) throw new ApiError(401, "Sign in again to ask.");
        const headers = new Headers(init.headers);
        headers.set("Authorization", `Bearer ${token}`);
        return send(path, { ...init, headers });
    };
    const token = await oidc.getAccessToken();
    try {
        return await sendWith(token);
    } catch (error) {
        const isRefused = error instanceof ApiError && error.status === 401;
        if (!isRefused || !token) throw error;
        return sendWith(await oidc.refreshAfterRejection(token));
    }
}

/** What it does and says, as it comes. */
export async function* askAgent(
    question: AskAgent,
    signal: AbortSignal,
): AsyncGenerator<AgentEvent> {
    const response = await sendSignedIn("/agent/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(question),
        signal,
    });
    const reader = response
        .body!.pipeThrough(new TextDecoderStream())
        .getReader();
    let rest = "";
    for (;;) {
        const { done, value = "" } = await reader.read();
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const line of lines) {
            if (line) yield AgentEvent.parse(JSON.parse(line));
        }
        if (done) return;
    }
}
